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
    text: 'หมู่บ้านไม่สงบเลยตั้งแต่ถ้ำเริ่มเรืองแสง ข้ารักษาให้นักเดินทางทุกคนฟรี — บาดเจ็บเมื่อไหร่ก็กลับมาหาข้าได้ ก่อนอื่น รับเสบียงพวกนี้ไปก่อน',
    done: 'เอาไปเลย ระวังตัวด้วยนะ ทุ่งหญ้านั่นไม่ได้อ่อนโยนอย่างที่เห็นหรอก',
    reward: { exp: 20, gold: 20, items: [['hp_potion', 3]] } },
  c1_2: { ch: 1, name: 'Bouncing Trouble', giver: 'n1', turnin: 'n1', lvl: 1, prev: 'c1_1', obj: { kill: 'jellopop', n: 5 },
    text: 'Jellopop กระโดดเข้ามาในสวนของหมู่บ้านไม่หยุดเลย ช่วยไปจัดการ 5 ตัวที่ Whisperleaf Meadow ได้ไหม?',
    done: 'ขอบใจมาก! สวนปลอดภัยแล้ว', reward: { exp: 60, gold: 40 } },
  c1_3: { ch: 1, name: 'Spores for Medicine', giver: 'n1', turnin: 'n1', lvl: 3, prev: 'c1_2', obj: { collect: 'cap_spore', n: 3 },
    text: 'ยาของข้าต้องใช้ Cap Spore — Capling ในทุ่งหญ้ามีติดตัว เอามาให้ข้า 3 ชิ้นนะ',
    done: 'เยี่ยม พวกนี้ต้มเป็นชาเข้มข้นได้เลย', reward: { exp: 100, gold: 60, items: [['mp_potion', 3]] } },
  c1_4: { ch: 1, name: 'Thorns in the East', giver: 'n1', turnin: 'n1', lvl: 6, prev: 'c1_3', obj: { kill: 'thornboar', n: 3 },
    text: 'Thornboar คลั่งพุ่งชนทุกคนทางตะวันออกของทุ่งหญ้า มีบางอย่างทำให้มันตกใจ ไปปราบมา 3 ตัว',
    done: 'พวกมันหนีมาจากทางเหนือ... จากถ้ำนั่น', reward: { exp: 300, gold: 120 } },
  c1_5: { ch: 1, name: 'Into the Glow', giver: 'n1', turnin: 'n1', lvl: 9, prev: 'c1_4', obj: { kill: 'duskwing', n: 5 },
    text: 'ไปทางเหนือเข้า Crystal Cavern — Duskwing รุมกันอยู่ที่ปากถ้ำ ช่วยลดจำนวนมันลงหน่อย เราจะได้เห็นว่าข้างในมีอะไร',
    done: 'เจ้าว่าลึกเข้าไปมีอะไรตัวใหญ่ขยับอยู่งั้นหรือ? งั้นก็คือ Warden แน่นอน', reward: { exp: 700, gold: 200 } },
  c1_6: { ch: 1, name: 'The Crystal Warden', giver: 'n1', turnin: 'n1', lvl: 12, prev: 'c1_5', obj: { kill: 'warden', n: 1 },
    text: 'ผู้พิทักษ์โบราณตื่นขึ้นกลางถ้ำแล้ว รวบรวมพวกพ้องแล้วไปปราบ Crystal Warden',
    done: 'แสงสงบลงแล้ว เจ้าช่วย Brightwell ไว้ได้ วีรบุรุษ! Master Kael อยากพบเจ้า',
    reward: { exp: 2000, gold: 600, items: [['kin_treat', 2]] } },

  // ---------------- Chapter 1.5: Echoes Below (Lv 12-19)
  d_1: { ch: 1, name: 'Echoes Below', giver: 'n1', turnin: 'n1', lvl: 12, prev: 'c1_6', obj: { visit: 'depths' },
    text: 'พอ Warden สงบลง คนงานเหมืองก็พบอุโมงค์ที่ผนังตะวันตกของ Crystal Cavern ข้างล่างมีอะไรระยิบระยับอยู่ ไปดู Glimmer Hollow หน่อย',
    done: 'โพรงทั้งโพรงเต็มไปด้วยแสง? แถมมีชีวิตด้วย? น่าสนใจ... และน่ากังวล', reward: { exp: 900, gold: 200, items: [['hi_hp_potion', 3]] } },
  d_2: { ch: 1, name: 'Lights that Bite', giver: 'n1', turnin: 'n1', lvl: 13, prev: 'd_1', obj: { kill: 'glowmite', n: 8 },
    text: 'แสงพวกนั้นคือ Glowmite มันรุมคนงานเหมือง ไล่มันไป 8 ตัว',
    done: 'คนงานเหมืองหายใจได้คล่องแล้ว ขอบใจนะ', reward: { exp: 1300, gold: 250 } },
  d_3: { ch: 1, name: 'Dust for the Forge', giver: 'n3', turnin: 'n3', lvl: 14, prev: 'd_2', obj: { collect: 'glow_dust', n: 6 },
    text: 'Glow Dust! มีสัก 6 หยิบมือ เตาของข้าจะร้อนขึ้นเท่าตัว Glowmite มีติดตัวอยู่',
    done: 'ฮ่า! รู้สึกถึงความร้อนไหม รับหินพวกนี้ไป — แล้วมาตีบวกอะไรสักอย่างกัน', reward: { exp: 1600, gold: 300, items: [['upgrade_stone', 4]] } },
  d_4: { ch: 1, name: 'Walking Boulders', giver: 'n1', turnin: 'n1', lvl: 15, prev: 'd_3', obj: { kill: 'geode_brute', n: 8 },
    text: 'ลึกเข้าไปในโพรง Geode Brute ทุบทุกอย่างที่ขวางทาง หยุดมัน 8 ตัวก่อนมันจะถึงอุโมงค์',
    done: 'Brute ไม่รวมตัวกันเองหรอก มีบางอย่างเรียกพวกมันอยู่', reward: { exp: 2000, gold: 350 } },
  d_5: { ch: 1, name: 'Hearts of Stone', giver: 'n3', turnin: 'n3', lvl: 16, prev: 'd_4', obj: { collect: 'geode_heart', n: 4 },
    text: 'Geode Heart จะสั่นเมื่อราชินีของมันอยู่ใกล้ เอามาให้ข้า 4 ชิ้น ข้าจะบอกได้ว่ามันซ่อนอยู่ที่ไหน',
    done: 'ทุกชิ้นชี้ไปทางเหนือ... ไปที่รัง Hollow Matriarch!', reward: { exp: 2400, gold: 400, items: [['seal_crystal', 3]] } },
  d_6: { ch: 1, name: 'The Hollow Matriarch', giver: 'n1', turnin: 'n1', lvl: 18, prev: 'd_5', obj: { kill: 'matriarch', n: 1 },
    text: 'Hollow Matriarch ครองGlimmer Hollow จากรังทางเหนือ ชวนเพื่อนไปด้วย แล้วยุติฝูงของมันซะ',
    done: 'Brightwell ติดหนี้เจ้าสองครั้งแล้ว Master Kael ถามถึงเจ้าอยู่ — เจ้าอาจพร้อมสำหรับบททดสอบของเขาแล้ว',
    reward: { exp: 4500, gold: 900, items: [['upgrade_stone', 5]] } },

  // ---------------- side quests
  s_craft: { side: true, name: 'First Craft', giver: 'n3', turnin: 'n3', lvl: 2, obj: { collect: 'copper_ore', n: 3 },
    text: 'สายแร่ Copper Vein ส่องประกายอยู่ในทุ่งหญ้า แตะเพื่อขุด แล้วเอา Copper Ore มาให้ข้า 3 ก้อน ข้าจะสอนวิธีคราฟต์ให้',
    done: 'แร่สวยมาก! นี่ — เอาสมุนไพรไปด้วย เก็บวัตถุดิบแล้วมาคราฟต์กับข้าได้ทุกเมื่อ', reward: { exp: 80, gold: 30, items: [['sunpetal', 2], ['jelly_gel', 2]] } },
  s_fish: { side: true, name: 'Pond Supper', giver: 'n3', turnin: 'n3', lvl: 2, obj: { collect: 'minnow', n: 3 },
    text: 'ไปยืนริมบ่อในทุ่งหญ้าแล้วแตะที่น้ำเพื่อตกปลา ขอ Minnow 3 ตัวนะ — Kin ของฉันหิวแล้ว!',
    done: 'เหะๆ ขอบคุณนะ!', reward: { exp: 80, gold: 30, items: [['kin_treat', 1]] } },
  s_isle: { side: true, name: 'Island in the Sky', giver: 'n1', turnin: 'n1', lvl: 5, obj: { visit: 'isle' },
    text: 'นักผจญภัยทุกคนมีเกาะลอยฟ้า (Sky Isle) เป็นของตัวเองได้ บินไปกับข้าสักครั้ง แล้วกลับมาเล่าให้ฟังว่าเป็นยังไง',
    done: 'Beautiful, isn\'t it? Here, a chair to get you started.', reward: { exp: 100, items: [['wood_chair', 1], ['sky_seed', 3]] } },

  // ---------------- job advancement
  // the first job change is a three-step trial; `below` hides the steps from characters who already advanced
  adv2_1: { job: true, name: 'Trial of Might', giver: 'n6', turnin: 'n6', lvl: 20, below: 2, obj: { kill: 'pebblor', n: 10 },
    text: 'อยากก้าวสู่อาชีพขั้นสูงงั้นหรือ? ก่อนอื่นแสดงพลังให้ข้าดู: ปราบ Pebblor 10 ตัวใน Crystal Cavern',
    done: 'แขนแข็งแรงดี แต่พลังอย่างเดียวยังไม่พอ', reward: { exp: 1500, gold: 300 } },
  adv2_2: { job: true, name: 'Trial of Courage', giver: 'n6', turnin: 'n6', lvl: 20, below: 2, prev: 'adv2_1', obj: { collect: 'warden_core', n: 1 },
    text: 'ต่อไปคือความกล้า เอาแกนของ Crystal Warden มาให้ข้า — หรือของอะไรที่น่ากลัวพอกัน',
    done: 'Warden Core! งั้นเหลือบททดสอบเดียว: ตัวข้าเอง', reward: { exp: 2000, gold: 400 } },
  adv2: { job: true, name: 'Trial of the Master', giver: 'n6', turnin: 'n6', lvl: 20, prev: 'adv2_2', obj: { kill: 'kael_phantom', n: 1 }, tier: 2, choose: true,
    text: 'บททดสอบสุดท้าย: สู้กับร่างเงาของข้าตัวต่อตัว พร้อมเมื่อไหร่ก็คุยกับข้า ข้าจะเรียกมันออกมา ถ้าชนะ เจ้าเลือกเส้นทางของตัวเองได้',
    done: 'ทำได้ดีมาก ตั้งแต่วันนี้เจ้าคืออาชีพขั้นสูงแล้ว! สวมชุดนี้อย่างภาคภูมิใจ', reward: { exp: 3000, items: [['adept_garb', 1]] } },
  adv3: { job: true, name: 'Path of Legends', giver: 'n6', turnin: 'n6', lvl: 40, prev: 'adv2', obj: { collect: 'tide_pearl', n: 1 }, tier: 3,
    text: 'มีแต่ตำนานเท่านั้นที่ไปถึงขั้นที่สาม ปราบ Tidecaller ใน Sunken Ruins แล้วนำ Tide Pearl มาให้ข้า',
    done: 'ตอนนี้เจ้าคือปรมาจารย์แล้ว โลกจะจดจำชื่อเจ้า', reward: { exp: 20000, items: [['hi_hp_potion', 10]] } },

  // ---------------- Chapter 2: Stars over the Highlands
  c2_1: { ch: 2, name: 'Above the Clouds', giver: 'n1', turnin: 'h1', lvl: 25, prev: 'c1_6', obj: { visit: 'highlands' },
    text: 'มีคนเห็นดาวตกเลยประตูทางเหนือไป ขึ้นไปที่ Starfall Highlands แล้วหา Skykeeper Ren',
    done: 'Elder Tomo ส่งเจ้ามางั้นหรือ? ดีเลย ข้างบนนี้ต้องการความช่วยเหลือ', reward: { exp: 4000, gold: 500 } },
  c2_2: { ch: 2, name: 'Stardust Sprites', giver: 'h1', turnin: 'h1', lvl: 26, prev: 'c2_1', obj: { kill: 'star_sprite', n: 8 },
    text: 'Star Sprite ดื่มแสงจากดาวตกจนคลั่ง ไปสยบมัน 8 ตัว',
    done: 'ขอบใจ แต่ Sprite เป็นแค่จุดเริ่มต้นเท่านั้น', reward: { exp: 6000, gold: 600 } },
  c2_3: { ch: 2, name: 'Starstone Survey', giver: 'h1', turnin: 'h1', lvl: 28, prev: 'c2_2', obj: { collect: 'star_fragment', n: 5 },
    text: 'ขุด Starstone หรือปราบสัตว์ใน Highlands แล้วนำ Star Fragment มา 5 ชิ้น ข้าต้องรู้ว่ามันตกมาจากไหน',
    done: 'เศษพวกนี้... มีรอยกัด มีบางอย่างกินดวงดาวอยู่', reward: { exp: 9000, gold: 800 } },
  c2_4: { ch: 2, name: 'Wings of the Storm', giver: 'h1', turnin: 'h1', lvl: 32, prev: 'c2_3', obj: { kill: 'sky_wyvern', n: 6 },
    text: 'Sky Wyvern เฝ้าทางขึ้นยอดเขาอยู่ ปราบมัน 6 ตัว เราจะได้ปีนขึ้นไป',
    done: 'ทางไปรังเปิดแล้ว', reward: { exp: 14000, gold: 1000 } },
  c2_5: { ch: 2, name: 'The Starfall Drake', giver: 'h1', turnin: 'h1', lvl: 38, prev: 'c2_4', obj: { kill: 'starfall_drake', n: 1 },
    text: 'Starfall Drake กลืนกินดาวตก รวมปาร์ตี้ที่แข็งแกร่งที่สุดแล้วไปยุติงานเลี้ยงของมัน',
    done: 'ท้องฟ้าปลอดภัยแล้ว ชื่อของเจ้าจะถูกขับขานไปทุกหมู่บ้าน!', reward: { exp: 40000, gold: 5000, items: [['star_crown', 1]] } },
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
