// Story scenes: full-screen panels shown once, when a quest is accepted or handed in, or a map is first entered.
// Each panel: { bg, face, who, text, v }. bg / face are files in public/art/story (bg 16:9, face square);
// v names a voice line in public/art/voice. A missing file is simply left out by the client.
// `race` on a panel swaps it for players of that race.
// Scenes are keyed by trigger: 'accept:<quest>', 'done:<quest>', 'enter:<map>'.

const P = (bg, face, who, text, extra = {}) => ({ bg, face, who, text, ...extra });

export const SCENES = {
  // ---------------------------------------------------------------- Prologue
  prologue: { title: 'บทนำ: แสงใหม่', on: 'accept:c1_2', panels: [
    P('lumina_tree', null, '', 'กลางโลกมีต้นไม้ยักษ์ชื่อ Lumina แสงของมันเรียกว่า Lumen ไหลลงดินกลายเป็นผลึก และลอยขึ้นฟ้ากลายเป็นดาว', { v: 'n_prologue1' }),
    P('lumina_tree', null, '', 'สิ่งมีชีวิตทุกชนิด รวมถึงมอนสเตอร์ ล้วนมีแสง Lumen อยู่ในตัว... แต่หลายปีมานี้ แสงของต้นไม้เริ่มจางลง', { v: 'n_prologue2' }),
    P('meadow_dawn', null, '', 'คุณตื่นขึ้นบนเนินหญ้านอกหมู่บ้าน จำอะไรไม่ได้เลย นอกจากแสงสีทองในฝัน', { v: 'n_prologue3' }),
    P('meadow_dawn', 'tomo', 'ผู้เฒ่าโทโมะ', 'รอยแสงบนฝ่ามือเจ้า... ผู้ผูกแสง (Lightbound) ไม่เคยมีใครเห็นมาตั้งร้อยปีแล้ว', { v: 'tomo_prologue',
      race: {
        sylvan: { text: 'ลูกหลานของป่า... และยังมีรอยแสงบนฝ่ามืออีก ต้นไม้คงเรียกเจ้ากลับมาเอง เจ้าคือผู้ผูกแสง (Lightbound)', v: 'tomo_pro_sylvan' },
        nocturne: { text: 'ชาว Nocturne มีรอยแสงบนฝ่ามือ? ไม่เคยมีมาก่อนเลย... แต่ไม่ผิดแน่ เจ้าคือผู้ผูกแสง (Lightbound)', v: 'tomo_pro_nocturne' },
        automa: { text: 'กลจักรที่มีรอยแสง... ต้นไม้เลือกได้แปลกดีนัก แต่ไม่ผิดแน่ เจ้าคือผู้ผูกแสง (Lightbound)', v: 'tomo_pro_automa' },
      } }),
    P('meadow_dawn', 'tomo', 'ผู้เฒ่าโทโมะ', 'ช่วงนี้มอนสเตอร์ในทุ่งดุร้ายผิดปกติ ผู้ผูกแสงเท่านั้นที่ผนึกมันเป็น Kin ได้ ช่วยหมู่บ้านเราหน่อยนะ', { v: 'tomo_prologue2' }),
  ] },
  cloak: { title: 'รอยเท้าในทุ่ง', on: 'done:c1_4', panels: [
    P('meadow_dawn', 'tomo', 'ผู้เฒ่าโทโมะ', 'Thornboar หนีอะไรบางอย่างมา... แล้วนี่รอยเท้าใคร? คนสวมเสื้อคลุมดำเดินผ่านทุ่งไปทางถ้ำ', { v: 'tomo_cloak' }),
  ] },
  // ---------------------------------------------------------------- Chapter 1
  warden: { title: 'บทที่ 1: ผลึกที่ส่งเสียง', on: 'accept:c1_6', panels: [
    P('cavern_seal', 'bram', 'Miner Bram', 'ผนังถ้ำ "ฮัมเพลง" ทุกคืนเลยนะ ลูกน้องข้าไม่มีใครกล้าลงไปแล้ว', { v: 'bram_hum' }),
    P('cavern_seal', null, '', 'เสียงแผ่วเบาดังจากผลึก: "...ผู้พิทักษ์... กำลังหลับไม่สนิท..."'),
    P('cavern_seal', null, 'Crystal Warden', '"ผู้บุกรุก... ข้าต้องปกป้อง... ผนึก..."'),
  ] },
  warden_end: { title: 'ผนึกแห่งดิน', on: 'done:c1_6', panels: [
    P('cavern_seal', null, 'Crystal Warden', '"แสงของเจ้า... อบอุ่นเหมือนต้นไม้... ขอบใจ... ข้าหลับได้แล้ว"', { v: 'warden_sleep' }),
    P('cavern_seal', 'bram', 'Miner Bram', 'ดูนี่สิ... รอยกรงเล็บสีม่วงบนแท่นผนึก มีคนมาที่นี่ก่อนเจ้า'),
  ] },
  // ---------------------------------------------------------------- Chapter 2
  purple: { title: 'เส้นแสงสีม่วง', on: 'done:d_5', panels: [
    P('forge', 'garo', 'ช่างตีเหล็กกาโร่', 'ข้าหลอมหัวใจหินดู... มีเส้นแสงสีม่วงปนอยู่ มีคนกำลังดูดแสงออกจากที่นี่'),
  ] },
  vesper1: { title: 'บทที่ 2: คนสวมหน้ากาก', on: 'accept:d_6', panels: [
    P('hollow_vesper', null, '', 'ข้างรังของ Matriarch มีชายสวมหน้ากากเงินยืนอยู่ ในมือมีลูกแก้วที่ดูดแสงออกมา'),
    P('hollow_vesper', 'vesper', 'Vesper', 'ผู้ผูกแสงรึ... มาช้าไปหน่อยนะ', { v: 'vesper_late' }),
    P('hollow_vesper', 'vesper', 'Vesper', 'อย่าเข้าใจผิด ข้าไม่ได้มาเพื่อทำลาย ข้ามาเพื่อ "แก้ไข"', { v: 'vesper_fix' }),
    P('hollow_vesper', null, '', 'เขาหายไปในหมอกม่วง... Matriarch คลุ้มคลั่งแล้วพุ่งเข้าใส่คุณ!'),
  ] },
  vesper1_end: { title: 'ต้องแข็งแกร่งกว่านี้', on: 'done:d_6', panels: [
    P('meadow_dawn', 'tomo', 'ผู้เฒ่าโทโมะ', 'ชายสวมหน้ากาก... ถ้าเจ้าจะสู้กับคนแบบนั้น เจ้าต้องแข็งแกร่งกว่านี้ ไปหา อาจารย์เคล เถิด', { v: 'tomo_stronger' }),
  ] },
  // ---------------------------------------------------------------- Chapter 2.5
  kael_trial: { title: 'บทที่ 2.5: บททดสอบของอาจารย์', on: 'done:adv2', panels: [
    P('kael_dojo', 'kael', 'อาจารย์เคล', 'เจ้าสู้คล้ายคนคนหนึ่งที่ข้าเคยสอน... เขาเก่งที่สุดในบรรดาลูกศิษย์ของข้า', { v: 'kael_student' }),
    P('kael_dojo', 'kael', 'อาจารย์เคล', 'แต่เขาหายไปตั้งแต่วันที่หมู่บ้าน Ashford หายไปจากแผนที่'),
  ] },
  kael_legend: { title: 'เส้นทางของตำนาน', on: 'accept:adv3', panels: [
    P('kael_dojo', 'kael', 'อาจารย์เคล', 'สายที่สามคือเส้นทางของตำนาน... ลูกศิษย์คนนั้นของข้าก็เคยไปถึงตรงนี้'),
  ] },
  // ---------------------------------------------------------------- Chapter 3
  ruins: { title: 'บทที่ 3: ซากอาณาจักรใต้น้ำ', on: 'enter:ruins', panels: [
    P('sunken_city', 'ilse', 'Scholar Ilse', 'ที่นี่คือเมืองของอาณาจักรโบราณ... อาณาจักรของ Chronos ราชาองค์สุดท้าย', { v: 'ilse_city' }),
    P('sunken_city', 'ilse', 'Scholar Ilse', 'ศิลาเขียนว่า "ราชาผู้ไม่ยอมตาย" เขาพยายามหยุดเวลา จนฟ้าแตกเป็นรอย กลายเป็นความว่างเปล่า (the Void)'),
    P('moon_fall', 'ilse', 'Scholar Ilse', 'ต้นไม้ Lumina ใช้แสงเกือบทั้งหมดผนึกเขาไว้ แล้วแบ่งพลังเป็นผนึกธาตุ ฝากไว้กับผู้พิทักษ์ในแต่ละดินแดน'),
    P('moon_fall', 'ilse', 'Scholar Ilse', 'ผู้พิทักษ์ไม่ได้ชั่วร้าย แสงที่จางลงทำให้พวกมันคลุ้มคลั่ง... แม้แต่ Moonfall Titan ก็แค่เศษดวงจันทร์ที่หาทางกลับขึ้นฟ้า'),
  ] },
  ruins_end: { title: 'น้ำตาของต้นไม้', on: 'done:adv3', panels: [
    P('sunken_city', 'ilse', 'Scholar Ilse', 'ศิลาแผ่นสุดท้ายเขียนว่า "ดาวที่ร่วง คือน้ำตาของต้นไม้" เจ้าต้องขึ้นไปที่ Starfall Highlands'),
  ] },
  // ---------------------------------------------------------------- Chapter 4
  starfall: { title: 'บทที่ 4: น้ำตาของต้นไม้', on: 'accept:c2_1', panels: [
    P('starfall_sky', null, '', 'ดาวตกถี่ขึ้นทุกคืน แต่ละดวงคือกิ่งก้านแสงของต้นไม้ที่หักลงมา'),
    P('starfall_sky', 'ren', 'ผู้เฝ้าฟ้าเรน', 'ต้นไม้กำลังอ่อนแรง และ Starfall Drake ที่เคยกินดาวเพื่อเก็บแสงไว้... ตอนนี้กินจนคลั่ง', { v: 'ren_tree' }),
  ] },
  vesper2: { title: 'Vesper ครั้งที่ 2', on: 'accept:c2_5', panels: [
    P('starfall_sky', 'vesper', 'Vesper', 'เจ้าก็เห็นแล้วนี่ ต้นไม้กำลังจะตาย ไม่ว่าเจ้าจะฆ่ามอนสเตอร์ไปอีกกี่ตัว', { v: 'vesper_dying' }),
    P('starfall_sky', 'vesper', 'Vesper', 'ถ้าย้อนเวลาได้ ทุกอย่างจะกลับไปเหมือนเดิม ไม่มีใครต้องเสียใคร', { v: 'vesper_rewind' }),
    P('starfall_sky', null, 'คุณ', '"แล้วคนที่อยู่ตอนนี้ล่ะ? ...เจ้าเสียใครไป?"'),
  ] },
  compass: { title: 'เข็มทิศดาว', on: 'done:c2_5', give: [['star_compass', 1]], panels: [
    P('star_compass', 'ren', 'ผู้เฝ้าฟ้าเรน', 'รับนี่ไป เข็มทิศดาว ผนึกธาตุทั้งห้าอยู่ในดินแดนชายขอบ ถ้า Vesper ไปถึงก่อน...'),
    P('star_compass', null, '', 'เข็มทิศชี้ไปที่ Emberwaste (Lv 45+)'),
  ] },
  // ---------------------------------------------------------------- Chapter 5
  ember: { title: 'บทที่ 5: ดินแดนเถ้าถ่าน', on: 'accept:e5_1', panels: [
    P('ember_camp', 'dara', 'นักเดินเถ้าดารา', 'ที่นี่เคยเป็นทุ่งข้าวสาลีที่อุดมสมบูรณ์... จนกระทั่ง Pyre Tyrant คลั่งแล้วเผาทุกอย่าง', { v: 'dara_wheat' }),
    P('ember_camp', 'dara', 'นักเดินเถ้าดารา', 'เดือนก่อน มีคนใส่หน้ากากเดินเข้าไปในปล่องภูเขาไฟ ข้าเห็นกับตา'),
  ] },
  ember_boss: { title: 'หัวใจแห่งเปลวเพลิง', on: 'accept:e5_5', panels: [
    P('ember_camp', null, 'Pyre Tyrant', '"ไฟ... ไม่เคยดับ... เพราะข้ากลัวความมืด..."'),
  ] },
  ember_end: { title: 'ผนึกไฟ', on: 'done:e5_5', panels: [
    P('ember_sprout', null, 'Pyre Tyrant', '"แสงกลับมาแล้ว... ข้าไม่ต้องเผาเพื่อให้สว่างอีกแล้ว"'),
    P('ember_sprout', 'dara', 'นักเดินเถ้าดารา', 'ดูสิ... หญ้าต้นแรกงอกขึ้นจากเถ้า ข้า... ขอบใจนะ', { v: 'dara_grass' }),
  ] },
  // ---------------------------------------------------------------- Chapter 6
  frost: { title: 'บทที่ 6: ทุ่งน้ำแข็งที่หยุดนิ่ง', on: 'accept:e6_1', panels: [
    P('frost_still', null, '', 'ที่ Frostveil หิมะค้างอยู่กลางอากาศ เวลาที่นี่ช้าลงจริง ๆ เพราะพลังของ Chronos รั่วออกมา'),
    P('frost_still', 'solveig', 'ฤๅษีโซลเวก', 'ข้าไม่แก่ลงมาร้อยปีแล้วเจ้าหนู... มันไม่ได้น่ายินดีอย่างที่คิดหรอก'),
  ] },
  frost_wish: { title: 'ความปรารถนาของฤาษี', on: 'accept:e6_4', panels: [
    P('frost_still', 'solveig', 'ฤๅษีโซลเวก', 'ข้าหยุดอยู่ที่เดิมมาร้อยปี ไม่ต้องเสียใครอีก... แต่ก็ไม่ได้มีใครใหม่เลย', { v: 'solveig_alone' }),
    P('frost_still', 'solveig', 'ฤๅษีโซลเวก', 'เวลาที่หยุดนิ่ง ไม่ใช่ชีวิตหรอกเจ้าหนู ทำให้มันเดินต่อเถอะ แม้ข้าจะแก่ลงก็ตาม', { v: 'solveig_life' }),
  ] },
  frost_end: { title: 'ผนึกน้ำ', on: 'done:e6_5', panels: [
    P('frost_thaw', null, '', 'หิมะที่ค้างอยู่กลางอากาศร่วงลงพื้นพร้อมกัน เวลาเดินต่อแล้ว'),
    P('frost_thaw', 'kael', 'จดหมายจาก อาจารย์เคล', 'เจ้าได้เห็นแล้วว่าการหยุดเวลาคืออะไร การจุติคือสิ่งตรงข้าม คือการเริ่มใหม่โดยไม่ลืมสิ่งที่เรียนรู้'),
  ] },
  // ---------------------------------------------------------------- Chapter 7
  gloom: { title: 'บทที่ 7: ป่าแห่งเงา', on: 'accept:e7_1', panels: [
    P('gloom_forest', null, '', 'ชาวบ้านไม่ยอมนำทางเข้า Gloomwood พวกเขาเชื่อว่าเป็นถิ่นของปีศาจ คุณต้องเข้าป่าเพียงลำพัง'),
    P('gloom_forest', 'nyx', 'ผู้พิทักษ์นิกซ์', 'คนนอกอีกแล้ว... ข้าไม่ไว้ใจเจ้า พิสูจน์ตัวเองก่อน', { v: 'nyx_distrust',
      race: { nocturne: { text: 'พี่น้อง... ไม่ได้เจอคนเผ่าเดียวกันนานแล้ว เข้ามาเถิด ป่านี้ต้อนรับเจ้า', v: 'nyx_kin' } } }),
    P('gloom_forest', 'nyx', 'ผู้พิทักษ์นิกซ์', 'ความมืดกับความว่างเปล่าไม่ใช่สิ่งเดียวกัน ความมืดคือที่ที่แสงพักผ่อน ส่วนความว่างเปล่าคือที่ที่แสงหายไปตลอดกาล'),
  ] },
  gloom_end: { title: 'ผนึกมืด', on: 'done:e7_5', panels: [
    P('gloom_tree', 'nyx', 'ผู้พิทักษ์นิกซ์', 'เผ่าข้าเฝ้าป่านี้มาพันปี ไม่ให้ความว่างเปล่าซึมเข้ามา ตอนนี้ข้าเป็นพันธมิตรของเจ้า'),
    P('gloom_tree', 'nyx', 'ผู้พิทักษ์นิกซ์', 'ข้าเคยเห็นชายหน้ากากเงินนั่น... เขาร้องไห้อยู่ใต้ต้นไม้ใหญ่ เมื่อสามคืนก่อน', { v: 'nyx_cry' }),
  ] },
  // ---------------------------------------------------------------- Chapter 8
  storm: { title: 'บทที่ 8: ยอดเขาพายุ', on: 'accept:e8_1', panels: [
    P('storm_peak', 'ren', 'ผู้เฝ้าฟ้าเรน', 'ผนึกแสงคือผนึกสุดท้ายก่อนถึงรอยแยกความว่างเปล่า ข้าตามมาช่วยแล้ว'),
  ] },
  ashford: { title: 'ภาพหลอนของสายฟ้า', on: 'done:e8_2', panels: [
    P('ashford_memory', null, '', 'Tempest Phantom สลายไป ทิ้งภาพความทรงจำไว้: หมู่บ้านเล็ก ๆ ถูกความว่างเปล่ากลืนหายไปทีละหลัง'),
  ] },
  vesper3: { title: 'พันธมิตรที่ไม่ไว้ใจกัน', on: 'accept:e8_4', panels: [
    P('storm_seal', 'vesper', 'Vesper', 'ภาพที่เจ้าเห็นเมื่อกี้... นั่นคือบ้านของข้า', { v: 'vesper_home' }),
    P('storm_seal', 'lina', 'Vesper', 'ข้ามีน้องสาวชื่อ Lina ตอนนั้นนางอายุเจ็ดขวบ', { v: 'vesper_lina' }),
    P('storm_seal', 'vesper', 'Vesper', 'Stormlord คลั่งจนจะทำลายเราทั้งคู่ วันนี้... เราสู้ข้างเดียวกัน'),
  ] },
  storm_end: { title: 'ผนึกแสง', on: 'done:e8_4', panels: [
    P('storm_seal', null, '', 'Vesper เอื้อมมือไปที่ผนึก... ลังเลอยู่นาน แล้วหันหลังเดินจากไป โดยไม่เอาแสงไปแม้แต่น้อย'),
    P('storm_seal', 'ren', 'ผู้เฝ้าฟ้าเรน', 'เขาไม่เอาไป... ทำไมกัน?'),
  ] },
  // ---------------------------------------------------------------- Chapter 9
  abyss: { title: 'บทที่ 9: รอยแยกความว่างเปล่า', on: 'accept:e9_1', panels: [
    P('abyss_rift', null, '', 'Abyssal Rift คือรอยแตกบนโลกที่เกิดจากพิธีของ Chronos มอนสเตอร์ที่นี่ไม่มีแสงอยู่เลย'),
  ] },
  core07: { title: 'ทหารที่หลับใหล', on: 'done:e9_2', panels: [
    P('abyss_rift', 'core07', 'หุ่นแกนกลาง 07', 'ระบบ... ออนไลน์ ข้าคือ หุ่นแกนกลาง 07 พวกเราถูกสร้างเป็นทหารของ Chronos', { v: 'core_online',
      race: { automa: { text: 'พี่น้องของข้า... เจ้าก็เลือกเหมือนข้าใช่ไหม ว่าจะไม่ใช่ทาสของใคร', v: 'core_kin' } } }),
    P('abyss_rift', 'core07', 'หุ่นแกนกลาง 07', 'วันที่ราชาถูกผนึก Automa ทุกตัวเลือก "ไม่ทำตามคำสั่ง" แล้วเดินออกมาใช้ชีวิตของตัวเอง... เว้นแต่ Abyss Knight'),
  ] },
  abyss_end: { title: 'ประตูของคุก', on: 'done:e9_5', panels: [
    P('light_stair', null, '', 'Rift Colossus ล้มลง บันไดแสงทอดขึ้นสู่ท้องฟ้า สู่ Celestial Summit'),
    P('light_stair', 'core07', 'หุ่นแกนกลาง 07', 'Vesper ขึ้นไปแล้ว เขาจะปลุก Aeon Drake มังกรผู้กลืนกินเวลา'),
  ] },
  // ---------------------------------------------------------------- Chapter 10
  summit: { title: 'บทที่ 10: ยอดเขาสวรรค์', on: 'accept:e10_1', panels: [
    P('summit_gathering', null, '', 'เรน นิกซ์ หุ่นแกนกลาง 07 และดารา มารวมตัวกันที่เชิงเขา ทุกคนที่คุณเคยช่วยไว้'),
    P('summit_gathering', 'ren', 'ผู้เฝ้าฟ้าเรน', 'ครั้งนี้เจ้าไม่ได้สู้คนเดียว ผู้ผูกแสง'),
  ] },
  reveal: { title: 'อาจารย์กับศิษย์', on: 'accept:e10_3', panels: [
    P('summit_gathering', 'kael', 'อาจารย์เคล', 'Aren... นั่นชื่อจริงของเจ้า ข้ายังจำได้', { v: 'kael_aren' }),
    P('summit_gathering', 'vesper', 'Vesper', 'ท่านอาจารย์ วันนั้นท่านอยู่ไหน? ท่านบอกว่าจะปกป้องทุกคน', { v: 'vesper_where' }),
    P('summit_gathering', 'kael', 'อาจารย์เคล', '...ข้าไปไม่ทัน ข้าขอโทษ ข้าขอโทษมายี่สิบปีแล้ว', { v: 'kael_sorry' }),
  ] },
  ribbon: { title: 'ริบบิ้นของ Lina', on: 'done:e10_4', give: [['lina_ribbon', 1]], panels: [
    P('ribbon_altar', 'lina', '', 'ริบบิ้นเด็กผูกอยู่ที่แท่นหิน ปักชื่อเล็ก ๆ ว่า "Lina"'),
  ] },
  finale: { title: 'บทสรุปภาคแรก', on: 'done:e10_5', give: [['vesper_mask', 1]], announce: 'finale', panels: [
    P('lina_light', null, '', 'Aeon Drake ไม่ได้ตาย มันสำรอกเวลาที่กลืนไปออกมาเป็นภาพความทรงจำ'),
    P('lina_light', 'lina', '', 'ภาพสุดท้ายของ Lina ในวันนั้น: นางยิ้ม แล้ววิ่งเข้าไปในแสงของต้นไม้... ไม่ใช่ในความว่างเปล่า'),
    P('lina_light', 'aren', 'Aren', 'ข้าคิดว่าต้องย้อนเวลาถึงจะได้นางคืน... แต่นางอาจรอข้าอยู่ข้างหน้ามาตลอด', { v: 'aren_ahead' }),
    P('sky_tear', null, '', 'แต่แสงที่ Vesper ขโมยมาได้ทำให้ผนึกของ Chronos แตกไปแล้ว ฟ้าด้านตะวันออกฉีกออก'),
    P('sky_tear', 'chronos', 'Chronos', 'ขอบใจเจ้านะ เด็กน้อย... พันปีแห่งความนิ่งงัน จบลงแล้ว', { v: 'chronos_wake' }),
    P('sky_tear', null, '', 'จบภาคแรก · ภาค 2 เริ่มที่ Voidscar Expanse (Lv 100+) · ได้รับ Silver Mask ของ Vesper เป็นชุดแต่งตัว'),
  ] },
};

// trigger key → scene ids
export const SCENE_ON = {};
for (const [id, s] of Object.entries(SCENES)) (SCENE_ON[s.on] ||= []).push(id);

// a copy of the scene with race-specific panels swapped in, ready to send
export function sceneFor(id, race) {
  const s = SCENES[id];
  if (!s) return null;
  return { id, title: s.title, panels: s.panels.map(({ race: r, ...pn }) => {
    const o = r?.[race];
    if (!o) return pn;
    const out = { ...pn, ...o };
    if (o.text && !o.v) delete out.v; // the recorded line no longer matches the words
    return out;
  }) };
}

// every image and voice file the scenes use (for the asset script and tests)
export function sceneAssets() {
  const bg = new Set(), face = new Set(), v = new Set();
  for (const s of Object.values(SCENES)) for (const pn of s.panels) {
    if (pn.bg) bg.add(pn.bg); if (pn.face) face.add(pn.face); if (pn.v) v.add(pn.v);
    for (const r of Object.values(pn.race || {})) { if (r.face) face.add(r.face); if (r.v) v.add(r.v); }
  }
  return { bg: [...bg], face: [...face], v: [...v] };
}
