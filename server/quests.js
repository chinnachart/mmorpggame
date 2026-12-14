// Quests. Each quest has one objective and is handed in to an NPC.
//   kill:    { kill: mobType, n }
//   collect: { collect: itemId, n }   (items are taken on hand-in)
//   visit:   { visit: mapId }
//   talk:    { talk: npcId }          (done by talking to that NPC)
// `prev` chains quests; `lvl` is the minimum level; `tier` sets the job tier on completion.
export const QUESTS = {
  // ---------------- Chapter 1: The Glowing Cavern
  c1_1: { ch: 1, name: 'A New Light', giver: 'n1', turnin: 'n2', lvl: 1, obj: { talk: 'n2' },
    text: 'The village has been uneasy since the cavern began to glow. Go and greet Nurse Pia — she looks after every traveller here.',
    done: 'Oh, a new face! Elder Tomo sent you? Take these, the meadow is not as gentle as it looks.',
    reward: { exp: 20, gold: 20, items: [['hp_potion', 3]] } },
  c1_2: { ch: 1, name: 'Bouncing Trouble', giver: 'n2', turnin: 'n2', lvl: 1, prev: 'c1_1', obj: { kill: 'jellopop', n: 5 },
    text: 'Jellopops keep bouncing into the village gardens. Could you calm down five of them in Whisperleaf Meadow?',
    done: 'Thank you! The gardens are safe again.', reward: { exp: 60, gold: 40 } },
  c1_3: { ch: 1, name: 'Spores for Medicine', giver: 'n2', turnin: 'n2', lvl: 3, prev: 'c1_2', obj: { collect: 'cap_spore', n: 3 },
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

  // ---------------- side quests
  s_craft: { side: true, name: 'First Craft', giver: 'n4', turnin: 'n4', lvl: 2, obj: { collect: 'copper_ore', n: 3 },
    text: 'Copper Veins sparkle in the meadow. Tap one to mine it, then bring me three Copper Ore and I will show you how crafting works.',
    done: 'Lovely ore! Here — take some herbs too. Gather, then craft with me any time.', reward: { exp: 80, gold: 30, items: [['sunpetal', 2], ['jelly_gel', 2]] } },
  s_fish: { side: true, name: 'Pond Supper', giver: 'n4', turnin: 'n4', lvl: 2, obj: { collect: 'minnow', n: 3 },
    text: 'Stand by the meadow pond and tap the water to fish. Three Minnows, please — my Kin is hungry!',
    done: 'Hehe, thank you!', reward: { exp: 80, gold: 30, items: [['kin_treat', 1]] } },
  s_isle: { side: true, name: 'Island in the Sky', giver: 'n5', turnin: 'n5', lvl: 5, obj: { visit: 'isle' },
    text: 'Every adventurer may claim a Sky Isle. Fly there with me once, then come back and tell me what you think.',
    done: 'Beautiful, isn\'t it? Here, a chair to get you started.', reward: { exp: 100, items: [['wood_chair', 1], ['sky_seed', 3]] } },

  // ---------------- job advancement
  adv2: { job: true, name: 'Path of Mastery', giver: 'n6', turnin: 'n6', lvl: 20, obj: { collect: 'warden_core', n: 1 }, tier: 2,
    text: 'Bring me the core of a Crystal Warden as proof of your strength, and I will open your second path.',
    done: 'Well done. From today you walk an advanced path!', reward: { exp: 3000 } },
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
  if (p.quests[id]) return questReady(p, id) ? 'ready' : 'active';
  if (q.prev && !p.qdone.includes(q.prev)) return 'locked';
  if (p.lvl < q.lvl) return 'locked';
  if (q.tier && (p.tier || 1) >= q.tier) return 'done';
  return 'available';
}

export function questReady(p, id) {
  const q = QUESTS[id], st = p.quests[id];
  if (!q || !st) return false;
  if (q.obj.collect) return countItem(p, q.obj.collect) >= q.obj.n;
  if (q.obj.kill) return st.c >= q.obj.n;
  return st.c >= 1; // visit / talk
}

export function countItem(p, id) {
  return p.inv.filter((s) => s.id === id).reduce((a, s) => a + s.n, 0);
}

export function questProgress(p, id) {
  const q = QUESTS[id], st = p.quests[id];
  if (!st) return '';
  if (q.obj.collect) return `${Math.min(countItem(p, q.obj.collect), q.obj.n)}/${q.obj.n}`;
  if (q.obj.kill) return `${Math.min(st.c, q.obj.n)}/${q.obj.n}`;
  return st.c ? 'done' : '0/1';
}
