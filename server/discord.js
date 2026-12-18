// Posts game news to Discord through channel webhooks. Off unless a webhook URL is set in the environment:
//   DISCORD_WEBHOOK       news for players (rare finds, records, world boss, events)
//   DISCORD_WEBHOOK_BUGS  bug reports and ideas sent from inside the game (a private channel for the team)
// Messages are queued and sent a few at a time, so a busy moment never floods the channel or slows the game.
const OK_URL = /^(https:\/\/(discord|discordapp)\.com\/api\/webhooks\/\d+\/[\w-]+|http:\/\/127\.0\.0\.1:\d+\/[\w/-]*)$/;
const clean = (t) => String(t).replace(/@/g, '@\u200b').replace(/[\u0000-\u0008\u000b-\u001f]/g, '').slice(0, 1800);

function channel(url, gapMs) {
  const ok = OK_URL.test(String(url || '').trim());
  const st = { on: ok, sent: 0, failed: 0, dropped: 0, queued: 0, last: null };
  const q = [];
  let busy = false, wait = 0;
  async function pump() {
    if (busy || !q.length) return;
    busy = true;
    const lines = [];
    let size = 0;
    while (q.length && lines.length < 6 && (!lines.length || size + q[0].length < 1800)) { size += q[0].length + 1; lines.push(q.shift()); }
    st.queued = q.length;
    try {
      const res = await fetch(String(url).trim(), {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(8000),
        body: JSON.stringify({ content: lines.join('\n'), allowed_mentions: { parse: [] } }),
      });
      if (res.status === 429) { wait = Math.min(60000, (Number(res.headers.get('retry-after')) || 5) * 1000); q.unshift(...lines); }
      else if (res.ok) { st.sent += lines.length; st.last = new Date().toISOString(); }
      else st.failed += lines.length;
    } catch { st.failed += lines.length; }
    st.queued = q.length;
    setTimeout(() => { busy = false; wait = 0; pump(); }, Math.max(gapMs, wait)).unref?.();
  }
  return {
    st,
    say(text) {
      if (!ok) return;
      if (q.length >= 30) { q.shift(); st.dropped++; }
      q.push(clean(text));
      st.queued = q.length;
      pump();
    },
  };
}

export function createDiscord(env = process.env) {
  const news = channel(env.DISCORD_WEBHOOK, 2500), bugs = channel(env.DISCORD_WEBHOOK_BUGS, 2500);
  return { say: news.say, bug: bugs.say, stat: () => ({ news: news.st, bugs: bugs.st }) };
}
