// Quests. Each quest has one objective and is handed in to an NPC.
//   kill:    { kill: mobType, n }
//   collect: { collect: itemId, n }   (items are taken on hand-in)
//   visit:   { visit: mapId }
//   talk:    { talk: npcId }          (done by talking to that NPC)
//   level:   { level: n }             (reach level n)
//   enhance: { enhance: 1 }           (try enhancing any gear at Smith Garo)
//   kin:     { kin: 1 }               (own a Kin companion)
//   gacha:   { gacha: 1 }             (call Astral Kin with diamonds once)
// `prev` chains quests; `lvl` is the minimum level; `tier` sets the job tier on completion.
export const QUESTS = {
  // ---------------- Tutorial: the Notice Board in Brightwell teaches the main systems, one step at a time
  t_1: { ch: 0, tut: true, name: 'บทเรียน 1: เก็บเลเวล', giver: 'n9', turnin: 'n9', lvl: 1, obj: { level: 3 },
    text: 'ยินดีต้อนรับสู่ Brightwell! ออกประตูตะวันออกไปทุ่ง Whisperleaf แตะมอนสเตอร์เพื่อโจมตี ได้ EXP ทอง และของดรอป · เก็บเลเวลให้ถึง Lv 3 (กด 🧭 ให้ตัวละครเดินทำเควสเองได้)',
    done: 'เก่งมาก! ทุกเลเวลได้แต้มสเตตัส 💪 และแต้มสกิล 📘 อย่าลืมกดอัปด้วยนะ · รับหินตีบวกไปลองบทเรียนต่อไป',
    reward: { exp: 40, gold: 150, items: [['upgrade_stone', 3]] } },
  t_2: { ch: 0, tut: true, name: 'บทเรียน 2: ตีบวกอาวุธ', giver: 'n9', turnin: 'n9', lvl: 1, prev: 't_1', obj: { enhance: 1 },
    text: 'อาวุธที่ตีบวกแล้วแรงขึ้นมาก! คุยกับ Smith Garo เลือก 🔨 ตีบวก (Enhance) แล้วกดอาวุธที่ใส่อยู่ ใช้ 💠 หินตีบวก (ดรอปจากมอนสเตอร์) กับทองเล็กน้อย',
    done: 'เห็นไหม ยิ่งบวกสูงยิ่งแรง แต่ +5 ขึ้นไปพลาดแล้วอาจลดขั้น ใช้ Blessed Stone กันไว้ · รับไข่ Kin ไปเลย!',
    reward: { exp: 60, gold: 100, items: [['kin_egg', 1]] } },
  t_3: { ch: 0, tut: true, name: 'บทเรียน 3: คู่หู Kin', giver: 'n9', turnin: 'n9', lvl: 1, prev: 't_2', obj: { kin: 1 },
    text: 'Kin คือสัตว์เลี้ยงที่ต่อสู้เคียงข้างคุณ เปิด 🎒 กระเป๋าแล้วกดใช้ 🥚 ไข่ Kin เพื่อฟัก (หรือใช้ Seal Crystal จับมอนสเตอร์ที่ HP เหลือน้อย) · ดูแลที่ปุ่ม 🐾',
    done: 'น่ารักจัง! Kin จะเก่งขึ้นตามคุณ และวิวัฒนาการได้ · บทเรียนสุดท้ายคือเรื่องเพชร 💎',
    reward: { exp: 80, gold: 100, items: [['kin_treat', 2]] } },
  t_4: { ch: 0, tut: true, name: 'บทเรียน 4: เพชรและกาชา', giver: 'n9', turnin: 'n9', lvl: 1, prev: 't_3', obj: { gacha: 1 },
    text: '💎 เพชรคือของมีค่าที่สุด ได้จากภารกิจประจำวัน บอส ดันเจี้ยน และเลเวลครบทุก 10 · ใช้ 100 เพชรอัญเชิญ Astral Kin หายาก (R / SR / SSR) ที่ร่ายเวทบัฟพลังให้คุณ · เปิด ☰ → 💎 กาชา Astral Kin แล้วลองอัญเชิญ 1 ครั้ง',
    done: 'ยินดีด้วย! คุณผ่านบทเรียนครบแล้ว ต่อจากนี้ตามเรื่องหลักกับ Elder Tomo ได้เลย ขอให้สนุกกับการผจญภัย!',
    reward: { exp: 120, gold: 300, dia: 30 } },

  // ---------------- Chapter 1: The Glowing Cavern
  c1_1: { ch: 1, name: 'A New Light', giver: 'n1', turnin: 'n1', lvl: 1, obj: { talk: 'n1' },
    text: 'The village has been uneasy since the cavern began to glow. I heal every traveller for free — come back to me whenever you are hurt. First, take these supplies.',
    done: 'There you go. Be careful, the meadow is not as gentle as it looks.',
    reward: { exp: 20, gold: 20, items: [['hp_potion', 3]] } },
  c1_2: { ch: 1, name: 'Bouncing Trouble', giver: 'n1', turnin: 'n1', lvl: 1, prev: 'c1_1', obj: { kill: 'jellopop', n: 5 },
    text: 'Jellopops keep bouncing into the village gardens. Could you calm down five of them in Whisperleaf Meadow?',
    done: 'Thank you! The gardens are safe again.', reward: { exp: 60, gold: 40 } },
  c1_3: { ch: 1, name: 'Spores for Medicine', giver: 'n1', turnin: 'n1', lvl: 3, prev: 'c1_2', obj: { collect: 'cap_spore', n: 3 },
    text: 'My medicine needs Cap Spores. Caplings in the meadow carry them — bring me three.',
    done: 'Perfect, these will make strong tea.', reward: { exp: 100, gold: 60, items: [['mp_potion', 3]] } },
  c1_4: { ch: 1, name: 'Thorns in the East', giver: 'n1', turnin: 'n1', lvl: 6, prev: 'c1_3', obj: { kill: 'thornboar', n: 3 },
    text: 'Angry Thornboars charge at anyone in the east of the meadow. Something is scaring them. Defeat three.',
    done: 'They were fleeing from the north... from the cavern.', reward: { exp: 300, gold: 120 } },
  c1_5: { ch: 1, name: 'Into the Glow', giver: 'n1', turnin: 'n1', lvl: 9, prev: 'c1_4', obj: { kill: 'duskwing', n: 5 },
    text: 'Go north into the Crystal Cavern. Duskwings swarm at the entrance — thin them out so we can see what lies inside.',
    done: 'Deeper inside, you say, something huge was moving? Then it is the Warden.', reward: { exp: 700, gold: 200 } },
  c1_6: { ch: 1, name: 'The Crystal Warden', giver: 'n1', turnin: 'n1', lvl: 12, prev: 'c1_5', obj: { kill: 'warden', n: 1 },
    text: 'An ancient guardian has woken in the heart of the cavern. Gather allies and defeat the Crystal Warden.',
    done: 'The glow has calmed. You have saved Brightwell, hero! Master Kael wishes to see you.',
    reward: { exp: 2000, gold: 600, items: [['kin_treat', 2]] } },

  // ---------------- Chapter 1.5: Echoes Below (Lv 12-19)
  d_1: { ch: 1, name: 'Echoes Below', giver: 'n1', turnin: 'n1', lvl: 12, prev: 'c1_6', obj: { visit: 'depths' },
    text: 'With the Warden calmed, miners found a tunnel in the west wall of the Crystal Cavern. Something glimmers down there. Go and take a look at the Glimmer Hollow.',
    done: 'A whole hollow full of lights? And they are alive? Curious... and worrying.', reward: { exp: 900, gold: 200, items: [['hi_hp_potion', 3]] } },
  d_2: { ch: 1, name: 'Lights that Bite', giver: 'n1', turnin: 'n1', lvl: 13, prev: 'd_1', obj: { kill: 'glowmite', n: 8 },
    text: 'Those lights are Glowmites, and they swarm the miners. Drive off eight of them.',
    done: 'The miners can breathe again. Thank you.', reward: { exp: 1300, gold: 250 } },
  d_3: { ch: 1, name: 'Dust for the Forge', giver: 'n3', turnin: 'n3', lvl: 14, prev: 'd_2', obj: { collect: 'glow_dust', n: 6 },
    text: 'Glow Dust! With six pinches of it my forge will burn twice as hot. Glowmites carry it.',
    done: 'Ha! Feel that heat. Take these stones — come and enhance something.', reward: { exp: 1600, gold: 300, items: [['upgrade_stone', 4]] } },
  d_4: { ch: 1, name: 'Walking Boulders', giver: 'n1', turnin: 'n1', lvl: 15, prev: 'd_3', obj: { kill: 'geode_brute', n: 8 },
    text: 'Deeper in the hollow, Geode Brutes smash everything in their way. Stop eight of them before they reach the tunnel.',
    done: 'Brutes do not gather on their own. Something is calling them.', reward: { exp: 2000, gold: 350 } },
  d_5: { ch: 1, name: 'Hearts of Stone', giver: 'n3', turnin: 'n3', lvl: 16, prev: 'd_4', obj: { collect: 'geode_heart', n: 4 },
    text: 'Geode Hearts hum when their queen is near. Bring me four and I can tell where she hides.',
    done: 'They all point north... to a nest. The Hollow Matriarch!', reward: { exp: 2400, gold: 400, items: [['seal_crystal', 3]] } },
  d_6: { ch: 1, name: 'The Hollow Matriarch', giver: 'n1', turnin: 'n1', lvl: 18, prev: 'd_5', obj: { kill: 'matriarch', n: 1 },
    text: 'The Hollow Matriarch rules the Glimmer Hollow from her nest in the north. Bring friends, and end her swarm.',
    done: 'Brightwell owes you twice now. Master Kael has been asking about you — you may be ready for his trial.',
    reward: { exp: 4500, gold: 900, items: [['upgrade_stone', 5]] } },

  // ---------------- side quests
  s_craft: { side: true, name: 'First Craft', giver: 'n3', turnin: 'n3', lvl: 2, obj: { collect: 'copper_ore', n: 3 },
    text: 'Copper Veins sparkle in the meadow. Tap one to mine it, then bring me three Copper Ore and I will show you how crafting works.',
    done: 'Lovely ore! Here — take some herbs too. Gather, then craft with me any time.', reward: { exp: 80, gold: 30, items: [['sunpetal', 2], ['jelly_gel', 2]] } },
  s_fish: { side: true, name: 'Pond Supper', giver: 'n3', turnin: 'n3', lvl: 2, obj: { collect: 'minnow', n: 3 },
    text: 'Stand by the meadow pond and tap the water to fish. Three Minnows, please — my Kin is hungry!',
    done: 'Hehe, thank you!', reward: { exp: 80, gold: 30, items: [['kin_treat', 1]] } },
  s_isle: { side: true, name: 'Island in the Sky', giver: 'n1', turnin: 'n1', lvl: 5, obj: { visit: 'isle' },
    text: 'Every adventurer may claim a Sky Isle. Fly there with me once, then come back and tell me what you think.',
    done: 'Beautiful, isn\'t it? Here, a chair to get you started.', reward: { exp: 100, items: [['wood_chair', 1], ['sky_seed', 3]] } },

  // ---------------- job advancement
  // the first job change is a three-step trial; `below` hides the steps from characters who already advanced
  adv2_1: { job: true, name: 'Trial of Might', giver: 'n6', turnin: 'n6', lvl: 20, below: 2, obj: { kill: 'pebblor', n: 10 },
    text: 'So you wish to walk an advanced path? First show me your strength: defeat ten Pebblors in the Crystal Cavern.',
    done: 'Strong arms. But strength alone is not enough.', reward: { exp: 1500, gold: 300 } },
  adv2_2: { job: true, name: 'Trial of Courage', giver: 'n6', turnin: 'n6', lvl: 20, below: 2, prev: 'adv2_1', obj: { collect: 'warden_core', n: 1 },
    text: 'Now your courage. Bring me the core of the Crystal Warden — or of anything as fearsome.',
    done: 'A Warden Core! Then only one trial remains: me.', reward: { exp: 2000, gold: 400 } },
  adv2: { job: true, name: 'Trial of the Master', giver: 'n6', turnin: 'n6', lvl: 20, prev: 'adv2_2', obj: { kill: 'kael_phantom', n: 1 }, tier: 2, choose: true,
    text: 'The last trial: face my Phantom, one on one. Talk to me when you are ready and I will call it. Win, and you may choose your path.',
    done: 'Well done. From today you walk an advanced path! Wear this garb with pride.', reward: { exp: 3000, items: [['adept_garb', 1]] } },
  adv3: { job: true, name: 'Path of Legends', giver: 'n6', turnin: 'n6', lvl: 40, prev: 'adv2', obj: { collect: 'tide_pearl', n: 1 }, tier: 3,
    text: 'Only legends reach the third path. Defeat the Tidecaller in the Sunken Ruins and bring me its Tide Pearl.',
    done: 'You are a master now. The world will remember your name.', reward: { exp: 20000, items: [['hi_hp_potion', 10]] } },

  // ---------------- Chapter 2: Stars over the Highlands
  c2_1: { ch: 2, name: 'Above the Clouds', giver: 'n1', turnin: 'h1', lvl: 25, prev: 'c1_6', obj: { visit: 'highlands' },
    text: 'Falling stars have been seen beyond the northern gate. Climb to the Starfall Highlands and find Skykeeper Ren.',
    done: 'Elder Tomo sent you? Good. We need help up here.', reward: { exp: 4000, gold: 500 } },
  c2_2: { ch: 2, name: 'Stardust Sprites', giver: 'h1', turnin: 'h1', lvl: 26, prev: 'c2_1', obj: { kill: 'star_sprite', n: 8 },
    text: 'Star Sprites drink the light of fallen stars and grow wild. Calm eight of them.',
    done: 'Thank you. But the sprites are only the beginning.', reward: { exp: 6000, gold: 600 } },
  c2_3: { ch: 2, name: 'Starstone Survey', giver: 'h1', turnin: 'h1', lvl: 28, prev: 'c2_2', obj: { collect: 'star_fragment', n: 5 },
    text: 'Mine Starstones or defeat creatures of the Highlands and bring five Star Fragments. I need to know where they fall from.',
    done: 'These fragments... they were bitten. Something eats the stars.', reward: { exp: 9000, gold: 800 } },
  c2_4: { ch: 2, name: 'Wings of the Storm', giver: 'h1', turnin: 'h1', lvl: 32, prev: 'c2_3', obj: { kill: 'sky_wyvern', n: 6 },
    text: 'Sky Wyverns guard the path to the summit. Defeat six so we can climb.',
    done: 'The way to the nest is open.', reward: { exp: 14000, gold: 1000 } },
  c2_5: { ch: 2, name: 'The Starfall Drake', giver: 'h1', turnin: 'h1', lvl: 38, prev: 'c2_4', obj: { kill: 'starfall_drake', n: 1 },
    text: 'The Starfall Drake devours the falling stars. Gather the strongest party you can and end its feast.',
    done: 'The sky is safe again. Your name will be sung in every village!', reward: { exp: 40000, gold: 5000, items: [['star_crown', 1]] } },
};

export function questState(p, id) {
  const q = QUESTS[id];
  if (!q) return 'none';
  if (p.qdone.includes(id)) return 'done';
  if (q.tier && (p.tier || 1) >= q.tier) return 'done';
  if (q.below && (p.tier || 1) >= q.below) return 'done';
  if (p.quests[id]) return questReady(p, id) ? 'ready' : 'active';
  if (q.prev && questState(p, q.prev) !== 'done') return 'locked';
  if (p.lvl < q.lvl) return 'locked';
  return 'available';
}

export function questReady(p, id) {
  const q = QUESTS[id], st = p.quests[id];
  if (!q || !st) return false;
  if (q.obj.collect) return countItem(p, q.obj.collect) >= q.obj.n;
  if (q.obj.kill) return st.c >= q.obj.n;
  if (q.obj.level) return p.lvl >= q.obj.level;
  if (q.obj.kin) return !!p.kin || (p.kins || []).length > 0;
  return st.c >= 1; // visit / talk / enhance / gacha
}

export function countItem(p, id) {
  return p.inv.filter((s) => s.id === id).reduce((a, s) => a + s.n, 0);
}

export function questProgress(p, id) {
  const q = QUESTS[id], st = p.quests[id];
  if (!st) return '';
  if (q.obj.collect) return `${Math.min(countItem(p, q.obj.collect), q.obj.n)}/${q.obj.n}`;
  if (q.obj.kill) return `${Math.min(st.c, q.obj.n)}/${q.obj.n}`;
  if (q.obj.level) return `Lv ${Math.min(p.lvl, q.obj.level)}/${q.obj.level}`;
  return questReady(p, id) ? 'done' : '0/1';
}
