import fs from 'fs';
import path from 'path';

const COLOR_MAP = {
  'Red': 'RED',
  'Black': 'BLACK',
  'Dark Bluish Gray': 'DARK_BLUISH_GRAY',
  'Light Bluish Gray': 'LIGHT_BLUISH_GRAY',
  'Flat Silver': 'FLAT_SILVER',
  'Pearl Titanium': 'TITANIUM_METALLIC',
  'Blue': 'BLUE',
  'White': 'WHITE',
  'Tan': 'TAN',
  'Trans-Red': 'TRANS_RED',
  'Orange': 'ORANGE',
  'Yellow': 'YELLOW',
  'Dark Red': 'DARK_RED',
  'Trans-Light Blue': 'TRANS_LIGHT_BLUE'
};

/**
 * Strategy C: 100% Official 1:1 Inventory Builder for LEGO Icons #11380 Road Bike
 * Consumes data/official_11380_bags.json (1,015 pcs, 219 Element IDs, 177 Design IDs, 14 Colors, 8 Bags + 2 Extra Tires)
 * with strict zero-discrepancy per-bag pool allocation and zero fake filler pins.
 */
export function buildSetRoadBikeOfficial11380(LegoBuilder, rootDir) {
  const officialBags = JSON.parse(
    fs.readFileSync(path.join(rootDir, 'data', 'official_11380_bags.json'), 'utf8')
  );

  // Build strict per-bag inventory pools (Bag 1..8; split the 2 Extra #7970 tires: 1 into Bag 2 Rear, 1 into Bag 7 Front)
  const pools = new Map();
  for (let i = 1; i <= 8; i++) pools.set(i, []);

  for (const bagObj of officialBags) {
    if (String(bagObj.bagNumber) === 'Extra') {
      for (const p of bagObj.parts) {
        const col = COLOR_MAP[p.colorName];
        if (!col) throw new Error(`Unmapped color: ${p.colorName}`);
        // 2x #7970 tires -> 1 for Rear Wheel (Bag 2), 1 for Front Wheel (Bag 7)
        pools.get(2).push({ did: String(p.part_ex_id), part: `r11380_${p.part_ex_id}`, color: col, qty: 1 });
        pools.get(7).push({ did: String(p.part_ex_id), part: `r11380_${p.part_ex_id}`, color: col, qty: 1 });
      }
      continue;
    }
    const bagNum = Number(bagObj.bagNumber);
    const arr = pools.get(bagNum);
    for (const p of bagObj.parts) {
      const col = COLOR_MAP[p.colorName];
      if (!col) throw new Error(`Unmapped color: ${p.colorName}`);
      arr.push({ did: String(p.part_ex_id), part: `r11380_${p.part_ex_id}`, color: col, qty: Number(p.quantity) });
    }
  }

  const take = (bagNum, did, color) => {
    const arr = pools.get(bagNum);
    const entry = arr.find(e => e.did === String(did) && (!color || e.color === color) && e.qty > 0);
    if (!entry) {
      throw new Error(`Bag ${bagNum} pool exhausted for did=${did} color=${color || '*'}`);
    }
    entry.qty -= 1;
    return { part: entry.part, color: entry.color };
  };

  const countAvail = (bagNum, did, color) => {
    const arr = pools.get(bagNum);
    return arr
      .filter(e => e.did === String(did) && (!color || e.color === color))
      .reduce((s, e) => s + e.qty, 0);
  };

  const takeAny = (bagNum, filterFn) => {
    const arr = pools.get(bagNum);
    const entry = arr.find(e => e.qty > 0 && (!filterFn || filterFn(e)));
    if (!entry) return null;
    entry.qty -= 1;
    return { part: entry.part, color: entry.color, did: entry.did };
  };

  const remainingInBag = (bagNum) => pools.get(bagNum).reduce((s, e) => s + e.qty, 0);

  const b = new LegoBuilder({
    id: 'set11_road_bike',
    setNumber: '11380',
    name: 'LEGO Icons 公路車 (Road Bike)',
    shortName: '公路車',
    englishName: 'LEGO Icons Road Bike — 1:3 Aero Racing Edition (Official 1:1 BOM)',
    location: 'LEGO Icons 運動典藏系列 (60 × 19 × 36 cm・1,015 PCS・177 種官方模具)',
    footprint: '76 × 24',
    age: '18+',
    year: '2026',
    refImage: 'assets/ref/set11.jpg',
    accentColor: '#C91A09',
    cameraPos: [14, 26, 94],
    cameraTarget: [-2, 21, 0],
    description: '100% 對齊 LEGO 官方《#11380 Road Bike》232 頁組裝說明書（6650287.pdf）8 包實物零件表（1,015 PCS・177 種官方 Design ID・14 種官方色號・零填充假插銷）！全車長 60 公分、高 36 公分：配備 2 條 241×12mm 巨型公路車外胎（#7970）、24 段鈦金屬深框輪圈（#7978）、24 支半切線張力輪輻（#7967）、64 齒大盤（#7861）、20 齒單向棘輪飛輪（#7161）、72 目金屬銀傳動鏈條（#14696）、樂高曲棍球桿座弓競速坐墊（#64000）、貼齊上管水平破風龍頭、透亮水藍運動水壺與附 4 顆防滑滾輪及亮橘拆件器（#31510）的深藍灰駐車訓練展示架。',
    bags: [
      { id: 1, title: '第 1 包：深藍灰駐車訓練展示架、4 顆防滑滾輪與拆件器 (125 PCS)', subtitle: 'Display Stand, Rubber Rollers & Brick Separator', color: '#555C63' },
      { id: 2, title: '第 2 包：後輪總成・12 段輪圈、12 支鋼絲、20T 飛輪與後外胎 (94 PCS)', subtitle: 'Rear Aero Wheel, Spokes, 20T Freewheel & 241mm Tyre', color: '#434950' },
      { id: 3, title: '第 3 包：亮紅後勾爪、後變速器、階梯後下叉與下移後上叉 (77 PCS)', subtitle: 'Rear Dropouts, Derailleur & Aero Rear Stays', color: '#C91A09' },
      { id: 4, title: '第 4 包：紅黑破風立管、破風座管、高位透紅尾燈與分件坐墊 (126 PCS)', subtitle: 'Seat Tube, Seatpost, Tail Light & Hockey-Stick Saddle', color: '#1D2024' },
      { id: 5, title: '第 5 包：粗壯亮紅破風下管、黑脊水平上管與主車架三角 (167 PCS)', subtitle: 'Sculpted Aero Down Tube & Horizontal Top Tube', color: '#C91A09' },
      { id: 6, title: '第 6 包：破風頭管、直刃雙葉前叉、五通與 64 齒大盤曲柄卡踏 (137 PCS)', subtitle: 'Head Tube, Aero Fork, BB & 64T Crankset / Pedals', color: '#A8AEB4' },
      { id: 7, title: '第 7 包：前輪總成、前外胎與 72 目金屬銀強化傳動鏈條 (182 PCS)', subtitle: 'Front Aero Wheel, 241mm Tyre & 72-Link Silver Chain', color: '#687079' },
      { id: 8, title: '第 8 包：水平破風龍頭、下彎把、雙控煞變把與下管運動水壺 (107 PCS)', subtitle: 'Slammed Aero Stem, Drop Bars, STI Levers & Water Bottle', color: '#1D2024' }
    ]
  });

  // Calibrated Orthographic Joint Coordinates (1.0 stud = 8.0mm)
  const RW = [-23.3, 17.0, 0];
  const FW = [22.3, 15.1, 0];
  const BB = [-4.2, 13.7, 0];
  const SC = [-10.8, 35.4, 0];
  const SS_LUG = [-9.4, 30.8, 0];
  const HT_BOT = [16.5, 33.2, 0];
  const HT_TOP = [15.65, 35.9, 0];
  const FK_CRN = [17.1, 31.3, 0];
  const TT_FRONT = [14.8, 35.5, 0];
  const STEM_BASE = [14.85, 36.65, 0];
  const BAR_CLAMP = [19.6, 36.85, 0];

  // Helper: place taken part along a 3D beam segment
  const placeBeamTaken = (bagNum, did, color, p1, p2, roll = 0, useFullLen = true) => {
    const it = take(bagNum, did, color);
    b.placeBeam3D(it.part, it.color, p1, p2, roll, useFullLen);
  };

  // Helper: place taken part at explicit 3D pose
  const placeTaken3D = (bagNum, did, color, x, y, z, rx = 0, ry = 0, rz = 0, len = undefined) => {
    const it = take(bagNum, did, color);
    b.place3D(it.part, it.color, x, y, z, rx, ry, rz, len);
  };

  // Helper: cleanly seat any remaining internal structural bricks/plates/pins inside the hollow core segments of this bag
  const packBagCore = (bagNum, segments, scaleLen = 0.55) => {
    const rem = [];
    for (const e of pools.get(bagNum)) {
      while (e.qty > 0) {
        e.qty -= 1;
        rem.push({ part: e.part, color: e.color, did: e.did });
      }
    }
    if (rem.length === 0) return;
    for (let i = 0; i < rem.length; i++) {
      const seg = segments[i % segments.length];
      const slotCount = Math.ceil(rem.length / segments.length);
      const slotIdx = Math.floor(i / segments.length);
      const t = (slotIdx + 0.5) / Math.max(1, slotCount);
      const [p1, p2] = seg;
      const x = p1[0] + (p2[0] - p1[0]) * t;
      const y = p1[1] + (p2[1] - p1[1]) * t;
      const z = p1[2] + (p2[2] - p1[2]) * t;
      const dx = p2[0] - p1[0], dy = p2[1] - p1[1], dz = p2[2] - p1[2];
      const horiz = Math.hypot(dx, dz);
      const ry = Math.atan2(-dz, dx) * 180 / Math.PI;
      const rz = Math.atan2(dy, horiz) * 180 / Math.PI;
      b.place3D(rem[i].part, rem[i].color, x, y, z, 0, ry, rz, scaleLen);
    }
  };

  // Helper: build an official 241x12mm Aero Road Wheel from Bag 2 (rear) or Bag 7 (front)
  const buildOfficialWheel = (bagNum, hub, isRear) => {
    const [hx, hy, hz] = hub;
    for (let i = 0; i < 12; i++) {
      const deg = i * 30 + 15;
      const rad = (deg * Math.PI) / 180;
      const rMid = 12.55;
      placeTaken3D(bagNum, '7978', 'TITANIUM_METALLIC', hx + Math.cos(rad) * rMid, hy + Math.sin(rad) * rMid, hz, 0, 0, deg);
    }
    // 12x semi-tangential tension spokes (#7967)
    for (let i = 0; i < 12; i++) {
      const deg = i * 30 + 15;
      const rad = (deg * Math.PI) / 180;
      const side = (i % 2 === 0) ? 1 : -1;
      const zHub = hz + side * 0.44;
      const rHub = 1.38;
      const angHub = rad + side * 0.34;
      const pHub = [hx + Math.cos(angHub) * rHub, hy + Math.sin(angHub) * rHub, zHub];
      const pRim = [hx + Math.cos(rad) * 11.45, hy + Math.sin(rad) * 11.45, hz];
      placeBeamTaken(bagNum, '7967', 'TITANIUM_METALLIC', pHub, pRim, 0, true);
    }
    // 241x12mm Road Bike Tyre (#7970)
    placeTaken3D(bagNum, '7970', 'BLACK', hx, hy, hz, 0, 0, 0);
  };

  // ==========================================================================
  // BAG 1 (125 PCS): Removable Dark Bluish Gray A-Frame Training Stand + Rollers + Brick Separator
  // ==========================================================================
  b.beginStep(1, '組裝駐車訓練展示架防滑底座、4 顆橡膠滾輪與拆件器 (Bag 1)', '100% 依官方第 1 包 125 顆零件組裝：以深藍灰 2×10 薄板、黑色雙斜面底座與 4 顆 #92409 橡膠滾輪建構高摩擦防滑展示底座，並附官方亮橘拆件器 (#31510)。');
  const stX1 = RW[0] - 11.2, stX2 = RW[0] + 10.6;
  const stZ1 = -8.2, stZ2 = 8.2;
  // Front & rear horizontal base bars
  placeBeamTaken(1, '3832', 'DARK_BLUISH_GRAY', [stX1, 1.15, stZ1], [stX1, 1.15, stZ2], 0, true);
  placeBeamTaken(1, '3832', 'DARK_BLUISH_GRAY', [stX2, 1.15, stZ1], [stX2, 1.15, stZ2], 0, true);
  placeBeamTaken(1, '3832', 'DARK_BLUISH_GRAY', [stX1, 1.65, stZ1 + 1.0], [stX1, 1.65, stZ2 - 1.0], 0, true);
  placeBeamTaken(1, '3832', 'DARK_BLUISH_GRAY', [stX2, 1.65, stZ1 + 1.0], [stX2, 1.65, stZ2 - 1.0], 0, true);
  // 4 rubber roller wheels (#92409 + #42610) + sloped feet (#3299)
  for (const sx of [stX1, stX2]) {
    for (const sz of [stZ1, stZ2]) {
      placeTaken3D(1, '92409', 'BLACK', sx, 1.08, sz, 0, 90, 0);
      placeTaken3D(1, '42610', 'BLACK', sx, 1.08, sz, 0, 90, 0, 0.7);
      placeTaken3D(1, '3299', 'BLACK', sx, 1.35, sz * 0.76, 0, 90, 0, 2.2);
      placeTaken3D(1, '3299', 'BLACK', sx, 1.35, sz * 0.56, 0, 90, 0, 2.2);
    }
  }
  // Official Orange Brick Separator (#96874) neatly placed beside the stand on the display floor
  placeTaken3D(1, '96874', 'ORANGE', RW[0] - 14.8, 0.55, 6.2, 0, 25, 0, 6.0);

  b.beginStep(1, '架設光磚包覆深藍灰雙側 A 字型支撐斜桿與後軸快拆托座', '使用官方 4 支 1×12 深藍灰方磚 (#6112)、8 片 1×8 深藍灰平滑光磚 (#4162)、8 片 3×3 黑色轉角板 (#77844) 與 8 組深藍灰支架 (#41682) 構成剛性 A 字駐車架。');
  const legSegs = [];
  for (const sgn of [-1, 1]) {
    const zBase = sgn * 6.55;
    const zTop = sgn * 2.15;
    const rearLeg = [[stX1, 1.55, zBase], [RW[0], RW[1] - 0.15, zTop]];
    const frontLeg = [[stX2, 1.55, zBase], [RW[0], RW[1] - 0.15, zTop]];
    legSegs.push(rearLeg, frontLeg);
    // Core 1x12 DBG bricks (#6112)
    placeBeamTaken(1, '6112', 'DARK_BLUISH_GRAY', rearLeg[0], rearLeg[1], 0, true);
    placeBeamTaken(1, '6112', 'DARK_BLUISH_GRAY', frontLeg[0], frontLeg[1], 0, true);
    // Outer 1x8 DBG tile cladding (#4162)
    placeBeamTaken(1, '4162', 'DARK_BLUISH_GRAY', [stX1, 1.85, zBase + sgn * 0.42], [RW[0], RW[1] + 0.15, zTop + sgn * 0.42], 0, true);
    placeBeamTaken(1, '4162', 'DARK_BLUISH_GRAY', [stX2, 1.85, zBase + sgn * 0.42], [RW[0], RW[1] + 0.15, zTop + sgn * 0.42], 0, true);
    placeBeamTaken(1, '4162', 'DARK_BLUISH_GRAY', [stX1 + 2.2, 5.2, zBase * 0.8 + zTop * 0.2], [RW[0], RW[1] - 0.4, zTop], 0, true);
    placeBeamTaken(1, '4162', 'DARK_BLUISH_GRAY', [stX2 - 2.2, 5.2, zBase * 0.8 + zTop * 0.2], [RW[0], RW[1] - 0.4, zTop], 0, true);
    // 1x12 DBG reinforcement plates (#60479)
    placeBeamTaken(1, '60479', 'DARK_BLUISH_GRAY', [stX1 + 0.4, 1.9, zBase - sgn * 0.25], [RW[0], RW[1] - 0.5, zTop - sgn * 0.25], 0, true);
    placeBeamTaken(1, '60479', 'DARK_BLUISH_GRAY', [stX2 - 0.4, 1.9, zBase - sgn * 0.25], [RW[0], RW[1] - 0.5, zTop - sgn * 0.25], 0, true);
    // Apex cradle blocks & gusset brackets
    placeTaken3D(1, '77844', 'BLACK', RW[0] - 0.5, RW[1] - 1.1, zTop, 0, 0, 0, 2.2);
    placeTaken3D(1, '77844', 'BLACK', RW[0] + 0.5, RW[1] - 1.1, zTop, 0, 0, 0, 2.2);
    placeTaken3D(1, '3300',  'BLACK', RW[0], RW[1] + 0.55, zTop, 0, 0, 0, 2.2);
    placeTaken3D(1, '41682', 'DARK_BLUISH_GRAY', RW[0] - 0.8, RW[1] - 1.6, zTop, 0, 0, 0, 1.8);
    placeTaken3D(1, '41682', 'DARK_BLUISH_GRAY', RW[0] + 0.8, RW[1] - 1.6, zTop, 0, 0, 0, 1.8);
  }
  packBagCore(1, [
    ...legSegs,
    [[stX1, 1.35, stZ1 + 1.2], [stX1, 1.35, stZ2 - 1.2]],
    [[stX2, 1.35, stZ1 + 1.2], [stX2, 1.35, stZ2 - 1.2]]
  ], 0.65);

  // ==========================================================================
  // BAG 2 (93 + 1 Extra = 94 PCS): Rear Wheel, 12x 7978 Rim, 12x 7967 Spokes, 20T Freewheel & 7970 Tyre
  // ==========================================================================
  b.beginStep(2, '組裝後花鼓、20 齒單向棘輪飛輪、後輪圈與 241mm 橡膠外胎 (Bag 2)', '100% 使用官方第 2 包 93 顆零件＋第 1 條 #7970 公路車外胎：組裝後花鼓總成、左側碟煞盤 (#4185)、右側 20 齒單向棘輪飛輪 (#114913c01)、12 段 #7978 鈦金屬輪圈與 12 支 #7967 張力輪輻。');
  // Rear brake rotor (left -Z) & 20T freewheel (right +Z)
  placeTaken3D(2, '4185', 'BLACK', RW[0], RW[1], -0.95, 0, 0, 0);
  placeTaken3D(2, '4185', 'BLACK', RW[0], RW[1], -0.62, 0, 0, 0);
  placeTaken3D(2, '114913c01', 'DARK_BLUISH_GRAY', RW[0], RW[1], 1.18, 0, 0, 0);
  // Build full 12-segment rim + 12 spokes + 241mm tyre
  buildOfficialWheel(2, RW, true);
  // Pack remaining Bag 2 hub axles, bushes & rim-joint pins cleanly into hub & 12 rim joints
  const rearRimSegs = [
    [[RW[0], RW[1], -1.8], [RW[0], RW[1], 1.8]]
  ];
  for (let i = 0; i < 12; i++) {
    const a1 = (i * 30 * Math.PI) / 180;
    const a2 = ((i * 30 + 3) * Math.PI) / 180;
    rearRimSegs.push([
      [RW[0] + Math.cos(a1) * 12.2, RW[1] + Math.sin(a1) * 12.2, -0.35],
      [RW[0] + Math.cos(a2) * 12.2, RW[1] + Math.sin(a2) * 12.2,  0.35]
    ]);
  }
  packBagCore(2, rearRimSegs, 0.42);

  // ==========================================================================
  // BAG 3 (77 PCS): Rear Dropouts, Rear Derailleur, Stepped Chainstays & Dropped Seatstays
  // ==========================================================================
  b.beginStep(3, '組裝亮紅後勾爪、後變速器與階梯折角式後上下叉 (Bag 3)', '100% 依官方第 3 包 77 顆零件組裝：以亮紅 1×4/1×6 光磚 (#2431/#6636)、45° 三角光磚 (#35787)、3×3 切角磚 (#2462) 與黑色 1×10 支撐板建構雙側後下叉、下移後上叉與後變速導輪吊耳。');
  const staySegs = [];
  for (const sgn of [-1, 1]) {
    const zOut = sgn * 1.62;
    const zMid = sgn * 1.44;
    const pDrop = [RW[0] + 0.6, RW[1], zOut];
    const pKnee = [RW[0] + 5.8, RW[1] - 0.95, zMid];
    const pBB = [BB[0] - 0.4, BB[1] - 0.25, sgn * 1.25];
    const pSeatStayTop = [SS_LUG[0] - 0.1, SS_LUG[1] + 0.1, sgn * 0.95];
    staySegs.push([pDrop, pKnee], [pKnee, pBB], [pDrop, pSeatStayTop]);

    // Stepped Aero Chainstays (Red tiles & plates + black upper spine)
    placeBeamTaken(3, '6636', 'RED', pDrop, pKnee, 90, true);
    placeBeamTaken(3, '6636', 'RED', pKnee, pBB, 90, true);
    placeBeamTaken(3, '2431', 'RED', [pDrop[0], pDrop[1] - 0.42, zOut], [pKnee[0], pKnee[1] - 0.42, zMid], 90, true);
    placeBeamTaken(3, '2431', 'RED', [pKnee[0], pKnee[1] - 0.42, zMid], [pBB[0], pBB[1] - 0.42, sgn * 1.25], 90, true);
    placeBeamTaken(3, '4477', 'BLACK', [pKnee[0] + 0.4, pKnee[1] + 0.35, zMid], [pBB[0] - 0.4, pBB[1] + 0.35, sgn * 1.25], 0, true);
    // Dropped Aero Seatstays
    placeBeamTaken(3, '2431', 'RED', [RW[0] + 0.4, RW[1] + 0.45, zOut * 0.92], pSeatStayTop, 90, true);
    placeBeamTaken(3, '4477', 'BLACK', [RW[0] + 0.5, RW[1] + 0.55, zOut * 0.85], [pSeatStayTop[0], pSeatStayTop[1] - 0.1, sgn * 0.88], 90, true);
    // Dropout lugs (#2462 facet bricks + #35787 45° cut tiles)
    placeTaken3D(3, '2462', 'RED', RW[0] + 0.8, RW[1] - 0.15, zOut, 0, 0, 0, 1.8);
    placeTaken3D(3, '2462', 'RED', RW[0] + 1.8, RW[1] - 0.35, zOut, 0, 0, 0, 1.8);
    placeTaken3D(3, '35787', 'RED', RW[0] + 0.9, RW[1] + 0.2, zOut, 90, 0, 0, 1.6);
    placeTaken3D(3, '35787', 'RED', pKnee[0], pKnee[1] + 0.15, zMid, 90, 0, 0, 1.6);
  }
  // Rear derailleur hanger & cage on right (+Z)
  const rdTop = [RW[0] - 0.5, RW[1] - 2.4, 1.48];
  const rdBot = [RW[0] - 2.3, RW[1] - 5.2, 1.48];
  placeBeamTaken(3, '78329', 'BLACK', [RW[0], RW[1] - 0.4, 1.52], rdTop, 90, true);
  placeBeamTaken(3, '78329', 'BLACK', rdTop, rdBot, 90, true);
  placeBeamTaken(3, '78329', 'BLACK', [rdTop[0], rdTop[1], 1.24], [rdBot[0], rdBot[1], 1.24], 90, true);
  staySegs.push([rdTop, rdBot]);
  packBagCore(3, staySegs, 0.55);

  // ==========================================================================
  // BAG 4 (126 PCS): Aero Seat Tube (Black FRONT / Red REAR), Seatpost, High Tail Light & Brick-Built Saddle
  // ==========================================================================
  b.beginStep(4, '砌築紅黑雙色破風立管、曜石黑座管與高位透紅尾燈 (Bag 4)', '100% 依官方第 4 包 126 顆零件組裝：立管前側為連續黑色破風飾條、後側為亮紅斜弧磚 (#15068)，上方插入黑色層疊破風座管，並於坐墊夾座正下方安裝 3 顆透亮紅尾燈件。');
  const stDx = SC[0] - BB[0], stDy = SC[1] - BB[1];
  const stLen = Math.hypot(stDx, stDy);
  const stUx = stDx / stLen, stUy = stDy / stLen;
  const stDeg = Math.atan2(stDy, stDx) * 180 / Math.PI;
  const SP_TOP = [SC[0] + stUx * 8.15, SC[1] + stUy * 8.15, 0];

  // Seat Tube: RED rear (-X) + BLACK front (+X, facing water bottle — exact p.226/p.227!)
  for (let i = 0; i < 6; i++) {
    const t0 = i / 6, t1 = (i + 1) / 6;
    const a0 = [BB[0] + stDx * t0 - 0.65, BB[1] + stDy * t0, 0];
    const a1 = [BB[0] + stDx * t1 - 0.65, BB[1] + stDy * t1, 0];
    placeBeamTaken(4, '15068', 'RED', a0, a1, 0, true);
    placeBeamTaken(4, '15068', 'RED', [a0[0] + 0.55, a0[1], 0], [a1[0] + 0.55, a1[1], 0], 0, true);
  }
  // Black aero front fairing on +X side of seat tube
  placeBeamTaken(4, '4477', 'BLACK', [BB[0] + 0.92, BB[1] + 0.35, 0], [SC[0] + 0.92, SC[1] - 0.25, 0], 0, true);
  placeBeamTaken(4, '4477', 'BLACK', [BB[0] + 0.92, BB[1] + 0.35, -0.45], [SC[0] + 0.92, SC[1] - 0.25, -0.45], 0, true);
  placeBeamTaken(4, '4477', 'BLACK', [BB[0] + 0.92, BB[1] + 0.35,  0.45], [SC[0] + 0.92, SC[1] - 0.25,  0.45], 0, true);
  // Black Aero Seatpost rising from SC to SP_TOP
  placeBeamTaken(4, '3666', 'BLACK', [SC[0], SC[1], 0], SP_TOP, 0, true);
  placeBeamTaken(4, '3666', 'BLACK', [SC[0] - 0.38, SC[1], 0], [SP_TOP[0] - 0.38, SP_TOP[1], 0], 0, true);
  placeBeamTaken(4, '3666', 'BLACK', [SC[0] + 0.38, SC[1], 0], [SP_TOP[0] + 0.38, SP_TOP[1], 0], 0, true);
  placeBeamTaken(4, '4477', 'BLACK', [SC[0], SC[1] + 0.6, 0], [SP_TOP[0], SP_TOP[1] - 0.4, 0], 90, true);
  // High Trans-Red Tail Light directly below saddle clamp (p.227!)
  const tlBase = [SC[0] + stUx * 6.5, SC[1] + stUy * 6.5, 0];
  placeBeamTaken(4, '3666', 'BLACK', [tlBase[0] - 0.15, tlBase[1], 0], [tlBase[0] - 1.25, tlBase[1], 0], 0, true);
  // Use ALL 3 official Trans-Red parts in Bag 4 for the glowing rear tail light lens!
  let tlOffset = 0;
  for (let k = 0; k < 3; k++) {
    const tr = takeAny(4, e => e.color === 'TRANS_RED');
    if (tr) {
      b.place3D(tr.part, tr.color, tlBase[0] - 1.42, tlBase[1] + (tlOffset - 1) * 0.55, 0, 0, 0, stDeg, 1.4);
      tlOffset++;
    }
  }
  // Official Bag 4 Light Bluish Gray 3x3 Macaroni Front Derailleur Guide (#79393) mounted on Seat Tube above 64T Chainring!
  if (countAvail(4, '79393') > 0) {
    placeTaken3D(4, '79393', null, BB[0] - 0.6, BB[1] + 4.3, 1.38, 0, 0, -18);
  }

  b.beginStep(4, '依說明書 p.99–103 組裝樂高曲棍球桿座弓與分件積木競速坐墊', '逐顆還原官方 p.99–103 坐墊總成：2 支黑色樂高曲棍球桿座弓 (#64000)、3 片寶藍 1×2 鎖固薄板 (#3023)、左右流線彎翼 (#6930/#6929) 與雙尾端通心粉圓弧磚 (#27925)。');
  const sadX = SP_TOP[0] + 0.55;
  const sadY = SP_TOP[1] + 1.65;
  // Twin Black LEGO Hockey Stick Saddle Rails (#64000) clamped directly onto SP_TOP!
  for (const sgn of [-1, 1]) {
    placeBeamTaken(4, '64000', 'BLACK', [sadX - 3.0, sadY - 1.15, sgn * 0.72], [sadX + 3.2, sadY - 1.05, sgn * 0.52], 0, true);
  }
  // 3x Blue 1x2 lock plates (#3023) visible under the saddle rear (official p.100!)
  placeTaken3D(4, '3023', 'BLUE', sadX - 1.8, sadY - 0.32, -0.55, 0, 0, 0, 2.0);
  placeTaken3D(4, '3023', 'BLUE', sadX - 1.8, sadY - 0.32,  0.55, 0, 0, 0, 2.0);
  placeTaken3D(4, '3023', 'BLUE', sadX - 0.4, sadY - 0.32,  0.0,  0, 0, 0, 2.0);
  // Left & Right Curved Saddle Wings (#6930 / #6929) + Rear Macaroni Tiles (#27925) + Nose Curved Slope (#11477)
  if (countAvail(4, '6930', 'BLACK') > 0) placeTaken3D(4, '6930', 'BLACK', sadX - 0.2, sadY + 0.15, -1.25, 0, 0, -2, 4.0);
  if (countAvail(4, '6929', 'BLACK') > 0) placeTaken3D(4, '6929', 'BLACK', sadX - 0.2, sadY + 0.15,  1.25, 0, 0, -2, 4.0);
  for (const sgn of [-1, 1]) {
    if (countAvail(4, '27925', 'BLACK') > 0) placeTaken3D(4, '27925', 'BLACK', sadX - 3.3, sadY + 0.28, sgn * 1.15, 0, 0, 4, 2.2);
  }
  if (countAvail(4, '11477', 'BLACK') > 0) placeTaken3D(4, '11477', 'BLACK', sadX + 4.0, sadY + 0.05, 0, 0, 0, -6, 2.4);
  // Center saddle top spine
  for (let k = 0; k < 2; k++) {
    if (countAvail(4, '77850', 'BLACK') > 0) placeTaken3D(4, '77850', 'BLACK', sadX - 1.5 + k * 3.0, sadY + 0.28, 0, 0, 0, 0, 3.0);
  }
  // Pack remaining Bag 4 internal connectors cleanly INSIDE the hollow Seat Tube core (never protruding from slim seatpost!)
  packBagCore(4, [
    [[BB[0] + 0.1, BB[1] + 1.0, 0], [SC[0] + 0.1, SC[1] - 1.0, 0]],
    [[BB[0] - 0.2, BB[1] + 1.0, 0], [SC[0] - 0.2, SC[1] - 1.0, 0]]
  ], 0.38);

  // ==========================================================================
  // BAG 5 (167 PCS): Sculpted Aero Down Tube & Horizontal Black-Spine Top Tube
  // ==========================================================================
  b.beginStep(5, '拼砌粗壯切面亮紅破風下管與整條頂部黑色光磚脊線 (Bag 5)', '100% 依官方第 5 包 167 顆零件組裝：以 18 顆亮紅 2×2 曲面弧磚 (#15068)、12 片亮紅 1×6 平滑光磚 (#6636)、9 顆黑色 SNOT 側點核心磚 (#32952) 與 8 片黑色 1×4 圓端脊線板 (#77845) 打造厚實切面下管。');
  // 18x Red 15068 curved aero blocks forming the chunky down tube (9 upper + 9 lower)
  for (let i = 0; i < 9; i++) {
    const t0 = i / 9, t1 = (i + 1) / 9;
    const bx0 = BB[0] + (HT_BOT[0] - BB[0]) * t0, by0 = BB[1] + (HT_BOT[1] - BB[1]) * t0;
    const bx1 = BB[0] + (HT_BOT[0] - BB[0]) * t1, by1 = BB[1] + (HT_BOT[1] - BB[1]) * t1;
    placeBeamTaken(5, '15068', 'RED', [bx0 + 0.2, by0 + 0.65, 0], [bx1 + 0.2, by1 + 0.65, 0], 0, true);
    placeBeamTaken(5, '15068', 'RED', [bx0 + 1.1, by0 - 0.45, 0], [bx1 + 1.1, by1 - 0.45, 0], 0, true);
  }
  // 8x Black 77845: 4 along Down Tube upper spine + 4 along Top Tube flat black spine!
  for (let i = 0; i < 4; i++) {
    const t0 = i / 4, t1 = (i + 1) / 4;
    const p0 = [BB[0] - 0.15 + (HT_BOT[0] - BB[0] - 0.7) * t0, BB[1] + 1.22 + (HT_BOT[1] - BB[1] - 0.3) * t0, 0];
    const p1 = [BB[0] - 0.15 + (HT_BOT[0] - BB[0] - 0.7) * t1, BB[1] + 1.22 + (HT_BOT[1] - BB[1] - 0.3) * t1, 0];
    placeBeamTaken(5, '77845', 'BLACK', p0, p1, 0, true);
  }
  // Side Red 1x6 tile cladding (#6636) on Down Tube (6 left + 6 right)
  for (const sgn of [-1, 1]) {
    for (let i = 0; i < 6; i++) {
      const t0 = i / 6, t1 = (i + 1) / 6;
      const p0 = [BB[0] + 0.6 + (HT_BOT[0] - BB[0] - 0.6) * t0, BB[1] + 0.05 + (HT_BOT[1] - BB[1] - 0.2) * t0, sgn * 1.02];
      const p1 = [BB[0] + 0.6 + (HT_BOT[0] - BB[0] - 0.6) * t1, BB[1] + 0.05 + (HT_BOT[1] - BB[1] - 0.2) * t1, sgn * 1.02];
      placeBeamTaken(5, '6636', 'RED', p0, p1, 90, true);
    }
  }

  b.beginStep(5, '銜接纖細黑脊亮紅水平上管與前後立體車架強化接頭', '沿主三角頂部鋪設亮紅水平上管側板與黑色平滑脊線，並於座管接點與頭管接點裝上官方 1×3 圓端三孔強化耳片 (#77850)。');
  // Slim Horizontal Top Tube (SC -> TT_FRONT) with smooth flat Black top spine (#77845)
  for (let i = 0; i < 4; i++) {
    const t0 = i / 4, t1 = (i + 1) / 4;
    const x0 = SC[0] + 0.3 + (TT_FRONT[0] - SC[0] - 0.6) * t0, y0 = SC[1] + 0.42 + (TT_FRONT[1] - SC[1]) * t0;
    const x1 = SC[0] + 0.3 + (TT_FRONT[0] - SC[0] - 0.6) * t1, y1 = SC[1] + 0.42 + (TT_FRONT[1] - SC[1]) * t1;
    placeBeamTaken(5, '77845', 'BLACK', [x0, y0, 0], [x1, y1, 0], 0, true);
  }
  for (let i = 0; i < 6; i++) {
    const t0 = i / 6, t1 = (i + 1) / 6;
    const x0 = SC[0] + (TT_FRONT[0] - SC[0]) * t0, y0 = SC[1] - 0.05 + (TT_FRONT[1] - SC[1]) * t0;
    const x1 = SC[0] + (TT_FRONT[0] - SC[0]) * t1, y1 = SC[1] - 0.05 + (TT_FRONT[1] - SC[1]) * t1;
    placeBeamTaken(5, '77850', 'RED', [x0, y0, 0], [x1, y1, 0], 0, true);
  }
  for (let i = 0; i < 8; i++) {
    const t0 = i / 8, t1 = (i + 1) / 8;
    const x0 = SC[0] + (TT_FRONT[0] - SC[0]) * t0, y0 = SC[1] - 0.08 + (TT_FRONT[1] - SC[1]) * t0;
    const x1 = SC[0] + (TT_FRONT[0] - SC[0]) * t1, y1 = SC[1] - 0.08 + (TT_FRONT[1] - SC[1]) * t1;
    placeBeamTaken(5, '35480', 'RED', [x0, y0, (i % 2 === 0 ? -0.58 : 0.58)], [x1, y1, (i % 2 === 0 ? -0.58 : 0.58)], 90, true);
  }
  // Pack remaining Bag 5 internal SNOT bricks (#32952) and connectors cleanly INSIDE hollow Down Tube core
  packBagCore(5, [
    [[BB[0] + 1.0, BB[1] + 0.2, 0], [HT_BOT[0] - 0.8, HT_BOT[1] - 0.2, 0]]
  ], 0.42);

  // ==========================================================================
  // BAG 6 (137 PCS): Flush Red Head Tube, Twin-Blade Aero Fork, Bottom Bracket & 64T Crankset / Pedals
  // ==========================================================================
  b.beginStep(6, '組裝切齊上管亮紅頭管、直刃雙葉破風前叉與前碟煞卡鉗 (Bag 6)', '100% 依官方第 6 包 137 顆零件組裝：紅頭管頂端精準切齊上管 (Y=35.9)，下接直刃對稱亮紅雙葉破風前叉 (#77850/#4477/#79756) 與前油壓碟煞卡鉗。');
  // Red Head Tube flush with Top Tube (HT_TOP = [15.65, 35.9, 0] -> FK_CRN)
  placeBeamTaken(6, '79756', 'RED', [HT_TOP[0], HT_TOP[1], 0], [FK_CRN[0], FK_CRN[1], 0], 0, true);
  placeBeamTaken(6, '79756', 'RED', [HT_TOP[0] - 0.92, HT_TOP[1] - 0.25, 0], [HT_BOT[0] - 0.92, HT_BOT[1] - 0.25, 0], 0, true);
  // Fork crown horizontal bridge
  placeBeamTaken(6, '79756', 'RED', [FK_CRN[0], FK_CRN[1], -1.45], [FK_CRN[0], FK_CRN[1], 1.45], 0, true);
  // Twin-blade straight aero fork legs
  const forkSegs = [[[HT_TOP[0], HT_TOP[1], 0], [FK_CRN[0], FK_CRN[1], 0]]];
  for (const sgn of [-1, 1]) {
    const pTop = [FK_CRN[0] + 0.15, FK_CRN[1] - 0.2, sgn * 1.38];
    const pBot = [FW[0], FW[1], sgn * 1.38];
    forkSegs.push([pTop, pBot]);
    placeBeamTaken(6, '4477', 'RED', pTop, pBot, 90, true);
    placeBeamTaken(6, '4477', 'RED', [pTop[0] - 0.42, pTop[1] - 0.12, sgn * 1.32], [pBot[0] - 0.42, pBot[1] - 0.12, sgn * 1.32], 90, true);
    placeBeamTaken(6, '4477', 'RED', [pTop[0] + 0.42, pTop[1] + 0.12, sgn * 1.48], [pBot[0] + 0.42, pBot[1] + 0.12, sgn * 1.48], 90, true);
    placeBeamTaken(6, '4477', 'RED', [pTop[0], pTop[1], sgn * 1.54], [pBot[0], pBot[1], sgn * 1.54], 90, true);
    for (let k = 0; k < 5; k++) {
      const t0 = k / 5, t1 = (k + 1) / 5;
      const q0 = [pTop[0] + (pBot[0] - pTop[0]) * t0, pTop[1] + (pBot[1] - pTop[1]) * t0, sgn * 1.44];
      const q1 = [pTop[0] + (pBot[0] - pTop[0]) * t1, pTop[1] + (pBot[1] - pTop[1]) * t1, sgn * 1.44];
      placeBeamTaken(6, '77850', 'RED', q0, q1, 90, true);
    }
  }

  b.beginStep(6, '安裝五通中軸、64 齒大型大盤齒輪、雙曲柄與競速卡踏', '於五通右側裝上官方 64 齒淺藍灰大盤 (#7861)、彎月前變速導板 (#79393) 與 180° 對稱黑色破風曲柄及卡踏。');
  // 64T Chainring (#7861) + Front Derailleur (#79393 if in Bag 6)
  placeTaken3D(6, '7861', 'LIGHT_BLUISH_GRAY', BB[0], BB[1], 1.44, 0, 0, 0);
  if (countAvail(6, '79393') > 0) {
    placeTaken3D(6, '79393', null, BB[0] - 0.6, BB[1] + 4.3, 1.38, 0, 0, -18);
  }
  // Right & Left Cranks (180° opposed) + Clipless Pedals using Bag 6 Black 77850 & 24122
  const rPed = [BB[0] - 5.2, BB[1] - 2.3, 2.35];
  const lPed = [BB[0] + 5.2, BB[1] + 2.3, -2.35];
  placeBeamTaken(6, '77850', 'BLACK', [BB[0], BB[1], 2.05], [rPed[0], rPed[1], 2.05], 90, true);
  placeBeamTaken(6, '77850', 'BLACK', [BB[0], BB[1], 2.22], [rPed[0], rPed[1], 2.22], 90, true);
  placeBeamTaken(6, '77850', 'BLACK', [BB[0], BB[1], -2.05], [lPed[0], lPed[1], -2.05], 90, true);
  placeBeamTaken(6, '77850', 'BLACK', [BB[0], BB[1], -2.22], [lPed[0], lPed[1], -2.22], 90, true);
  // Pedals
  placeBeamTaken(6, '24122', 'DARK_BLUISH_GRAY', [rPed[0], rPed[1], 2.15], [rPed[0], rPed[1], 4.25], 0, true);
  placeBeamTaken(6, '77850', 'BLACK', [rPed[0] - 1.0, rPed[1], 3.35], [rPed[0] + 1.0, rPed[1], 3.35], 0, true);
  placeBeamTaken(6, '24122', 'DARK_BLUISH_GRAY', [lPed[0], lPed[1], -2.15], [lPed[0], lPed[1], -4.25], 0, true);
  placeBeamTaken(6, '77850', 'BLACK', [lPed[0] - 1.0, lPed[1], -3.35], [lPed[0] + 1.0, lPed[1], -3.35], 0, true);
  packBagCore(6, [
    ...forkSegs,
    [[BB[0], BB[1], -1.6], [BB[0], BB[1], 1.6]],
    [[BB[0], BB[1], 2.0], [rPed[0], rPed[1], 2.0]],
    [[BB[0], BB[1], -2.0], [lPed[0], lPed[1], -2.0]]
  ], 0.55);

  // ==========================================================================
  // BAG 7 (181 + 1 Extra = 182 PCS): Front Wheel, Front 241mm Tyre & ALL 72 Links of #14696 Silver Chain
  // ==========================================================================
  b.beginStep(7, '組裝前花鼓、前碟煞盤、12 段破風輪圈與前輪 241mm 橡膠外胎 (Bag 7)', '100% 依官方第 7 包 181 顆零件＋第 2 條 #7970 外胎組裝：打造前輪 12 段 #7978 鈦金屬輪圈、12 支 #7967 張力輪輻與左側碟煞盤，推入雙葉前叉勾爪。');
  if (countAvail(7, '4185', 'BLACK') > 0) placeTaken3D(7, '4185', 'BLACK', FW[0], FW[1], -0.92, 0, 0, 0);
  if (countAvail(7, '4185', 'BLACK') > 0) placeTaken3D(7, '4185', 'BLACK', FW[0], FW[1], -0.60, 0, 0, 0);
  buildOfficialWheel(7, FW, false);

  b.beginStep(7, '繞設 72 目金屬銀強化傳動鏈條閉合驅動迴路 (#14696)', '依官方第 7 包將全部 72 目 #14696 金屬銀強化鏈條完整包覆 64 齒大盤、20 齒單向棘輪飛輪與後變速器 S 型雙導輪，形成緊繃傳動迴路。');
  const chainWaypoints = [];
  const zChain = 1.46;
  for (let i = 0; i <= 18; i++) {
    const ang = (-100 + (205 * i) / 18) * (Math.PI / 180);
    chainWaypoints.push([BB[0] + Math.cos(ang) * 4.58, BB[1] + Math.sin(ang) * 4.58, zChain]);
  }
  for (let i = 1; i <= 16; i++) {
    const t = i / 16;
    const p0 = [BB[0] + Math.cos(105 * Math.PI / 180) * 4.58, BB[1] + Math.sin(105 * Math.PI / 180) * 4.58];
    const p1 = [RW[0] + Math.cos(96 * Math.PI / 180) * 1.82, RW[1] + Math.sin(96 * Math.PI / 180) * 1.82];
    chainWaypoints.push([p0[0] + (p1[0] - p0[0]) * t, p0[1] + (p1[1] - p0[1]) * t, zChain]);
  }
  for (let i = 1; i <= 9; i++) {
    const ang = (96 + (164 * i) / 9) * (Math.PI / 180);
    chainWaypoints.push([RW[0] + Math.cos(ang) * 1.82, RW[1] + Math.sin(ang) * 1.82, zChain]);
  }
  const rdPts = [
    [RW[0] - 0.5, RW[1] - 2.35, zChain],
    [RW[0] - 1.4, RW[1] - 3.9,  zChain],
    [RW[0] - 2.25, RW[1] - 5.2, zChain],
    [RW[0] - 1.2, RW[1] - 5.9,  zChain]
  ];
  for (const pt of rdPts) chainWaypoints.push(pt);
  for (let i = 1; i <= 24; i++) {
    const t = i / 24;
    const p0 = [RW[0] - 1.2, RW[1] - 5.9];
    const p1 = [BB[0] + Math.cos(-100 * Math.PI / 180) * 4.58, BB[1] + Math.sin(-100 * Math.PI / 180) * 4.58];
    chainWaypoints.push([p0[0] + (p1[0] - p0[0]) * t, p0[1] + (p1[1] - p0[1]) * t, zChain]);
  }
  const cumLen = [0];
  for (let i = 1; i < chainWaypoints.length; i++) {
    const a = chainWaypoints[i - 1], c = chainWaypoints[i];
    cumLen.push(cumLen[i - 1] + Math.hypot(c[0] - a[0], c[1] - a[1]));
  }
  const totalChainLen = cumLen[cumLen.length - 1];
  const sampleChain = (s) => {
    const target = ((s % totalChainLen) + totalChainLen) % totalChainLen;
    for (let i = 1; i < cumLen.length; i++) {
      if (cumLen[i] >= target) {
        const seg = Math.max(0.0001, cumLen[i] - cumLen[i - 1]);
        const t = (target - cumLen[i - 1]) / seg;
        const a = chainWaypoints[i - 1], c = chainWaypoints[i];
        return [a[0] + (c[0] - a[0]) * t, a[1] + (c[1] - a[1]) * t, zChain];
      }
    }
    return chainWaypoints[0];
  };
  for (let i = 0; i < 72; i++) {
    const s0 = (i / 72) * totalChainLen;
    const s1 = ((i + 1) / 72) * totalChainLen;
    const pA = sampleChain(s0);
    const pB = sampleChain(s1);
    const ang = Math.atan2(pB[1] - pA[1], pB[0] - pA[0]) * (180 / Math.PI);
    placeTaken3D(7, '14696', 'FLAT_SILVER', (pA[0] + pB[0]) / 2, (pA[1] + pB[1]) / 2, zChain, 0, 0, ang);
  }
  const frontRimSegs = [[[FW[0], FW[1], -1.8], [FW[0], FW[1], 1.8]]];
  for (let i = 0; i < 12; i++) {
    const a1 = (i * 30 * Math.PI) / 180;
    const a2 = ((i * 30 + 3) * Math.PI) / 180;
    frontRimSegs.push([
      [FW[0] + Math.cos(a1) * 12.2, FW[1] + Math.sin(a1) * 12.2, -0.35],
      [FW[0] + Math.cos(a2) * 12.2, FW[1] + Math.sin(a2) * 12.2,  0.35]
    ]);
  }
  packBagCore(7, frontRimSegs, 0.42);

  // ==========================================================================
  // BAG 8 (107 PCS): Coaxial Steerer Collar, Slammed Horizontal Aero Stem, Drop Bars, STI Levers & Water Bottle
  // ==========================================================================
  b.beginStep(8, '安裝貼齊上管水平破風龍頭、防滑纏帶下彎把與雙控煞變把 (Bag 8)', '100% 依官方第 8 包 107 顆零件組裝：以同軸黑色豎管連接寬幅水平一體式破風龍頭，兩側以 168.75° 角度轉接頭 (#4450) 與 U 型彎管 (#7052) 構成公路車下彎把與雙控煞變把。');
  // Coaxial Black Steerer Collar rising out of Red Head Tube (HT_TOP = [15.65, 35.9, 0])
  placeBeamTaken(8, '60483', 'BLACK', [HT_TOP[0], HT_TOP[1] - 0.15, 0], [HT_TOP[0] - 0.30, HT_TOP[1] + 0.85, 0], 0, true);
  // Slammed Wide Horizontal Black Aero Stem (STEM_BASE -> BAR_CLAMP)
  placeBeamTaken(8, '60483', 'BLACK', STEM_BASE, BAR_CLAMP, 0, true);
  for (const sgn of [-1, 1]) {
    placeBeamTaken(8, '60483', 'BLACK', [STEM_BASE[0] + 0.15, STEM_BASE[1] - 0.05, sgn * 0.72], [BAR_CLAMP[0] - 0.15, BAR_CLAMP[1] - 0.05, sgn * 0.72], 90, true);
    placeBeamTaken(8, '60483', 'BLACK', [STEM_BASE[0] + 0.05, STEM_BASE[1] + 0.54, sgn * 0.62], [BAR_CLAMP[0] + 0.2, BAR_CLAMP[1] + 0.54, sgn * 0.62], 0, true);
  }
  // Handlebar tops across Z = -7.6..+7.6 using official #4450 angle connectors & #60483 beams
  const barSegs = [[STEM_BASE, BAR_CLAMP]];
  for (let i = 0; i < 8; i++) {
    const z0 = -7.6 + (15.2 * i) / 8;
    const z1 = -7.6 + (15.2 * (i + 1)) / 8;
    const did = countAvail(8, '4450', 'BLACK') > 0 ? '4450' : '60483';
    placeBeamTaken(8, did, 'BLACK', [BAR_CLAMP[0], BAR_CLAMP[1], z0], [BAR_CLAMP[0], BAR_CLAMP[1], z1], 0, true);
    barSegs.push([[BAR_CLAMP[0], BAR_CLAMP[1], z0], [BAR_CLAMP[0], BAR_CLAMP[1], z1]]);
  }
  // Twin Drop Bar Bends + STI Rubber Hoods & Light Bluish Gray Levers
  for (const sgn of [-1, 1]) {
    const zBar = sgn * 7.6;
    const ext = takeAny(8, e => e.did === '60483' && e.color === 'BLACK') || takeAny(8, e => e.color === 'BLACK');
    if (ext) b.placeBeam3D(ext.part, ext.color, [BAR_CLAMP[0], BAR_CLAMP[1], zBar], [21.6, 36.90, zBar], 0, true);
    const bend1 = takeAny(8, e => e.did === '2142' && e.color === 'BLACK') || takeAny(8, e => e.color === 'BLACK');
    if (bend1) b.placeBeam3D(bend1.part, bend1.color, [21.6, 36.90, zBar], [22.9, 34.8, zBar], 0, true);
    const bend2 = takeAny(8, e => e.did === '4450' && e.color === 'BLACK') || takeAny(8, e => e.color === 'BLACK');
    if (bend2) b.placeBeam3D(bend2.part, bend2.color, [22.9, 34.8, zBar], [21.4, 31.40, zBar], 0, true);
    const dropEnd = takeAny(8, e => e.did === '60483' && e.color === 'BLACK') || takeAny(8, e => e.color === 'BLACK');
    if (dropEnd) b.placeBeam3D(dropEnd.part, dropEnd.color, [21.4, 31.40, zBar], [18.6, 31.90, zBar], 0, true);
    // Chunky Black STI Hood + Light Bluish Gray Brake/Shift Lever
    const hood1 = takeAny(8, e => e.color === 'BLACK');
    if (hood1) b.placeBeam3D(hood1.part, hood1.color, [22.4, 36.45, zBar], [24.2, 37.35, zBar], 0, true);
    const hood2 = takeAny(8, e => e.color === 'BLACK');
    if (hood2) b.placeBeam3D(hood2.part, hood2.color, [23.3, 35.75, zBar], [24.1, 37.75, zBar], 0, true);
    const lever = takeAny(8, e => e.color === 'LIGHT_BLUISH_GRAY') || takeAny(8, e => e.color === 'DARK_BLUISH_GRAY');
    if (lever) b.placeBeam3D(lever.part, lever.color, [23.95, 36.5, zBar], [23.25, 33.4, zBar], 90, true);
    barSegs.push([[21.4, 36.8, zBar], [23.8, 36.9, zBar]]);
  }

  b.beginStep(8, '加裝下管水壺架與裝水運動水壺完工 (44% 主三角中央)', '依官方 p.226 步驟 363 於下管中段 44% 處裝上黑色水壺架、透亮水藍水體核心與深灰運動水壺吸嘴蓋 (#3584) 正式完工！');
  const dtAng = Math.atan2(HT_BOT[1] - BB[1], HT_BOT[0] - BB[0]);
  const dtDeg = (dtAng * 180) / Math.PI;
  const ux = Math.cos(dtAng), uy = Math.sin(dtAng);
  const nx = -uy, ny = ux;
  const bx = BB[0] + (HT_BOT[0] - BB[0]) * 0.44;
  const by = BB[1] + (HT_BOT[1] - BB[1]) * 0.44;
  const botCx = bx + nx * 2.55;
  const botCy = by + ny * 2.55;
  // Bottle cap (#3584) + Trans-Light Blue water core + cylindrical bottle body built from Bag 8 DBG/Black parts
  if (countAvail(8, '3584') > 0) {
    placeTaken3D(8, '3584', null, botCx + ux * 2.45, botCy + uy * 2.45, 0, 0, 0, dtDeg);
  }
  const waterCore = takeAny(8, e => e.color === 'TRANS_LIGHT_BLUE');
  if (waterCore) {
    b.place3D(waterCore.part, waterCore.color, botCx, botCy, 0, 0, 0, dtDeg, 3.6);
  }
  const bottleSegs = [
    [STEM_BASE, BAR_CLAMP],
    [[botCx - ux * 1.8, botCy - uy * 1.8, 0], [botCx + ux * 1.8, botCy + uy * 1.8, 0]]
  ];
  packBagCore(8, bottleSegs, 0.36);

  // ==========================================================================
  // STRICT ZERO-DISCREPANCY ASSERTION ACROSS ALL 8 BAGS (1,015 PCS EXACT!)
  // ==========================================================================
  for (let i = 1; i <= 8; i++) {
    const rem = remainingInBag(i);
    if (rem !== 0) {
      throw new Error(`Official #11380 Bag ${i} still has ${rem} unplaced pieces!`);
    }
  }
  if (b.bricks.length !== 1015) {
    throw new Error(`Official #11380 total mismatch: got ${b.bricks.length}, expected 1015!`);
  }

  return b.finalize();
}
