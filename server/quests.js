// Quests. Each quest has one objective and is handed in to an NPC.
//   kill:    { kill: mobType, n }
//   collect: { collect: itemId, n }   (items are taken on hand-in)
//   visit:   { visit: mapId }
//   talk:    { talk: npcId }          (done by talking to that NPC)
//   level:   { level: n }             (reach level n)
//   enhance: { enhance: 1 }           (try enhancing any gear at ช่างตีเหล็กกาโร่)
//   kin:     { kin: 1 }               (own a Kin companion)
//   gacha:   { gacha: 1 }             (call Astral Kin with diamonds once)
// `prev` chains quests; `lvl` is the minimum level; `tier` sets the job tier on completion.
export const QUESTS = {
  // ---------------- Tutorial: the ป้ายประกาศ in Brightwell teaches the main systems, one step at a time
  t_1: { ch: 0, tut: true, name: 'บทเรียน 1: เก็บเลเวล', giver: 'n9', turnin: 'n9', lvl: 1, obj: { level: 3 },
    text: 'ยินดีต้อนรับสู่ Brightwell! ออกประตูตะวันออกไปทุ่ง Whisperleaf แตะมอนสเตอร์เพื่อโจมตี ได้ EXP ทอง และของดรอป · เก็บเลเวลให้ถึง Lv 3 (กด 🧭 ให้ตัวละครเดินทำเควสเองได้)',
    done: 'เก่งมาก! ทุกเลเวลได้แต้มสเตตัส 💪 และแต้มสกิล 📘 อย่าลืมกดอัปด้วยนะ · รับหินตีบวกไปลองบทเรียนต่อไป',
    reward: { exp: 40, gold: 150, items: [['upgrade_stone', 3]] } },
  t_2: { ch: 0, tut: true, name: 'บทเรียน 2: ตีบวกอาวุธ', giver: 'n9', turnin: 'n9', lvl: 1, prev: 't_1', obj: { enhance: 1 },
    text: 'อาวุธที่ตีบวกแล้วแรงขึ้นมาก! คุยกับ ช่างตีเหล็กกาโร่ เลือก 🔨 ตีบวก (Enhance) แล้วกดอาวุธที่ใส่อยู่ ใช้ 💠 หินตีบวก (ดรอปจากมอนสเตอร์) กับทองเล็กน้อย',
    done: 'เห็นไหม ยิ่งบวกสูงยิ่งแรง แต่ +5 ขึ้นไปพลาดแล้วอาจลดขั้น ใช้ Blessed Stone กันไว้ · รับไข่ Kin ไปเลย!',
    reward: { exp: 60, gold: 100, items: [['kin_egg', 1]] } },
  t_3: { ch: 0, tut: true, name: 'บทเรียน 3: คู่หู Kin', giver: 'n9', turnin: 'n9', lvl: 1, prev: 't_2', obj: { kin: 1 },
    text: 'Kin คือสัตว์เลี้ยงที่ต่อสู้เคียงข้างคุณ เปิด 🎒 กระเป๋าแล้วกดใช้ 🥚 ไข่ Kin เพื่อฟัก (หรือใช้ Seal Crystal จับมอนสเตอร์ที่ HP เหลือน้อย) · ดูแลที่ปุ่ม 🐾',
    done: 'น่ารักจัง! Kin จะเก่งขึ้นตามคุณ และวิวัฒนาการได้ · บทเรียนสุดท้ายคือเรื่องเพชร 💎',
    reward: { exp: 80, gold: 100, items: [['kin_treat', 2]] } },
  t_4: { ch: 0, tut: true, name: 'บทเรียน 4: เพชรและกาชา', giver: 'n9', turnin: 'n9', lvl: 1, prev: 't_3', obj: { gacha: 1 },
    text: '💎 เพชรคือของมีค่าที่สุด ได้จากภารกิจประจำวัน บอส ดันเจี้ยน และเลเวลครบทุก 10 · ใช้ 100 เพชรอัญเชิญ Astral Kin หายาก (R / SR / SSR) ที่ร่ายเวทบัฟพลังให้คุณ · เปิด ☰ → 💎 กาชา Astral Kin แล้วลองอัญเชิญ 1 ครั้ง',
    done: 'ยินดีด้วย! คุณผ่านบทเรียนครบแล้ว ต่อจากนี้ตามเรื่องหลักกับ ผู้เฒ่าโทโมะ ได้เลย ขอให้สนุกกับการผจญภัย!',
    reward: { exp: 120, gold: 300, dia: 30 } },

  // ---------------- Chapter 1: The Glowing Cavern
  // retired: new players start straight at Bouncing Trouble (its potions are handed over on accepting that quest)
  c1_1: { ch: 1, retired: true, name: 'A New Light', giver: 'n1', turnin: 'n1', lvl: 1, obj: { talk: 'n1' },
    text: 'หมู่บ้านไม่สงบเลยตั้งแต่ถ้ำเริ่มเรืองแสง ข้ารักษาให้นักเดินทางทุกคนฟรี — บาดเจ็บเมื่อไหร่ก็กลับมาหาข้าได้ ก่อนอื่น รับเสบียงพวกนี้ไปก่อน',
    done: 'เอาไปเลย ระวังตัวด้วยนะ ทุ่งหญ้านั่นไม่ได้อ่อนโยนอย่างที่เห็นหรอก',
    reward: { exp: 20, gold: 20, items: [['hp_potion', 3]] } },
  c1_2: { ch: 1, name: 'Bouncing Trouble', giver: 'n1', turnin: 'n1', lvl: 1, obj: { kill: 'jellopop', n: 5 }, give: [['hp_potion', 3]],
    text: 'หมู่บ้านไม่สงบเลยตั้งแต่ถ้ำเริ่มเรืองแสง Jellopop กระโดดเข้ามาในสวนไม่หยุด ช่วยไปจัดการ 5 ตัวที่ Whisperleaf Meadow ได้ไหม? เอายา 3 ขวดนี้ไปด้วย ทุ่งหญ้านั่นไม่ได้อ่อนโยนอย่างที่เห็นหรอก',
    done: 'ขอบใจมาก! สวนปลอดภัยแล้ว', reward: { exp: 80, gold: 60 } },
  c1_3: { ch: 1, name: 'Spores for Medicine', giver: 'n1', turnin: 'n1', lvl: 3, prev: 'c1_2', obj: { collect: 'cap_spore', n: 3 },
    text: 'ยาของข้าต้องใช้ Cap Spore — Capling ในทุ่งหญ้ามีติดตัว เอามาให้ข้า 3 ชิ้นนะ',
    done: 'เยี่ยม พวกนี้ต้มเป็นชาเข้มข้นได้เลย', reward: { exp: 100, gold: 60, items: [['mp_potion', 3]] } },
  c1_4: { ch: 1, name: 'Thorns in the East', giver: 'n1', turnin: 'n1', lvl: 6, prev: 'c1_3', obj: { kill: 'thornboar', n: 3 },
    text: 'Thornboar คลั่งพุ่งชนทุกคนทางตะวันออกของทุ่งหญ้า มีบางอย่างทำให้มันตกใจ ไปปราบมา 3 ตัว',
    done: 'พวกมันหนีมาจากทางเหนือ... จากถ้ำนั่น', reward: { exp: 300, gold: 120 } },
  c1_5: { ch: 1, name: 'Into the Glow', giver: 'n1', turnin: 'n1', lvl: 9, prev: 'c1_4', obj: { kill: 'duskwing', n: 5 },
    text: 'ไปทางเหนือเข้า Crystal Cavern — Duskwing รุมกันอยู่ที่ปากถ้ำ ช่วยลดจำนวนมันลงหน่อย เราจะได้เห็นว่าข้างในมีอะไร',
    done: 'เจ้าว่าลึกเข้าไปมีอะไรตัวใหญ่ขยับอยู่งั้นหรือ? งั้นก็คือ Warden แน่นอน', reward: { exp: 700, gold: 200 } },
  c1_6: { chEnd: 'บทที่ 1: The Glowing Cavern', ch: 1, name: 'The Crystal Warden', giver: 'n1', turnin: 'n1', lvl: 12, prev: 'c1_5', obj: { kill: 'warden', n: 1 },
    text: 'ผู้พิทักษ์โบราณตื่นขึ้นกลางถ้ำแล้ว รวบรวมพวกพ้องแล้วไปปราบ Crystal Warden',
    done: 'แสงสงบลงแล้ว เจ้าช่วย Brightwell ไว้ได้ วีรบุรุษ! อาจารย์เคล อยากพบเจ้า',
    reward: { dia: 20, exp: 2000, gold: 600, items: [['kin_treat', 2]] } },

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
  d_6: { chEnd: 'บทที่ 2: คนสวมหน้ากาก', ch: 1, name: 'The Hollow Matriarch', giver: 'n1', turnin: 'n1', lvl: 18, prev: 'd_5', obj: { kill: 'matriarch', n: 1 },
    text: 'Hollow Matriarch ครองGlimmer Hollow จากรังทางเหนือ ชวนเพื่อนไปด้วย แล้วยุติฝูงของมันซะ',
    done: 'Brightwell ติดหนี้เจ้าสองครั้งแล้ว อาจารย์เคล ถามถึงเจ้าอยู่ — เจ้าอาจพร้อมสำหรับบททดสอบของเขาแล้ว',
    reward: { dia: 20, exp: 4500, gold: 900, items: [['upgrade_stone', 5]] } },

  // ---------------- side quests
  s_craft: { side: true, name: 'First Craft', giver: 'n3', turnin: 'n3', lvl: 2, obj: { collect: 'copper_ore', n: 3 },
    text: 'สายแร่ Copper Vein ส่องประกายอยู่ในทุ่งหญ้า แตะเพื่อขุด แล้วเอา Copper Ore มาให้ข้า 3 ก้อน ข้าจะสอนวิธีคราฟต์ให้',
    done: 'แร่สวยมาก! นี่ — เอาสมุนไพรไปด้วย เก็บวัตถุดิบแล้วมาคราฟต์กับข้าได้ทุกเมื่อ', reward: { exp: 80, gold: 30, items: [['sunpetal', 2], ['jelly_gel', 2]] } },
  s_fish: { side: true, name: 'Pond Supper', giver: 'n3', turnin: 'n3', lvl: 2, obj: { collect: 'minnow', n: 3 },
    text: 'ไปยืนริมบ่อในทุ่งหญ้าแล้วแตะที่น้ำเพื่อตกปลา ขอ Minnow 3 ตัวนะ — Kin ของฉันหิวแล้ว!',
    done: 'เหะๆ ขอบคุณนะ!', reward: { exp: 80, gold: 30, items: [['kin_treat', 1]] } },

  // ---------------- job advancement
  // the first job change is a three-step trial; `below` hides the steps from characters who already advanced
  adv2_1: { job: true, name: 'Trial of Might', giver: 'n6', turnin: 'n6', lvl: 20, below: 2, obj: { kill: 'pebblor', n: 10 },
    text: 'อยากก้าวสู่อาชีพขั้นสูงงั้นหรือ? ก่อนอื่นแสดงพลังให้ข้าดู: ปราบ Pebblor 10 ตัวใน Crystal Cavern',
    done: 'แขนแข็งแรงดี แต่พลังอย่างเดียวยังไม่พอ', reward: { exp: 1500, gold: 300 } },
  adv2_2: { job: true, name: 'Trial of Courage', giver: 'n6', turnin: 'n6', lvl: 20, below: 2, prev: 'adv2_1', obj: { collect: 'warden_core', n: 1 },
    text: 'ต่อไปคือความกล้า เอาแกนของ Crystal Warden มาให้ข้า — หรือของอะไรที่น่ากลัวพอกัน',
    done: 'Warden Core! งั้นเหลือบททดสอบเดียว: ตัวข้าเอง', reward: { exp: 2000, gold: 400 } },
  adv2: { chEnd: 'บทที่ 2.5: บททดสอบของอาจารย์', job: true, name: 'Trial of the Master', giver: 'n6', turnin: 'n6', lvl: 20, prev: 'adv2_2', obj: { kill: 'kael_phantom', n: 1 }, tier: 2, choose: true,
    text: 'บททดสอบสุดท้าย: สู้กับร่างเงาของข้าตัวต่อตัว พร้อมเมื่อไหร่ก็คุยกับข้า ข้าจะเรียกมันออกมา ถ้าชนะ เจ้าเลือกเส้นทางของตัวเองได้',
    done: 'ทำได้ดีมาก ตั้งแต่วันนี้เจ้าคืออาชีพขั้นสูงแล้ว! สวมชุดนี้อย่างภาคภูมิใจ', reward: { dia: 15, exp: 3000, items: [['adept_garb', 1]] } },
  adv3: { chEnd: 'บทที่ 3: ซากอาณาจักรใต้น้ำ', job: true, name: 'Path of Legends', giver: 'n6', turnin: 'n6', lvl: 40, prev: 'adv2', obj: { collect: 'tide_pearl', n: 1 }, tier: 3,
    text: 'มีแต่ตำนานเท่านั้นที่ไปถึงขั้นที่สาม ปราบ Tidecaller ใน Sunken Ruins แล้วนำ Tide Pearl มาให้ข้า',
    done: 'ตอนนี้เจ้าคือปรมาจารย์แล้ว โลกจะจดจำชื่อเจ้า', reward: { dia: 20, exp: 20000, items: [['hi_hp_potion', 10]] } },

  // ---------------- Chapter 2: Stars over the Highlands
  c2_1: { ch: 2, name: 'Above the Clouds', giver: 'n1', turnin: 'h1', lvl: 25, prev: 'c1_6', obj: { visit: 'highlands' },
    text: 'มีคนเห็นดาวตกเลยประตูทางเหนือไป ขึ้นไปที่ Starfall Highlands แล้วหา ผู้เฝ้าฟ้าเรน',
    done: 'ผู้เฒ่าโทโมะ ส่งเจ้ามางั้นหรือ? ดีเลย ข้างบนนี้ต้องการความช่วยเหลือ', reward: { exp: 4000, gold: 500 } },
  c2_2: { ch: 2, name: 'Stardust Sprites', giver: 'h1', turnin: 'h1', lvl: 26, prev: 'c2_1', obj: { kill: 'star_sprite', n: 8 },
    text: 'Star Sprite ดื่มแสงจากดาวตกจนคลั่ง ไปสยบมัน 8 ตัว',
    done: 'ขอบใจ แต่ Sprite เป็นแค่จุดเริ่มต้นเท่านั้น', reward: { exp: 6000, gold: 600 } },
  c2_3: { ch: 2, name: 'Starstone Survey', giver: 'h1', turnin: 'h1', lvl: 28, prev: 'c2_2', obj: { collect: 'star_fragment', n: 5 },
    text: 'ขุด Starstone หรือปราบสัตว์ใน Highlands แล้วนำ Star Fragment มา 5 ชิ้น ข้าต้องรู้ว่ามันตกมาจากไหน',
    done: 'เศษพวกนี้... มีรอยกัด มีบางอย่างกินดวงดาวอยู่', reward: { exp: 9000, gold: 800 } },
  c2_4: { ch: 2, name: 'Wings of the Storm', giver: 'h1', turnin: 'h1', lvl: 32, prev: 'c2_3', obj: { kill: 'sky_wyvern', n: 6 },
    text: 'Sky Wyvern เฝ้าทางขึ้นยอดเขาอยู่ ปราบมัน 6 ตัว เราจะได้ปีนขึ้นไป',
    done: 'ทางไปรังเปิดแล้ว', reward: { exp: 14000, gold: 1000 } },
  c2_5: { chEnd: 'บทที่ 4: น้ำตาของต้นไม้', ch: 2, name: 'The Starfall Drake', giver: 'h1', turnin: 'h1', lvl: 38, prev: 'c2_4', obj: { kill: 'starfall_drake', n: 1 },
    text: 'Starfall Drake กลืนกินดาวตก รวมปาร์ตี้ที่แข็งแกร่งที่สุดแล้วไปยุติงานเลี้ยงของมัน',
    done: 'ท้องฟ้าปลอดภัยแล้ว ชื่อของเจ้าจะถูกขับขานไปทุกหมู่บ้าน!', reward: { dia: 30, exp: 40000, gold: 5000, items: [['star_crown', 1]] } },

  // ---------------- Chapters 5–10: the five elemental seals (story by the owner, see server/story.js for scenes)
  // Chapter 5: Emberwaste · นักเดินเถ้าดารา (z1)
  e5_1: { ch: 5, name: 'Land of Ash', giver: 'n1', turnin: 'z1', lvl: 45, obj: { visit: 'ember' },
    text: 'เข็มทิศดาวชี้ไปทาง Emberwaste ดินแดนที่ไฟไม่เคยดับ ไปหา นักเดินเถ้าดารา ที่ค่ายปากทางเถิด',
    done: 'ผู้ผูกแสงงั้นรึ? ข้านึกว่าจะไม่มีใครมาแล้วเสียอีก', reward: { exp: 3000, gold: 800 } },
  e5_2: { ch: 5, name: 'Cooling the Jelly', giver: 'z1', turnin: 'z1', lvl: 46, prev: 'e5_1', obj: { kill: 'cinder_jelly', n: 12 },
    text: 'Cinder Jelly ร้อนจนพื้นดินลุกไหม้ ปราบมัน 12 ตัว ทางเข้าค่ายจะได้เย็นลงบ้าง',
    done: 'ทางเปิดแล้ว ลมเริ่มพัดผ่านได้อีกครั้ง', reward: { exp: 4000, gold: 900 } },
  e5_3: { ch: 5, name: 'Seeds Under Ash', giver: 'z1', turnin: 'z1', lvl: 48, prev: 'e5_2', obj: { collect: 'ember_core', n: 8 },
    text: 'ใน Ember Core ยังมีเมล็ดข้าวสาลีเก่าติดอยู่ เก็บมาให้ข้า 8 ก้อน ข้าอยากเชื่อว่าที่นี่จะกลับมาเขียวได้',
    done: 'เมล็ดยังไม่ตาย... ยังมีหวัง', reward: { exp: 5000, gold: 1000, items: [['hi_hp_potion', 5]] } },
  e5_4: { ch: 5, name: "The Choir's Camp", giver: 'z1', turnin: 'z1', lvl: 50, prev: 'e5_3', obj: { kill: 'slag_golem', n: 10 },
    text: 'ทางเหนือมีค่ายของ Hollow Choir พวกมันใช้ Slag Golem ขุดแสงออกจากปล่องภูเขาไฟ ทุบมัน 10 ตัว',
    done: 'ค่ายร้างแล้ว แต่ชายหน้ากากไม่อยู่ที่นั่น', reward: { exp: 6000, gold: 1200, dia: 5 } },
  e5_5: { chEnd: 'บทที่ 5: ดินแดนเถ้าถ่าน', ch: 5, name: 'Heart of the Pyre', giver: 'z1', turnin: 'z1', lvl: 52, prev: 'e5_4', obj: { kill: 'pyre_tyrant', n: 1 },
    text: 'Pyre Tyrant ผู้พิทักษ์ผนึกไฟ คลั่งเพราะแสงที่จางลง รวมพวกไปสงบมันที่ปล่องทางตะวันออกเฉียงเหนือ',
    done: 'ผนึกไฟกลับมาแล้ว... ขอบใจ ผู้ผูกแสง', reward: { exp: 15000, gold: 3000, dia: 40, items: [['upgrade_stone', 10]] } },
  // Chapter 6: Frostveil Tundra · ฤๅษีโซลเวก (z2)
  e6_1: { ch: 6, name: "Snow That Doesn't Fall", giver: 'z1', turnin: 'z2', lvl: 55, prev: 'e5_5', obj: { visit: 'frost' },
    text: 'เข็มทิศหมุนไปทางเหนือ ไปที่ Frostveil Tundra แล้วหาฤาษีชื่อโซลเวก ว่ากันว่าเขาอยู่ที่นั่นมาร้อยปีแล้ว',
    done: 'อ้อ แขก... ร้อยปีมานี้มีแขกแค่สามคน', reward: { exp: 8000, gold: 1200 } },
  e6_2: { ch: 6, name: 'The Frozen Knights', giver: 'z2', turnin: 'z2', lvl: 57, prev: 'e6_1', obj: { kill: 'rime_knight', n: 10 },
    text: 'Rime Knight คือทหารของอาณาจักรโบราณที่แข็งตัวอยู่ในเวลา ปลดปล่อยพวกเขา 10 นาย',
    done: 'พวกเขาได้พักแล้ว หลังจากยืนเฝ้ามาพันปี', reward: { exp: 10000, gold: 1400 } },
  e6_3: { ch: 6, name: 'Shards of Still Time', giver: 'z2', turnin: 'z2', lvl: 59, prev: 'e6_2', obj: { collect: 'frost_shard', n: 8 },
    text: 'Frost Shard ทุกชิ้นมีเวลาที่หยุดนิ่งขังอยู่ เอามาให้ข้า 8 ชิ้น ข้าจะดูว่ามันรั่วมาจากไหน',
    done: 'มันรั่วมาจากผนึกของ Monarch... อย่างที่ข้ากลัว', reward: { exp: 12000, gold: 1600, items: [['hi_mp_potion', 5]] } },
  e6_4: { ch: 6, name: "A Hermit's Wish", giver: 'z2', turnin: 'z2', lvl: 60, prev: 'e6_3', obj: { kill: 'glacier_brute', n: 10 },
    text: 'Glacier Brute ขวางทางไปบัลลังก์น้ำแข็ง เปิดทางให้ที แล้วทำให้เวลาที่นี่เดินต่อ',
    done: 'ทางเปิดแล้ว ไปเถิด... อย่าห่วงข้า', reward: { exp: 14000, gold: 1800, dia: 5 } },
  e6_5: { chEnd: 'บทที่ 6: ทุ่งน้ำแข็งที่หยุดนิ่ง', ch: 6, name: 'The Frost Monarch', giver: 'z2', turnin: 'z2', lvl: 62, prev: 'e6_4', obj: { kill: 'frost_monarch', n: 1 },
    text: 'Frost Monarch ผู้พิทักษ์ผนึกน้ำ แช่แข็งเวลาไว้เพื่อปกป้องผนึก ไปสงบมันเถิด',
    done: 'หิมะ... ร่วงลงพื้นแล้ว ข้ารู้สึกหนาวเป็นครั้งแรกในร้อยปี มันดีจริง ๆ', reward: { exp: 30000, gold: 4000, dia: 45, items: [['upgrade_stone', 12]] } },
  // Chapter 7: Gloomwood · ผู้พิทักษ์นิกซ์ (z3)
  e7_1: { ch: 7, name: 'Fear of the Dark', giver: 'z2', turnin: 'z3', lvl: 65, prev: 'e6_5', obj: { visit: 'gloom' },
    text: 'ผนึกมืดอยู่ใน Gloomwood ป่าที่ใคร ๆ ก็กลัว ไม่มีใครยอมนำทาง เจ้าต้องไปเอง',
    done: 'เจ้าเข้ามาในป่าของข้าทำไม', reward: { exp: 16000, gold: 1800 } },
  e7_2: { ch: 7, name: 'The Watcher', giver: 'z3', turnin: 'z3', lvl: 66, prev: 'e7_1', skipRace: 'nocturne', obj: { kill: 'thorn_stalker', n: 10 },
    text: 'อยากให้ข้าไว้ใจรึ? ปราบ Thorn Stalker ที่ล่าคนในป่า 10 ตัว แล้วค่อยคุยกัน',
    done: 'ฝีมือไม่เลว... เอาเถอะ ข้าจะฟังเจ้า', reward: { exp: 20000, gold: 2000 } },
  e7_3: { ch: 7, name: 'Bark of the Old Trees', giver: 'z3', turnin: 'z3', lvl: 68, prev: 'e7_2', obj: { collect: 'gloom_bark', n: 8 },
    text: 'Gloom Bark จากต้นไม้เก่าใช้ทำเครื่องรางกันความว่างเปล่า เก็บมาให้ข้า 8 ชิ้น',
    done: 'ใส่ไว้ เครื่องรางนี้จะช่วยเจ้าตอนเข้าใกล้ความว่างเปล่า', reward: { exp: 24000, gold: 2200, items: [['hi_hp_potion', 8]] } },
  e7_4: { ch: 7, name: 'Graves of the Old Guard', giver: 'z3', turnin: 'z3', lvl: 70, prev: 'e7_3', obj: { kill: 'grave_sentinel', n: 10 },
    text: 'Hollow Choir ปลุกนักรบเผ่าข้าที่ตายไปแล้วให้ลุกขึ้นมาเป็น Grave Sentinel ปล่อยพวกเขาไป 10 ตน',
    done: 'บรรพบุรุษของข้าได้หลับอีกครั้ง ขอบใจ', reward: { exp: 28000, gold: 2400, dia: 5 } },
  e7_5: { chEnd: 'บทที่ 7: ป่าแห่งเงา', ch: 7, name: 'Mother of Thorns', giver: 'z3', turnin: 'z3', lvl: 72, prev: 'e7_4', obj: { kill: 'thorn_widow', n: 1 },
    text: 'Widow of Thorns ผู้ปกป้องป่า คลุ้มคลั่งจนคิดว่าทุกคนคือผู้บุกรุก สงบนางเถิด ผนึกมืดอยู่ในรังของนาง',
    done: 'ป่าสงบแล้ว ข้าจะเป็นพันธมิตรของเจ้า', reward: { exp: 60000, gold: 5000, dia: 50, items: [['upgrade_stone', 14]] } },
  // Chapter 8: Stormspire Ridge · นักขี่ควิล (z4), with ผู้เฝ้าฟ้าเรน
  e8_1: { ch: 8, name: 'Climbing the Storm', giver: 'z3', turnin: 'z4', lvl: 75, prev: 'e7_5', obj: { visit: 'storm' },
    text: 'ผนึกแสงอยู่บน Stormspire Ridge ผู้เฝ้าฟ้าเรน ตามไปรอที่นั่นแล้ว หา นักขี่ควิล ที่ตีนเขา',
    done: 'เรนบอกว่าเจ้าจะมา ขึ้นไปพร้อมกันเถอะ', reward: { exp: 30000, gold: 2400 } },
  e8_2: { ch: 8, name: 'Phantoms of Lightning', giver: 'z4', turnin: 'z4', lvl: 77, prev: 'e8_1', obj: { kill: 'tempest_phantom', n: 10 },
    text: 'Tempest Phantom สะท้อนความทรงจำที่เจ็บปวดของคนที่มันแตะ ระวังตัว แล้วปราบมัน 10 ตัว',
    done: 'เจ้าเห็นอะไรรึ? หน้าซีดเชียว', reward: { exp: 38000, gold: 2600 } },
  e8_3: { ch: 8, name: 'Feathers of the Gale', giver: 'z4', turnin: 'z4', lvl: 79, prev: 'e8_2', obj: { collect: 'storm_feather', n: 8 },
    text: 'ลมบนยอดแรงจนคนธรรมดาปลิว เอา Storm Feather มา 8 อัน ข้าจะทำเครื่องถ่วงให้',
    done: 'ใส่นี่ไว้ ลมจะพาเจ้าขึ้นไปไม่ได้', reward: { exp: 44000, gold: 2800, items: [['hi_mp_potion', 8]] } },
  e8_4: { chEnd: 'บทที่ 8: ยอดเขาพายุ', ch: 8, name: 'The Stormlord', giver: 'z4', turnin: 'z4', lvl: 82, prev: 'e8_3', obj: { kill: 'stormlord', n: 1 },
    text: 'Stormlord ผู้พิทักษ์ผนึกแสงคลั่งจนฟ้าแตก บนยอดเขามีคนรอเจ้าอยู่... ชายสวมหน้ากาก',
    done: 'ผนึกแสงยังอยู่ครบ... เขาไม่ได้เอาไป', reward: { exp: 110000, gold: 6000, dia: 55, items: [['upgrade_stone', 16]] } },
  // Chapter 9: Abyssal Rift · หุ่นแกนกลาง 07 (z5)
  e9_1: { ch: 9, name: 'Edge of Nothing', giver: 'z4', turnin: 'z5', lvl: 85, prev: 'e8_4', obj: { visit: 'abyss' },
    text: 'ผนึกทั้งห้ามั่นคงแล้ว แต่รอยแยกของพิธี Chronos ยังเปิดอยู่ ลงไปที่ Abyssal Rift',
    done: 'ระบบ... ตรวจพบ... สิ่งมีชีวิตที่มีแสง...', reward: { exp: 60000, gold: 3000 } },
  e9_2: { ch: 9, name: 'The Sleeping Soldier', giver: 'z5', turnin: 'z5', lvl: 86, prev: 'e9_1', obj: { kill: 'null_wisp', n: 12 },
    text: 'พลังงาน... ต่ำ... Null Wisp ดูดแสงจากแกนของข้า... ปราบ 12 ตัว... เพื่อปลุก...',
    done: 'ระบบ... ออนไลน์เต็มรูปแบบ', reward: { exp: 70000, gold: 3200 } },
  e9_3: { ch: 9, name: 'Dust of the Void', giver: 'z5', turnin: 'z5', lvl: 88, prev: 'e9_2', obj: { collect: 'void_dust', n: 8 },
    text: 'Void Dust คือเศษของโลกที่ถูกความว่างเปล่ากัดกิน ข้าต้องวิเคราะห์ 8 หน่วย เพื่อหาทางปิดรอยแยก',
    done: 'ผลวิเคราะห์: รอยแยกถูกค้ำไว้ด้วยประตู ประตูนั้นมีชีวิต', reward: { exp: 80000, gold: 3400, items: [['hi_hp_potion', 10]] } },
  e9_4: { ch: 9, name: 'Orders of the King', giver: 'z5', turnin: 'z5', lvl: 90, prev: 'e9_3', obj: { kill: 'abyss_knight', n: 10 },
    text: 'Abyss Knight คือ Automa ที่ยังทำตามคำสั่งของราชาอยู่ พวกเขาไม่เคยได้เลือก ปลดพวกเขา 10 ตน',
    done: 'พวกเขาเป็นอิสระแล้ว... แบบที่พวกเราควรเป็น', reward: { exp: 90000, gold: 3600, dia: 5 } },
  e9_5: { chEnd: 'บทที่ 9: รอยแยกความว่างเปล่า', ch: 9, name: 'The Gate', giver: 'z5', turnin: 'z5', lvl: 92, prev: 'e9_4', obj: { kill: 'rift_colossus', n: 1 },
    text: 'Rift Colossus ไม่ใช่ผู้พิทักษ์ผนึก มันคือประตูของคุก Chronos รวมพวกให้มากที่สุดแล้วไปโค่นมัน',
    done: 'ประตูล้มแล้ว บันไดแสงเปิดขึ้นฟ้า', reward: { exp: 220000, gold: 8000, dia: 60, items: [['upgrade_stone', 18]] } },
  // Chapter 10: Celestial Summit · นักพยากรณ์เสนา (z6), all allies
  e10_1: { ch: 10, name: 'Gathering of Light', giver: 'z5', turnin: 'z6', lvl: 95, prev: 'e9_5', obj: { visit: 'astral' },
    text: 'ขึ้นบันไดแสงไปที่ Celestial Summit พันธมิตรทุกคนรออยู่ที่เชิงเขา',
    done: 'ข้าเห็นเจ้ามาในนิมิต ผู้ผูกแสง', reward: { exp: 120000, gold: 4000 } },
  e10_2: { ch: 10, name: 'The Seraph Wall', giver: 'z6', turnin: 'z6', lvl: 96, prev: 'e10_1', obj: { kill: 'seraph_knight', n: 10 },
    text: 'Seraph Knight ทหารของสวรรค์ถูกเวลาบิดเบือน ขวางทางขึ้นยอด ฝ่ากำแพงนั้นไป 10 นาย',
    done: 'กำแพงพังแล้ว แต่มีคนรอเจ้าอยู่ข้างบน', reward: { exp: 150000, gold: 4400 } },
  e10_3: { ch: 10, name: 'Master and Student', giver: 'z6', turnin: 'z6', lvl: 98, prev: 'e10_2', obj: { kill: 'zenith_guardian', n: 8 },
    text: 'อาจารย์เคล ขึ้นมาถึงแล้ว เขาอยากคุยกับชายหน้ากาก ปราบ Zenith Guardian 8 ตน เปิดทางให้เขา',
    done: 'สองคนนั้น... มีเรื่องค้างคากันมานาน', reward: { exp: 180000, gold: 4800, dia: 5 } },
  e10_4: { ch: 10, name: "Lina's Ribbon", giver: 'z6', turnin: 'z6', lvl: 99, prev: 'e10_3', obj: { collect: 'astral_essence', n: 8 },
    text: 'แท่นหินบนยอดเขาถูกผนึกด้วยแสง ใช้ Astral Essence 8 หน่วยเปิดมัน',
    done: 'บนแท่นมีริบบิ้นเด็กผูกอยู่... เก็บไว้ให้ดี', reward: { exp: 200000, gold: 5000, items: [['hi_hp_potion', 10]] } },
  e10_5: { chEnd: 'บทที่ 10: ยอดเขาสวรรค์ · จบภาคแรก', ch: 10, name: 'The Aeon Drake', giver: 'z6', turnin: 'z6', lvl: 100, prev: 'e10_4', obj: { kill: 'aeon_drake', n: 1 },
    text: 'Vesper ใช้แสงที่ขโมยมาทั้งหมดปลุก Aeon Drake มังกรผู้กลืนกินเวลา นี่คือศึกปิดภาคแรก',
    done: 'จบแล้ว... หรือเพิ่งเริ่มกันแน่', reward: { exp: 400000, gold: 15000, dia: 100, items: [['upgrade_stone', 25]] } },
};

// Thai quest names (the English original stays in `en`)
const TH_NAMES = {'c1_1': 'แสงใหม่', 'c1_2': 'จัดการเจ้าเด้งดึ๋ง', 'c1_3': 'สปอร์ทำยา', 'c1_4': 'หมูป่าหนามทางตะวันออก', 'c1_5': 'มุ่งสู่แสงเรือง', 'c1_6': 'ผู้พิทักษ์ผลึก', 'd_1': 'เสียงสะท้อนใต้พิภพ', 'd_2': 'แสงที่กัดได้', 'd_3': 'ฝุ่นแสงสำหรับเตาหลอม', 'd_4': 'ก้อนหินเดินได้', 'd_5': 'หัวใจศิลา', 'd_6': 'มารดาแห่งโพรงลึก', 's_craft': 'งานคราฟต์ชิ้นแรก', 's_fish': 'มื้อเย็นจากบ่อปลา', 'adv2_1': 'บททดสอบพลัง', 'adv2_2': 'บททดสอบความกล้า', 'adv2': 'บททดสอบของอาจารย์', 'adv3': 'เส้นทางแห่งตำนาน', 'c2_1': 'เหนือหมู่เมฆ', 'c2_2': 'ภูตละอองดาว', 'c2_3': 'สำรวจหินดวงดาว', 'c2_4': 'ปีกแห่งพายุ', 'c2_5': 'มังกรดาวตก', 'e5_1': 'ดินแดนเถ้าถ่าน', 'e5_2': 'ดับไฟวุ้นเพลิง', 'e5_3': 'เมล็ดพันธุ์ใต้เถ้า', 'e5_4': 'ค่ายของคณะประสานเสียง', 'e5_5': 'หัวใจแห่งกองเพลิง', 'e6_1': 'หิมะที่ไม่ร่วงหล่น', 'e6_2': 'อัศวินน้ำแข็ง', 'e6_3': 'เศษเสี้ยวกาลเวลาที่หยุดนิ่ง', 'e6_4': 'คำขอของฤๅษี', 'e6_5': 'จักรพรรดิน้ำแข็ง', 'e7_1': 'ความกลัวในความมืด', 'e7_2': 'ผู้เฝ้ามอง', 'e7_3': 'เปลือกไม้ต้นไม้เฒ่า', 'e7_4': 'สุสานทหารรักษาการณ์', 'e7_5': 'มารดาแห่งหนาม', 'e8_1': 'ไต่ขึ้นสู่พายุ', 'e8_2': 'ภูตสายฟ้า', 'e8_3': 'ขนนกแห่งลมกรด', 'e8_4': 'เจ้าแห่งพายุ', 'e9_1': 'ขอบแห่งความว่างเปล่า', 'e9_2': 'ทหารผู้หลับใหล', 'e9_3': 'ฝุ่นแห่งความว่างเปล่า', 'e9_4': 'คำสั่งของราชา', 'e9_5': 'ประตูมิติ', 'e10_1': 'การรวมตัวของแสง', 'e10_2': 'กำแพงเซราฟ', 'e10_3': 'อาจารย์และศิษย์', 'e10_4': 'ริบบิ้นของลีนา', 'e10_5': 'มังกรนิรันดร์'};
for (const [id, n] of Object.entries(TH_NAMES)) if (QUESTS[id]) { QUESTS[id].en = QUESTS[id].name; QUESTS[id].name = n; }

export function questState(p, id) {
  const q = QUESTS[id];
  if (!q) return 'none';
  if (q.retired || p.qdone.includes(id)) return 'done';
  if (q.tier && (p.tier || 1) >= q.tier) return 'done';
  if (q.below && (p.tier || 1) >= q.below) return 'done';
  if (q.skipRace && p.race === q.skipRace) return 'done';
  if (p.quests[id]) return questReady(p, id) ? 'ready' : 'active';
  if (q.prev && questState(p, q.prev) !== 'done') return 'locked';
  if (Math.max(p.lvl, p.peak || 0) < q.lvl) return 'locked'; // a reborn character keeps the quests its best level had opened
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
