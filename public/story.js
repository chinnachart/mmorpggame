// Story cutscenes: a full-screen painting, a speaker portrait and typed-out text, one panel per tap.
// Images live in /art/story (bg 16:9 jpg, face square jpg); voices in /art/voice (mp3). Missing files are skipped.
import { voiceOn } from './sound.js';

const queue = [];
let cur = null, idx = 0, typing = null, audio = null, root = null;

function build() {
  root = document.createElement('div');
  root.id = 'scene';
  root.className = 'hidden';
  root.innerHTML = `<div class="sc-bg"></div><div class="sc-bg sc-next"></div><div class="sc-shade"></div>
    <div class="sc-title"></div><button class="sc-skip" type="button">ข้าม ⏭</button>
    <div class="sc-box"><img class="sc-face" alt=""><div class="sc-who"></div><div class="sc-text"></div><div class="sc-more">▼ แตะเพื่อไปต่อ</div></div>`;
  document.body.append(root);
  root.addEventListener('pointerup', (e) => { if (!e.target.closest('.sc-skip')) next(); });
  root.querySelector('.sc-skip').addEventListener('pointerup', (e) => { e.stopPropagation(); close(); });
  addEventListener('keydown', (e) => {
    if (!cur) return;
    if (e.key === 'Escape') { close(); e.preventDefault(); e.stopPropagation(); }
    else if (e.key === ' ' || e.key === 'Enter') { next(); e.preventDefault(); e.stopPropagation(); }
  }, true);
}

const bgUrl = (n) => `/art/story/${n}.jpg`;
const faceUrl = (n) => `/art/story/face_${n}.jpg`;

export function playScene(sc) {
  if (!sc || !sc.panels?.length) return;
  if (cur) { queue.push(sc); return; }
  if (!root) build();
  cur = sc; idx = 0;
  root.querySelector('.sc-title').textContent = sc.title || '';
  root.classList.remove('hidden');
  document.body.classList.add('in-scene');
  for (const pn of sc.panels) { if (pn.bg) new Image().src = bgUrl(pn.bg); if (pn.face) new Image().src = faceUrl(pn.face); }
  show(true);
}

export const sceneOpen = () => !!cur;

function show(first) {
  const pn = cur.panels[idx];
  const bgs = root.querySelectorAll('.sc-bg');
  const prevBg = first ? null : cur.panels[idx - 1]?.bg;
  if (pn.bg !== prevBg) {
    // cross-fade: the new painting fades in over the old one
    bgs[1].style.backgroundImage = pn.bg ? `url(${bgUrl(pn.bg)})` : 'none';
    bgs[1].classList.remove('on'); void bgs[1].offsetWidth; bgs[1].classList.add('on');
    setTimeout(() => { bgs[0].style.backgroundImage = bgs[1].style.backgroundImage; bgs[1].classList.remove('on'); }, 600);
  }
  const face = root.querySelector('.sc-face');
  face.classList.toggle('hidden', !pn.face);
  if (pn.face) { face.onerror = () => face.classList.add('hidden'); face.src = faceUrl(pn.face); }
  root.querySelector('.sc-who').textContent = pn.who || '';
  root.querySelector('.sc-box').classList.toggle('narr', !pn.who);
  type(pn.text || '');
  stopVoice();
  const vo = voiceOn();
  if (pn.v && vo.on) {
    audio = new Audio(`/art/voice/${pn.v}.mp3`);
    audio.volume = Math.min(1, vo.vol + 0.2);
    audio.play().catch(() => {});
  }
}

function type(text) {
  const box = root.querySelector('.sc-text');
  clearInterval(typing);
  const chars = [...text];
  let n = 0;
  box.textContent = '';
  root.querySelector('.sc-more').classList.add('hidden');
  typing = setInterval(() => {
    n += 2;
    box.textContent = chars.slice(0, n).join('');
    if (n >= chars.length) finishType();
  }, 30);
  box.dataset.full = text;
}

function finishType() {
  clearInterval(typing); typing = null;
  const box = root.querySelector('.sc-text');
  box.textContent = box.dataset.full;
  root.querySelector('.sc-more').classList.remove('hidden');
}

function next() {
  if (!cur) return;
  if (typing) return finishType();
  if (++idx >= cur.panels.length) return close();
  show(false);
}

function stopVoice() { if (audio) { audio.pause(); audio = null; } }

function close() {
  clearInterval(typing); typing = null;
  stopVoice();
  cur = null;
  root.classList.add('hidden');
  document.body.classList.remove('in-scene');
  if (queue.length) setTimeout(() => playScene(queue.shift()), 250);
}
