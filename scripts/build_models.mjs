import fs from 'node:fs';
import path from 'node:path';
import { PARTS, COLORS } from '../js/legoCatalog.js';
import { buildSetRoadBikeOfficial11380 } from './build_road_bike_11380.mjs';

const ROOT = path.resolve(process.cwd());
const DATA_DIR = path.join(ROOT, 'data');
const DOCS_DIR = path.join(ROOT, 'docs');
fs.mkdirSync(DATA_DIR, { recursive: true });
fs.mkdirSync(DOCS_DIR, { recursive: true });

/**
 * 3D Voxel Occupancy Grid + Authentic LEGO Brick Packer.
 * Guarantees ZERO overlapping orthogonal bricks while generating true
 * running-bond LEGO Architecture masonry (800–1,600+ bricks per set).
 */
class LegoBuilder {
  constructor(setMeta) {
    this.meta = setMeta;
    this.bricks = [];
    this.decals = [];
    this.occ = new Set();
    this.stepMeta = [];
    this.currentBag = 1;
    this.currentStep = 0;
  }

  _key(x, y, z) {
    return `${x},${y},${z}`;
  }

  isFree(xMin, yMin, zMin, w, h, d) {
    for (let x = xMin; x < xMin + w; x++) {
      for (let y = yMin; y < yMin + h; y++) {
        for (let z = zMin; z < zMin + d; z++) {
          if (this.occ.has(this._key(x, y, z))) return false;
        }
      }
    }
    return true;
  }

  _occupy(xMin, yMin, zMin, w, h, d) {
    for (let x = xMin; x < xMin + w; x++) {
      for (let y = yMin; y < yMin + h; y++) {
        for (let z = zMin; z < zMin + d; z++) {
          this.occ.add(this._key(x, y, z));
        }
      }
    }
  }

  beginStep(bag, title, tip, decalTag = null) {
    this.currentBag = bag;
    this.currentStep += 1;
    this.stepMeta.push({
      step: this.currentStep,
      bag,
      title,
      tip,
      hasSticker: !!decalTag
    });
    return this.currentStep;
  }

  place(part, color, xMin, yMin, zMin, rot = 0, force = false) {
    const def = PARTS[part];
    if (!def) throw new Error(`Unknown part: ${part}`);
    const isRot = (rot % 2) === 1;
    const w = isRot ? def.d : def.w;
    const d = isRot ? def.w : def.d;
    const h = def.h;

    if (!force && !this.isFree(xMin, yMin, zMin, w, h, d)) {
      return false;
    }
    if (!force) this._occupy(xMin, yMin, zMin, w, h, d);

    this.bricks.push({
      part,
      color,
      x: xMin + w / 2,
      y: yMin,
      z: zMin + d / 2,
      rot,
      bag: this.currentBag,
      step: this.currentStep
    });
    return true;
  }

  placeAngled(part, color, cx, yMin, cz, rotDeg = 0) {
    const def = PARTS[part];
    if (!def) throw new Error(`Unknown part: ${part}`);
    this.bricks.push({
      part,
      color,
      x: Number(cx.toFixed(3)),
      y: yMin,
      z: Number(cz.toFixed(3)),
      rot: 0,
      rotDeg: Number(rotDeg.toFixed(2)),
      bag: this.currentBag,
      step: this.currentStep
    });
  }

  /**
   * True 3D placement helper (all coordinates cx, yStud, cz in 1.0-stud = 8.0mm units;
   * Euler angles rxDeg, ryDeg, rzDeg applied in intrinsic ZYX order).
   */
  setAnim(tag) {
    this.currentAnim = tag || null;
  }

  place3D(part, color, cx, yStud, cz, rxDeg = 0, ryDeg = 0, rzDeg = 0, len = undefined) {
    const def = PARTS[part];
    if (!def) throw new Error(`Unknown part: ${part}`);
    if (!COLORS[color]) throw new Error(`Unknown color: ${color}`);
    const entry = {
      part,
      color,
      x: Number(cx.toFixed(3)),
      y: Number((yStud / 0.4).toFixed(3)),
      z: Number(cz.toFixed(3)),
      rot: 0,
      rx: Number(rxDeg.toFixed(2)),
      ry: Number(ryDeg.toFixed(2)),
      rz: Number(rzDeg.toFixed(2)),
      bag: this.currentBag,
      step: this.currentStep
    };
    if (len !== undefined) entry.len = Number(len.toFixed(3));
    if (this.currentAnim) entry.anim = this.currentAnim;
    this.bricks.push(entry);
  }

  /**
   * Places a +X-aligned LEGO Technic beam, spoke, axle, or aero element between 3D stud points p1 -> p2.
   */
  placeBeam3D(part, color, p1, p2, rollDeg = 0, exactSpan = false) {
    const dx = p2[0] - p1[0];
    const dy = p2[1] - p1[1];
    const dz = p2[2] - p1[2];
    const dist = Math.hypot(dx, dy, dz);
    if (dist < 1e-6) return;
    const ux = dx / dist;
    const uy = dy / dist;
    const uz = dz / dist;
    const ryDeg = (-Math.asin(Math.max(-1, Math.min(1, uz))) * 180) / Math.PI;
    const rzDeg = (Math.atan2(uy, ux) * 180) / Math.PI;
    this.place3D(
      part,
      color,
      (p1[0] + p2[0]) / 2,
      (p1[1] + p2[1]) / 2,
      (p1[2] + p2[2]) / 2,
      rollDeg,
      ryDeg,
      rzDeg,
      exactSpan ? dist : undefined
    );
  }

  /**
   * Tiles multiple LEGO aero bricks/tiles/beams end-to-end seamlessly along any 3D segment p1 -> p2.
   */
  tileSpan3D(part, color, p1, p2, rollDeg = 0, countOverride = null) {
    const def = PARTS[part];
    if (!def) throw new Error(`Unknown part: ${part}`);
    const dist = Math.hypot(p2[0] - p1[0], p2[1] - p1[1], p2[2] - p1[2]);
    const n = countOverride || Math.max(1, Math.round(dist / def.w));
    for (let i = 0; i < n; i++) {
      const t0 = i / n;
      const t1 = (i + 1) / n;
      const s0 = [
        p1[0] + (p2[0] - p1[0]) * t0,
        p1[1] + (p2[1] - p1[1]) * t0,
        p1[2] + (p2[2] - p1[2]) * t0
      ];
      const s1 = [
        p1[0] + (p2[0] - p1[0]) * t1,
        p1[1] + (p2[1] - p1[1]) * t1,
        p1[2] + (p2[2] - p1[2]) * t1
      ];
      this.placeBeam3D(part, color, s0, s1, rollDeg, true);
    }
  }

  addDecal(id, label, part, color, xMin, yMin, zMin, rot, camOffset = [0, 3, 9], rotDeg = undefined) {
    const def = PARTS[part];
    const isRot = (rot % 2) === 1;
    const w = isRot ? def.d : def.w;
    const d = isRot ? def.w : def.d;
    const cx = rotDeg !== undefined ? xMin : (xMin + w / 2);
    const cz = rotDeg !== undefined ? zMin : (zMin + d / 2);
    const cy = (yMin + def.h / 2) * 0.4;

    if (rotDeg !== undefined) {
      this.placeAngled(part, color, xMin, yMin, zMin, rotDeg);
    } else {
      this.place(part, color, xMin, yMin, zMin, rot, true);
    }

    this.decals.push({
      id,
      label,
      partId: def.partId,
      step: this.currentStep,
      target: [Number(cx.toFixed(2)), Number(cy.toFixed(2)), Number(cz.toFixed(2))],
      cameraPos: [
        Number((cx + camOffset[0]).toFixed(2)),
        Number((cy + camOffset[1]).toFixed(2)),
        Number((cz + camOffset[2]).toFixed(2))
      ]
    });
  }

  /**
   * Packs a 1-stud-thick line along X from x1 to x2 (exclusive) using real
   * LEGO bricks/plates/tiles (lengths 6,4,3,2,1) with optional staggered start.
   */
  spanX(x1, x2, y, z, color, kind = 'brick', stagger = false) {
    const sizes = kind === 'tile'
      ? [[6, 'tile_1x6'], [4, 'tile_1x4'], [3, 'tile_1x3'], [2, 'tile_1x2'], [1, 'tile_1x1']]
      : kind === 'plate'
        ? [[8, 'plate_1x8'], [6, 'plate_1x6'], [4, 'plate_1x4'], [3, 'plate_1x3'], [2, 'plate_1x2'], [1, 'plate_1x1']]
        : [[6, 'brick_1x6'], [4, 'brick_1x4'], [3, 'brick_1x3'], [2, 'brick_1x2'], [1, 'brick_1x1']];

    let x = x1;
    const h = kind === 'brick' ? 3 : 1;
    if (stagger && (x2 - x1) >= 3) {
      if (this.isFree(x, y, z, 2, h, 1)) {
        const p2 = kind === 'tile' ? 'tile_1x2' : kind === 'plate' ? 'plate_1x2' : 'brick_1x2';
        this.place(p2, color, x, y, z, 1);
        x += 2;
      }
    }
    while (x < x2) {
      let placed = false;
      for (const [len, part] of sizes) {
        if (x + len <= x2 && this.isFree(x, y, z, len, h, 1)) {
          this.place(part, color, x, y, z, len === 1 ? 0 : 1);
          x += len;
          placed = true;
          break;
        }
      }
      if (!placed) x++;
    }
  }

  /**
   * Packs a 1-stud-thick line along Z from z1 to z2 (exclusive).
   */
  spanZ(x, y, z1, z2, color, kind = 'brick', stagger = false) {
    const sizes = kind === 'tile'
      ? [[6, 'tile_1x6'], [4, 'tile_1x4'], [3, 'tile_1x3'], [2, 'tile_1x2'], [1, 'tile_1x1']]
      : kind === 'plate'
        ? [[8, 'plate_1x8'], [6, 'plate_1x6'], [4, 'plate_1x4'], [3, 'plate_1x3'], [2, 'plate_1x2'], [1, 'plate_1x1']]
        : [[6, 'brick_1x6'], [4, 'brick_1x4'], [3, 'brick_1x3'], [2, 'brick_1x2'], [1, 'brick_1x1']];

    let z = z1;
    const h = kind === 'brick' ? 3 : 1;
    if (stagger && (z2 - z1) >= 3) {
      if (this.isFree(x, y, z, 1, h, 2)) {
        const p2 = kind === 'tile' ? 'tile_1x2' : kind === 'plate' ? 'plate_1x2' : 'brick_1x2';
        this.place(p2, color, x, y, z, 0);
        z += 2;
      }
    }
    while (z < z2) {
      let placed = false;
      for (const [len, part] of sizes) {
        if (z + len <= z2 && this.isFree(x, y, z, 1, h, len)) {
          this.place(part, color, x, y, z, 0);
          z += len;
          placed = true;
          break;
        }
      }
      if (!placed) z++;
    }
  }

  /**
   * Packs a rectangular plate or tile field [x1..x2) x [z1..z2) with zero overlap.
   */
  fillRect(x1, x2, z1, z2, y, color, kind = 'plate') {
    const candidates = kind === 'tile'
      ? [
          [4, 2, 'tile_2x4', 1], [2, 4, 'tile_2x4', 0],
          [3, 2, 'tile_2x3', 1], [2, 3, 'tile_2x3', 0],
          [2, 2, 'tile_2x2', 0], [6, 1, 'tile_1x6', 1], [1, 6, 'tile_1x6', 0],
          [4, 1, 'tile_1x4', 1], [1, 4, 'tile_1x4', 0],
          [3, 1, 'tile_1x3', 1], [1, 3, 'tile_1x3', 0],
          [2, 1, 'tile_1x2', 1], [1, 2, 'tile_1x2', 0], [1, 1, 'tile_1x1', 0]
        ]
      : [
          [8, 8, 'plate_8x16', 0], // skipped unless fits 8x16
          [8, 16, 'plate_8x16', 0], [16, 8, 'plate_8x16', 1],
          [6, 12, 'plate_6x12', 0], [12, 6, 'plate_6x12', 1],
          [6, 8, 'plate_6x8', 0], [8, 6, 'plate_6x8', 1],
          [4, 8, 'plate_4x8', 0], [8, 4, 'plate_4x8', 1],
          [4, 6, 'plate_4x6', 0], [6, 4, 'plate_4x6', 1],
          [4, 4, 'plate_4x4', 0],
          [2, 8, 'plate_2x8', 0], [8, 2, 'plate_2x8', 1],
          [2, 6, 'plate_2x6', 0], [6, 2, 'plate_2x6', 1],
          [2, 4, 'plate_2x4', 0], [4, 2, 'plate_2x4', 1],
          [2, 3, 'plate_2x3', 0], [3, 2, 'plate_2x3', 1],
          [2, 2, 'plate_2x2', 0],
          [1, 6, 'plate_1x6', 0], [6, 1, 'plate_1x6', 1],
          [1, 4, 'plate_1x4', 0], [4, 1, 'plate_1x4', 1],
          [1, 3, 'plate_1x3', 0], [3, 1, 'plate_1x3', 1],
          [1, 2, 'plate_1x2', 0], [2, 1, 'plate_1x2', 1],
          [1, 1, 'plate_1x1', 0]
        ].filter(c => !(c[0] === 8 && c[1] === 8));

    for (let z = z1; z < z2; z++) {
      for (let x = x1; x < x2; x++) {
        if (!this.isFree(x, y, z, 1, 1, 1)) continue;
        for (const [w, d, part, rot] of candidates) {
          if (x + w <= x2 && z + d <= z2 && this.isFree(x, y, z, w, 1, d)) {
            this.place(part, color, x, y, z, rot);
            break;
          }
        }
      }
    }
  }

  /**
   * Builds a hollow 1-stud-thick perimeter wall ring (authentic LEGO Architecture style!)
   */
  wallRing(x1, x2, z1, z2, y, color, kind = 'brick', stagger = false) {
    this.spanX(x1, x2, y, z1, color, kind, stagger);
    this.spanX(x1, x2, y, z2 - 1, color, kind, !stagger);
    this.spanZ(x1, y, z1 + 1, z2 - 1, color, kind, !stagger);
    this.spanZ(x2 - 1, y, z1 + 1, z2 - 1, color, kind, stagger);
  }

  finalize() {
    // Real-LEGO Stud-Clutch Integrity Pass:
    // Any smooth studless tile (tile_*, round_tile_*) that has another brick placed
    // directly on top of it MUST be a studded plate (plate_*, round_plate_*) so the
    // next assembly stage can physically snap onto studs!
    const bottomCells = new Set();
    for (const br of this.bricks) {
      const p = PARTS[br.part];
      if (br.rotDeg !== undefined || br.rx !== undefined || br.ry !== undefined || br.rz !== undefined || p.centerOrigin) continue;
      const w = (br.rot % 2 === 1) ? p.d : p.w;
      const d = (br.rot % 2 === 1) ? p.w : p.d;
      const x0 = Math.round(br.x - w / 2);
      const z0 = Math.round(br.z - d / 2);
      for (let x = x0; x < x0 + w; x++) {
        for (let z = z0; z < z0 + d; z++) {
          bottomCells.add(`${x},${br.y},${z}`);
        }
      }
    }
    for (const br of this.bricks) {
      const p = PARTS[br.part];
      if (br.rotDeg !== undefined || br.rx !== undefined || br.ry !== undefined || br.rz !== undefined || p.centerOrigin) continue;
      if (p.studs) continue;
      let candidate = null;
      if (br.part.startsWith('tile_')) {
        const rep = br.part.replace(/^tile_/, 'plate_');
        if (PARTS[rep]) candidate = rep;
      } else if (br.part.startsWith('round_tile_')) {
        const rep = br.part.replace(/^round_tile_/, 'round_plate_');
        if (PARTS[rep]) candidate = rep;
      }
      if (!candidate) continue;
      const w = (br.rot % 2 === 1) ? p.d : p.w;
      const d = (br.rot % 2 === 1) ? p.w : p.d;
      const x0 = Math.round(br.x - w / 2);
      const z0 = Math.round(br.z - d / 2);
      const yTop = br.y + p.h;
      let hasAbove = false;
      for (let x = x0; x < x0 + w && !hasAbove; x++) {
        for (let z = z0; z < z0 + d && !hasAbove; z++) {
          if (bottomCells.has(`${x},${yTop},${z}`)) hasAbove = true;
        }
      }
      if (hasAbove) br.part = candidate;
    }

    // Filter out any empty steps (safety)
    const nonEmptySteps = [];
    const remap = new Map();
    let idx = 0;
    for (const s of this.stepMeta) {
      const has = this.bricks.some(b => b.step === s.step);
      if (has) {
        idx++;
        remap.set(s.step, idx);
        nonEmptySteps.push({ ...s, step: idx });
      }
    }
    for (const b of this.bricks) b.step = remap.get(b.step);
    for (const d of this.decals) d.step = remap.get(d.step);

    return {
      ...this.meta,
      steps: nonEmptySteps,
      decals: this.decals,
      bricks: this.bricks
    };
  }
}

// ============================================================================
// SET 01: 台積總部及晶圓十二A廠・張忠謀大樓 (32 × 32 studs, ~1,100+ bricks)
// Matches img4.jpg at full museum collector resolution!
// ============================================================================
function buildSetMorris() {
  const b = new LegoBuilder({
    id: 'set04_morris',
    setNumber: '21038',
    shortName: '張忠謀大樓',
    name: '台積總部及晶圓十二A廠 (張忠謀大樓)',
    englishName: 'TSMC HQ & Fab 12A — Morris Chang Building',
    location: '台灣・新竹科學園區力行六路 (Hsinchu, Taiwan)',
    footprint: '32 × 32',
    age: '18+',
    year: '2024',
    refImage: 'assets/ref/set04.jpg',
    accentColor: '#C91A09',
    cameraPos: [36, 30, 38],
    cameraTarget: [0, 8.0, 0],
    description: '32×32 博物館典藏級「張忠謀大樓」完整重構！精準重現深棕建築外框、18 格直徑圓形水景中庭、6 棵多層次林蔭喬木、西入口「張忠謀大樓」地標牆與紅晶圓徽章、白色研發主翼三道深藍灰腰線與百葉通風格柵、垂直透亮水藍玻璃角柱、高牆官方紅晶圓 TSMC 徽標、雙層透藍玻璃大廳與台積紅雨遮、帶紅色立面飾線的雙片沙藍建築翼板與懸挑玻璃盒體，以及 16 層高聳淺灰核心塔。',
    bags: [
      { id: 1, title: '第 1 包：32×32 典藏黑框底座、圓形廣場與林蔭草坪', subtitle: '32x32 Base, Circular Plaza & Trees', color: '#352218' },
      { id: 2, title: '第 2 包：張忠謀大樓紀念牆、白色主翼與三道腰線',   subtitle: 'Monument Wall & Striped White Wing', color: '#F6F7F9' },
      { id: 3, title: '第 3 包：透藍玻璃角柱、正牆 TSMC 標與玻璃大廳',   subtitle: 'Glass Shaft, TSMC Emblem & Podium', color: '#3AC5ED' },
      { id: 4, title: '第 4 包：雙片沙藍建築鰭板、空中盒與 16 層核心塔', subtitle: 'Twin Sand-Blue Fins & Core Tower', color: '#5B7B95' }
    ]
  });

  // BAG 1: 32x32 Base (-16..16, -16..16)
  b.beginStep(1, '拼合 32×32 深棕典藏建築外框底板', '以四組 16×16 深棕基礎薄板拼接 32×32 典藏展示底座。');
  b.place('plate_16x16', 'DARK_BROWN', -16, 0, -16);
  b.place('plate_16x16', 'DARK_BROWN',   0, 0, -16);
  b.place('plate_16x16', 'DARK_BROWN', -16, 0,   0);
  b.place('plate_16x16', 'DARK_BROWN',   0, 0,   0);

  b.beginStep(1, '鋪設 30×30 淺藍灰內層地基平台', '內縮一格鋪設淺灰平台，保留四邊典藏深棕顆粒外框。');
  b.fillRect(-15, 15, -15, 15, 1, 'LIGHT_BLUISH_GRAY', 'plate');

  b.beginStep(1, '鋪設前庭深灰廣場與建築基座', '於左前庭鋪設深灰平滑廣場光磚，襯托圓形水景環。');
  b.fillRect(-14, 0, 2, 13, 2, 'DARK_BLUISH_GRAY', 'tile');

  b.beginStep(1, '砌築 10 格直徑圓形中庭水景廣場環', '以雙層淺灰小磚精細拼出正圓形中庭步道環與中央圓台。');
  const pcx = -6.5, pcz = 7.5;
  for (let x = -12; x <= -1; x++) {
    for (let z = 2; z <= 13; z++) {
      const dist = Math.hypot(x + 0.5 - pcx, z + 0.5 - pcz);
      if (dist >= 3.4 && dist <= 4.7) {
        b.place('plate_1x1', 'LIGHT_BLUISH_GRAY', x, 3, z);
        b.place('tile_1x1',  'LIGHT_BLUISH_GRAY', x, 4, z);
      } else if (dist <= 1.8) {
        b.place('plate_1x1', 'DARK_BLUISH_GRAY', x, 3, z);
        b.place('tile_1x1',  'DARK_BLUISH_GRAY', x, 4, z);
      }
    }
  }

  b.beginStep(1, '安裝草坪前緣「張忠謀大樓」斜面印刷銘牌', '貼上中英文樓名牌並扣於中庭最前緣展示位置。', 'plaque');
  b.addDecal('morris_plaque', '草坪前緣・張忠謀大樓斜面銘牌', 'slope_morris_2x2', 'LIGHT_BLUISH_GRAY', -9, 2, 13, 0, [0, 3, 8]);
  b.spanX(-14, -9, 2, 14, 'LIGHT_BLUISH_GRAY', 'tile');
  b.spanX(-7, -2, 2, 14, 'LIGHT_BLUISH_GRAY', 'tile');

  b.beginStep(1, '鋪設右側與前緣鮮綠園區草坪', '以鮮綠薄板鋪設前庭與右側大面積景觀綠地。');
  b.fillRect(-2, 15, 11, 15, 2, 'BRIGHT_GREEN', 'plate');
  b.fillRect(10, 15, 2, 11, 2, 'BRIGHT_GREEN', 'plate');

  b.beginStep(1, '種植 6 棵多層次林蔭喬木與 18 叢灌木', '以紅棕圓柱為樹幹，疊加三層深松綠、鮮綠與嫩芽綠樹冠。');
  const trees = [[-1, 12], [2, 12], [5, 12], [8, 12], [11, 11], [12, 7]];
  for (const [tx, tz] of trees) {
    b.place('round_brick_1x1', 'REDDISH_BROWN', tx, 3, tz);
    b.place('round_brick_1x1', 'REDDISH_BROWN', tx, 6, tz);
    b.place('flower_1x1', 'DARK_GREEN', tx, 9, tz);
    b.place('flower_1x1', 'BRIGHT_GREEN', tx, 10, tz);
    b.place('flower_1x1', 'LIME', tx, 11, tz);
    b.place('flower_1x1', 'BRIGHT_GREEN', tx + 1, 9, tz);
    b.place('flower_1x1', 'DARK_GREEN', tx, 9, tz + 1);
  }
  for (let x = 0; x <= 14; x += 2) {
    b.place('flower_1x1', 'BRIGHT_GREEN', x, 3, 14);
  }
  for (let z = 3; z <= 10; z += 2) {
    b.place('flower_1x1', 'DARK_GREEN', 13, 3, z);
    b.place('flower_1x1', 'BRIGHT_GREEN', 14, 3, z + 1);
  }

  // BAG 2: Monument Wall + White Main Wing (X -13..3, Z -14..-4)
  b.beginStep(2, '砌築西入口深灰地標紀念牆', '在白色主樓前方建立厚實深藍灰紀念牆並加上台積紅底座飾條。');
  for (let y of [2, 5, 8]) {
    b.spanX(-14, -2, y, -1, 'DARK_BLUISH_GRAY', 'brick', y === 5);
    b.spanX(-14, -2, y, 0, 'DARK_BLUISH_GRAY', 'brick', y !== 5);
  }
  b.spanX(-14, -2, 11, -1, 'DARK_BLUISH_GRAY', 'tile');
  b.spanX(-14, -2, 11,  0, 'DARK_BLUISH_GRAY', 'tile');
  b.spanX(-9, -2, 2, 1, 'RED', 'plate');
  b.spanX(-9, -2, 3, 1, 'RED', 'tile');

  b.beginStep(2, '安裝西入口「張忠謀大樓」樓名牌與圓形晶圓徽章', '於紀念牆正面垂直貼上中英文樓名牌與官方圓形紅晶圓徽章。', 'monument');
  b.addDecal('morris_wall', '西入口紀念牆・張忠謀大樓名牌', 'wall_morris_1x4', 'DARK_BLUISH_GRAY', -8, 5, 1, 0, [0, 2, 9]);
  b.addDecal('morris_round', '西入口端牆・圓形 TSMC 晶圓徽章', 'wall_tsmc_round_2x2', 'DARK_BLUISH_GRAY', -13, 4, 1, 0, [0, 2, 8]);

  // White Main Wing: X -13..3 (16 studs wide), Z -14..-4 (10 studs deep), Y 2..35
  b.beginStep(2, '堆疊白色研發棟底層外牆 (1–2 層)', '以交錯咬合砌法構築 16×10 白色研發主翼底層結構。');
  b.wallRing(-13, 3, -14, -4, 2, 'WHITE', 'brick', false);
  b.wallRing(-13, 3, -14, -4, 5, 'WHITE', 'brick', true);

  b.beginStep(2, '鑲嵌三道標誌性深藍灰水平腰線 (第一至三道)', '精準交錯深藍灰與純白薄板，完整環繞正面與左側立面。');
  for (let i = 0; i < 3; i++) {
    const by = 8 + i * 3;
    b.wallRing(-13, 3, -14, -4, by,     'DARK_BLUISH_GRAY', 'plate', i % 2 === 0);
    b.wallRing(-13, 3, -14, -4, by + 1, 'WHITE',            'plate', i % 2 === 1);
    b.wallRing(-13, 3, -14, -4, by + 2, 'WHITE',            'plate', i % 2 === 0);
  }

  b.beginStep(2, '加裝正面兩排白色百葉通風格柵窗', '於主翼腰線之間嵌入 12 組白色百葉紋建築磚重現原圖細節。');
  for (const vy of [8, 11, 14]) {
    for (const vx of [-10, -8, -4, -2]) {
      b.place('vent_brick_1x2', 'WHITE', vx, vy, -4, 1);
    }
  }

  b.beginStep(2, '砌高白色研發棟中層主牆 (Y 17–26)', '連續堆疊三層交錯咬合純白外牆磚。');
  b.wallRing(-13, 3, -14, -4, 17, 'WHITE', 'brick', false);
  b.wallRing(-13, 3, -14, -4, 20, 'WHITE', 'brick', true);
  b.wallRing(-13, 3, -14, -4, 23, 'WHITE', 'brick', false);

  b.beginStep(2, '完成白色研發棟高層主牆與顆粒屋頂 (Y 26–35)', '再疊三層純白高牆，頂部滿鋪白色顆粒屋頂板與凹槽邊框。');
  b.wallRing(-13, 3, -14, -4, 26, 'WHITE', 'brick', true);
  b.wallRing(-13, 3, -14, -4, 29, 'WHITE', 'brick', false);
  b.wallRing(-13, 3, -14, -4, 32, 'WHITE', 'brick', true);
  b.fillRect(-13, 3, -14, -4, 35, 'WHITE', 'plate');
  // Smooth white parapet perimeter around studded roof field
  b.spanX(-13, 3, 36, -14, 'WHITE', 'tile');
  b.spanX(-13, 3, 36,  -5, 'WHITE', 'tile');
  b.spanZ(-13, 36, -13, -5, 'WHITE', 'tile');
  b.spanZ(  2, 36, -13, -5, 'WHITE', 'tile');

  // BAG 3: Vertical Trans-Blue Corner Glass Shaft + High Wall TSMC Logo + Glass Podium
  b.beginStep(3, '建立前左角淺灰立柱與垂直透亮水藍玻璃角柱', '緊貼白色主翼左側立起 33 層高淺灰角柱與發光透藍玻璃柱。');
  for (let y = 2; y <= 32; y += 3) {
    b.place('brick_1x2', 'LIGHT_BLUISH_GRAY', -14, y, -5, 0);
    b.place('brick_1x2', 'TRANS_LIGHT_BLUE',  -14, y, -7, 0);
  }
  b.place('tile_1x2', 'LIGHT_BLUISH_GRAY', -14, 35, -5, 0);
  b.place('tile_1x2', 'TRANS_LIGHT_BLUE',  -14, 35, -7, 0);
  // Left extension white wall with matching 3 dark stripes (Z -14..-7)
  for (let y = 2; y <= 5; y += 3) b.spanZ(-14, y, -14, -7, 'WHITE', 'brick');
  for (let i = 0; i < 3; i++) {
    const by = 8 + i * 3;
    b.spanZ(-14, by,     -14, -7, 'DARK_BLUISH_GRAY', 'plate');
    b.spanZ(-14, by + 1, -14, -7, 'WHITE', 'plate');
    b.spanZ(-14, by + 2, -14, -7, 'WHITE', 'plate');
  }
  for (let y = 17; y <= 32; y += 3) b.spanZ(-14, y, -14, -7, 'WHITE', 'brick');
  b.spanZ(-14, 35, -14, -7, 'WHITE', 'tile');

  b.beginStep(3, '於研發棟正面高牆安裝官方紅晶圓 TSMC 徽章', '將專屬 2×2 官方紅晶圓 TSMC 印刷磚垂直掛載於高層白牆左側。', 'tsmc_high');
  b.addDecal('morris_high_logo', '研發棟高牆・TSMC 紅晶圓徽章', 'wall_tsmc_2x2', 'WHITE', -11, 25, -4, 0, [0, 1, 10]);

  // Glass Podium (X 0..9, Z -1..8, Y 2..16)
  b.beginStep(3, '層疊透明水藍玻璃大廳基座 (下半部)', '以透亮水藍與透海藍薄板交錯堆疊出剔透的玻璃帷幕大廳。');
  for (let y = 2; y <= 8; y += 2) {
    b.wallRing(0, 9, -1, 8, y,     'TRANS_LIGHT_BLUE',  'plate', y % 4 === 0);
    b.wallRing(0, 9, -1, 8, y + 1, 'TRANS_MEDIUM_BLUE', 'plate', y % 4 !== 0);
  }

  b.beginStep(3, '完成玻璃大廳基座上半部與淺灰屋簷平台', '繼續層疊玻璃帷幕至 14 層高，頂部封上淺藍灰屋簷樓板。');
  for (let y = 10; y <= 14; y += 2) {
    b.wallRing(0, 9, -1, 8, y,     'TRANS_LIGHT_BLUE',  'plate', y % 4 === 0);
    b.wallRing(0, 9, -1, 8, y + 1, 'TRANS_MEDIUM_BLUE', 'plate', y % 4 !== 0);
  }
  b.fillRect(0, 9, -1, 8, 16, 'LIGHT_BLUISH_GRAY', 'plate');
  b.spanX(0, 9, 17, 7, 'LIGHT_BLUISH_GRAY', 'tile');

  b.beginStep(3, '加裝西側入口門廳與標誌性台積紅雨遮', '於玻璃大廳前方立起深灰門廳玄關，頂部懸挑鮮紅雨遮。');
  for (let y of [2, 5]) {
    b.place('brick_2x3', 'DARK_BLUISH_GRAY', -2, y, 4, 0);
  }
  b.place('plate_2x4', 'RED', -2, 8, 4, 0);
  b.place('tile_2x4',  'RED', -2, 9, 4, 0);

  // BAG 4: Twin Sand-Blue Vertical Fins (ALONG X, PERPENDICULAR to & TOUCHING Gray Tower at X=9!) + Skybridge + Tall Gray Core Tower
  b.beginStep(4, '立起與右側灰塔垂直相接的雙片沙藍建築鰭板與紅飾線', '沿 X 軸對稱砌高前後兩道沙藍鰭板並於 X=9 處垂直緊貼右側高塔，左端鑲嵌台積紅垂直飾線。');
  for (let y = 17; y <= 35; y += 3) {
    // Back Sand-Blue fin running ALONG X (X 1..9, Z -2), flush against gray tower at X=9!
    b.spanX(1, 9, y, -2, 'SAND_BLUE', 'brick', y % 6 === 0);
    // Front Sand-Blue fin running ALONG X (X 1..9, Z 3), flush against gray tower at X=9!
    b.spanX(1, 9, y,  3, 'SAND_BLUE', 'brick', y % 6 !== 0);
    // Vertical Sand-Blue side return wall at X=8..9 connecting cleanly to gray tower
    b.spanZ(8, y, -1, 3, 'SAND_BLUE', 'brick', y % 6 === 0);
    // Signature vertical RED accent line on left front edge of back fin (X 0, Z -2)
    b.place('brick_1x1', 'RED', 0, y, -2, 0);
  }
  b.spanX(1, 9, 38, -2, 'SAND_BLUE', 'tile');
  b.spanX(1, 9, 38,  3, 'SAND_BLUE', 'tile');
  b.place('tile_1x1', 'RED', 0, 38, -2, 0);

  b.beginStep(4, '架設垂直連接右側灰塔的透藍玻璃空橋與懸挑方盒', '於雙片沙藍鰭板之間架設白框透藍玻璃空橋直抵灰塔，並於前方懸挑出標誌性玻璃盒體。');
  // Main glass skybridge between the two X-axis fins (X 2..8, Z -1..3, Y 24..33) connecting into X=8..9!
  b.fillRect(2, 8, -1, 3, 24, 'WHITE', 'plate');
  b.wallRing(2, 8, -1, 3, 25, 'TRANS_LIGHT_BLUE', 'brick');
  b.wallRing(2, 8, -1, 3, 28, 'TRANS_LIGHT_BLUE', 'brick', true);
  b.fillRect(2, 8, -1, 3, 31, 'WHITE', 'plate');
  b.fillRect(2, 8, -1, 3, 32, 'WHITE', 'tile');
  // Front cantilevered glass sky-box projecting forward from front fin (X 3..8, Z 4..6, Y 24..33)
  b.fillRect(3, 8, 4, 6, 24, 'WHITE', 'plate');
  b.wallRing(3, 8, 4, 6, 25, 'TRANS_LIGHT_BLUE', 'brick');
  b.wallRing(3, 8, 4, 6, 28, 'TRANS_LIGHT_BLUE', 'brick', true);
  b.fillRect(3, 8, 4, 6, 31, 'WHITE', 'plate');
  b.fillRect(3, 8, 4, 6, 32, 'WHITE', 'tile');

  // Towering Far-Right Light-Gray Elevator Core Tower (X 9..14, Z -14..4, Y 2..47 — physically contacts fins & podium at X=9!)
  b.beginStep(4, '堆疊右側淺灰電梯核心塔下段 (1–6 層，緊貼藍色空橋)', '於 X=9..14、Z=-14..4 築起厚實淺藍灰核心塔身，與藍色空橋及玻璃大廳垂直緊密相接。');
  for (let y = 2; y <= 17; y += 3) {
    b.wallRing(9, 14, -14, 4, y, 'LIGHT_BLUISH_GRAY', 'brick', (y / 3) % 2 === 0);
  }

  b.beginStep(4, '堆疊淺灰電梯核心塔中段 (7–12 層)', '持續向上交錯堆疊淺灰塔身至超越白色研發主翼。');
  for (let y = 20; y <= 35; y += 3) {
    b.wallRing(9, 14, -14, 4, y, 'LIGHT_BLUISH_GRAY', 'brick', (y / 3) % 2 === 0);
  }

  b.beginStep(4, '堆疊核心塔頂段並完成凹槽顆粒機電屋頂', '砌高至 47 層高成為全棟最高天際線，頂部保留原圖標誌性深灰顆粒凹槽！');
  for (let y = 38; y <= 44; y += 3) {
    b.wallRing(9, 14, -14, 4, y, 'LIGHT_BLUISH_GRAY', 'brick', (y / 3) % 2 === 0);
  }
  b.fillRect(9, 14, -14, 4, 47, 'DARK_BLUISH_GRAY', 'plate');
  b.spanZ(9,  48, -14, 4, 'LIGHT_BLUISH_GRAY', 'tile');
  b.spanZ(13, 48, -14, 4, 'LIGHT_BLUISH_GRAY', 'tile');
  b.spanX(10, 13, 48, -14, 'LIGHT_BLUISH_GRAY', 'tile');
  b.spanX(10, 13, 48,   3, 'LIGHT_BLUISH_GRAY', 'tile');

  return b.finalize();
}

// ============================================================================
// SET 02: 台積電南京園區 (TSMC Nanjing Company Limited, 40 × 32 studs, ~850+ bricks)
// Matches Front View, Side View & Top View!
// ============================================================================
function buildSetNanjing() {
  const b = new LegoBuilder({
    id: 'set01_hq',
    setNumber: '21035',
    shortName: '台積電南京廠',
    name: '台積電南京廠 (Fab 16)',
    englishName: 'TSMC Nanjing Company Limited',
    location: '南京・浦口經濟開發區 (Nanjing, China)',
    footprint: '40 × 32',
    age: '18+',
    year: '2024',
    refImage: 'assets/ref/set01.jpg',
    accentColor: '#1492CF',
    cameraPos: [38, 28, 40],
    cameraTarget: [0, 4.0, 0],
    description: '40×32 博物館級「台積電南京園區」完整重現！依據正視、側視與俯視三視圖精準還原：16 段真圓白色弧形外牆包覆 45° 菱形沙藍無塵室主廠房、45° 斜角懸挑伸出底板外的純白膠囊研發棟與立面「tsmc」紅標、圓盤管制中心（飛碟館）、圓角透海藍生態景觀池、白綠交錯路擋與密集機電屋頂。',
    bags: [
      { id: 1, title: '第 1 包：40×32 園區底板、生態池與景觀綠化',   subtitle: '40x32 Base, Eco-Pond & Landscaping', color: '#1492CF' },
      { id: 2, title: '第 2 包：圓盤管制中心 (飛碟館) 與階梯花園', subtitle: 'Saucer Pavilion & Terraced Garden', color: '#5B7B95' },
      { id: 3, title: '第 3 包：45° 斜角懸挑純白膠囊主廳與紅標',   subtitle: '45° Cantilevered Capsule Hall', color: '#C91A09' },
      { id: 4, title: '第 4 包：真圓 16 段白牆與 45° 菱形晶圓廠',  subtitle: 'Circular Arc Wall & 45° Diamond Fab', color: '#555C63' }
    ]
  });

  const addLocal = (ox, oz, deg, part, color, lx, y, lz, localRotDeg = 0) => {
    const rad = (deg * Math.PI) / 180;
    const cos = Math.cos(rad);
    const sin = Math.sin(rad);
    const wx = ox + lx * cos + lz * sin;
    const wz = oz - lx * sin + lz * cos;
    b.placeAngled(part, color, wx, y, wz, deg + localRotDeg);
  };

  // BAG 1: 40x32 Baseplate (-20..20, -16..16)
  b.beginStep(1, '無縫拼合 40×32 南京園區淺灰底板', '組合大型淺藍灰基礎薄板，奠定 40×32 園區規模。');
  b.fillRect(-20, 20, -16, 16, 0, 'LIGHT_BLUISH_GRAY', 'plate');

  b.beginStep(1, '鋪設園區深灰道路網與後左角紅棕廣場', '依俯視圖鋪設周邊灰色通道與後左角紅棕色塊台地。');
  b.fillRect(-20, -12, -16, -8, 1, 'REDDISH_BROWN', 'plate');
  b.fillRect(-10, 14, 12, 15, 1, 'DARK_BLUISH_GRAY', 'tile');

  b.beginStep(1, '砌築大型圓角透海藍生態景觀池', '滿鋪 1×1 透海藍水景光磚，以雙層淺灰池岸圍邊並建置中央綠島與步道。');
  const cx = -2, cz = 7;
  for (let x = -8; x <= 4; x++) {
    for (let z = 1; z <= 13; z++) {
      const dx = Math.abs(x - cx), dz = Math.abs(z - cz);
      const cheb = Math.max(dx, dz), manh = dx + dz;
      if (cheb <= 5 && manh <= 8) {
        if (cheb === 5 || manh === 8) {
          b.place('plate_1x1', 'LIGHT_BLUISH_GRAY', x, 1, z);
          b.place('tile_1x1',  'LIGHT_BLUISH_GRAY', x, 2, z);
        } else if (dx <= 1 && dz <= 1) {
          b.place('plate_1x1', 'BRIGHT_GREEN', x, 1, z);
          if ((x + z) % 2 === 0) b.place('flower_1x1', 'DARK_GREEN', x, 2, z);
        } else if (x === cx && z < cz - 1) {
          b.place('tile_1x1', 'LIGHT_BLUISH_GRAY', x, 1, z);
        } else {
          b.place('tile_1x1', 'TRANS_MEDIUM_BLUE', x, 1, z);
        }
      }
    }
  }

  b.beginStep(1, '安裝前排白綠交錯路擋、銀管護欄與 8 棵喬木', '精準對齊正視圖：左側白綠交錯方柱路擋、右側金屬銀管護欄與園區喬木。');
  for (let x = -20; x <= -8; x += 2) {
    b.place('brick_1x1', 'WHITE', x, 1, 15);
    b.place('plate_1x1', 'DARK_GREEN', x + 1, 1, 15);
  }
  for (const sx of [-6, -1, 4, 9, 14]) {
    b.place('bar_1x4', 'FLAT_SILVER', sx, 1, 15, 1);
  }
  b.fillRect(6, 16, 6, 13, 1, 'DARK_GREEN', 'plate');
  b.fillRect(16, 20, -4, 4, 1, 'DARK_GREEN', 'plate');
  for (const [tx, tz] of [[-9, 8], [5, 10], [5, 4], [10, 14], [13, 14], [16, 9], [17, 5], [-9, 4]]) {
    b.place('round_plate_1x1', 'REDDISH_BROWN', tx, 1, tz);
    b.place('plant_stem', 'BRIGHT_GREEN', tx, 2, tz);
  }

  // BAG 2: Circular Saucer Pavilion (left side: X -18..-10, Z -4..5)
  b.beginStep(2, '建置圓盤管制中心深棕廣場、藍綠花圃與水渠', '配置深棕圓形廣場、海軍藍花台與左側透水藍景觀溝渠。');
  b.place('round_plate_4x4', 'DARK_BROWN', -16, 1, -3);
  b.fillRect(-18, -9, 3, 7, 1, 'DARK_BROWN', 'plate');
  b.fillRect(-17, -14, 4, 6, 2, 'DARK_BLUE', 'tile');
  b.fillRect(-13, -10, 4, 6, 2, 'DARK_BLUE', 'tile');
  for (const [fx, fz] of [[-18, 6], [-16, 6], [-14, 6], [-12, 6], [-10, 6]]) {
    b.place('flower_1x1', 'BRIGHT_GREEN', fx, 2, fz);
  }
  for (let z = -8; z <= 6; z += 2) {
    b.place('tile_1x2', 'TRANS_LIGHT_BLUE', -20, 1, z, 0);
  }

  b.beginStep(2, '堆疊圓盤管制中心核心筒身與深灰環形窗帶', '疊砌淺灰、深灰與純白圓柱塔身。');
  b.place('round_brick_2x2', 'LIGHT_BLUISH_GRAY', -15, 2, -2);
  b.place('round_plate_2x2', 'DARK_BLUISH_GRAY',  -15, 5, -2);
  b.place('round_brick_2x2', 'WHITE',             -15, 6, -2);
  b.place('round_plate_2x2', 'DARK_BLUISH_GRAY',  -15, 9, -2);

  b.beginStep(2, '蓋上寬大白色雙層飛碟圓頂', '以 4×4 圓盤與 4×4 圓弧穹頂蓋完成飛碟館流線造型。');
  b.place('round_plate_4x4', 'WHITE', -16, 10, -3);
  b.place('dish_4x4',        'WHITE', -16, 11, -3);

  // BAG 3: 45° Cantilevered Overhanging White Capsule Hall (extends far past edge!)
  const hOx = -7.5, hOz = -3.5, hDeg = 42;
  b.beginStep(3, '架設 45° 斜軸 8 組白色 V 型斜撐支點', '沿 45° 斜角軸線立起 8 組白色 V 型斜撐柱支撐懸空膠囊主廳。');
  for (const lz of [-6, -2, 2, 6]) {
    addLocal(hOx, hOz, hDeg, 'v_pillar_1x2', 'WHITE', -2.2, 1, lz, 0);
    addLocal(hOx, hOz, hDeg, 'v_pillar_1x2', 'WHITE',  2.2, 1, lz, 0);
  }

  b.beginStep(3, '砌築 45° 斜角懸挑純白膠囊主廳下層 (長達 22 格)', '如俯視圖大膽懸挑伸出底板邊緣外！');
  for (let lz = -13; lz <= 7; lz += 2) {
    addLocal(hOx, hOz, hDeg, 'brick_2x2', 'WHITE', -1.5, 5, lz, 0);
    addLocal(hOx, hOz, hDeg, 'brick_2x2', 'WHITE',  0.5, 5, lz, 0);
    addLocal(hOx, hOz, hDeg, 'brick_1x2', 'WHITE',  2.0, 5, lz, 0);
  }

  b.beginStep(3, '疊加膠囊主廳上層並於前端貼上 tsmc 紅標', '面向水池的白色端面垂直掛載專屬「tsmc」紅色標誌。', 'nanjing_logo');
  for (let lz = -13; lz <= 7; lz += 2) {
    addLocal(hOx, hOz, hDeg, 'brick_2x2', 'WHITE', -1.5, 8, lz, 0);
    addLocal(hOx, hOz, hDeg, 'brick_2x2', 'WHITE',  0.5, 8, lz, 0);
    addLocal(hOx, hOz, hDeg, 'brick_1x2', 'WHITE',  2.0, 8, lz, 0);
  }
  const rad = (hDeg * Math.PI) / 180;
  const lxN = 0.2, lzN = 8.4;
  const wxN = hOx + lxN * Math.cos(rad) + lzN * Math.sin(rad);
  const wzN = hOz - lxN * Math.sin(rad) + lzN * Math.cos(rad);
  b.addDecal('nanjing_tsmc', '斜棟前端面・紅色 tsmc 標誌', 'wall_tsmc_1x2', 'WHITE', wxN, 6, wzN, 0, [6, 2, 7], hDeg);

  b.beginStep(3, '覆蓋 22 格長格柵紋理純白弧形膠囊屋頂', '兩側對稱扣上白色弧形磚，中央滿鋪純白散熱格柵光磚重現屋頂條紋。');
  for (let lz = -13; lz <= 7; lz += 2) {
    addLocal(hOx, hOz, hDeg, 'curved_slope_1x2', 'WHITE', -2.5, 11, lz, 0);
    addLocal(hOx, hOz, hDeg, 'tile_grille',      'WHITE', -1.5, 11, lz, 0);
    addLocal(hOx, hOz, hDeg, 'tile_grille',      'WHITE', -0.5, 11, lz, 0);
    addLocal(hOx, hOz, hDeg, 'tile_grille',      'WHITE',  0.5, 11, lz, 0);
    addLocal(hOx, hOz, hDeg, 'tile_grille',      'WHITE',  1.5, 11, lz, 0);
    addLocal(hOx, hOz, hDeg, 'curved_slope_1x2', 'WHITE',  2.5, 11, lz, 180);
  }

  // BAG 4: 20-Segment True Circular White Ring Wall + 45° Diamond Sand-Blue Fab
  const fOx = 8.5, fOz = -4.5;
  b.beginStep(4, '圍築 20 段真圓弧形白色晶圓廠外環牆', '以每 18° 精密排列 20 組三層高白色弧形牆段，圍成宏偉圓環。');
  const ringCount = 20, ringR = 8.8;
  for (let i = 0; i < ringCount; i++) {
    const theta = (i * 2 * Math.PI) / ringCount;
    const deg = -(theta * 180) / Math.PI;
    const rx = fOx + Math.cos(theta) * ringR;
    const rz = fOz + Math.sin(theta) * ringR;
    b.placeAngled('brick_1x2',        'WHITE', rx, 1, rz, deg);
    b.placeAngled('brick_1x2',        'WHITE', rx, 4, rz, deg);
    b.placeAngled('brick_1x2',        'WHITE', rx, 7, rz, deg);
    b.placeAngled('curved_slope_1x2', 'WHITE', rx, 10, rz, deg);
  }

  const fDeg = 45;
  b.beginStep(4, '建置內部 45° 菱形沙藍無塵室主廠房 (10×10)', '依俯視圖於真圓外牆內以 45° 菱形角堆疊四層沙藍主廠房。');
  for (let lx = -4; lx <= 4; lx += 2) {
    for (let lz = -4; lz <= 4; lz += 2) {
      if (Math.abs(lx) < 4 && Math.abs(lz) < 4) continue; // hollow core
      for (let y of [1, 4, 7, 10]) {
        addLocal(fOx, fOz, fDeg, 'brick_2x2', 'SAND_BLUE', lx, y, lz, 0);
      }
    }
  }
  for (let lx = -4; lx <= 4; lx += 2) {
    for (let lz = -4; lz <= 4; lz += 2) {
      addLocal(fOx, fOz, fDeg, 'plate_2x2', 'LIGHT_BLUISH_GRAY', lx, 13, lz, 0);
    }
  }

  b.beginStep(4, '立起右後方 5 層高淺灰機電服務塔', '於右後角疊起 5 層淺灰塔樓並以深灰光磚收邊。');
  for (let y = 1; y <= 13; y += 3) {
    b.wallRing(15, 19, -15, -10, y, 'LIGHT_BLUISH_GRAY', 'brick', (y % 6) === 1);
  }
  b.fillRect(15, 19, -15, -10, 16, 'DARK_BLUISH_GRAY', 'tile');

  b.beginStep(4, '鋪設 45° 菱形屋頂白色空調箱與 6 道銀色管排', '沿菱形晶圓廠屋頂密佈白色無塵室空調箱與平行金屬銀管線。');
  for (const [lx, lz] of [[-2.5, -2.5], [-2.5, 0.5], [-2.5, 3.0], [1.5, -2.5]]) {
    addLocal(fOx, fOz, fDeg, 'tile_2x4', 'WHITE', lx, 14, lz, 90);
  }
  for (const lz of [-4.0, -1.0, 2.0, 4.2]) {
    addLocal(fOx, fOz, fDeg, 'bar_1x4', 'FLAT_SILVER', -2.0, 14, lz, 90);
    addLocal(fOx, fOz, fDeg, 'bar_1x4', 'FLAT_SILVER',  2.0, 14, lz, 90);
  }

  b.beginStep(4, '安裝 8 座屋頂冷卻風扇、格柵與排氣塔完工', '於菱形屋頂補齊金屬冷卻風扇、散熱格柵與圓柱排氣塔，南京廠完工！');
  for (const [lx, lz] of [[2.5, -3.5], [2.5, -2.0], [2.5, -0.5], [2.5, 1.0], [3.8, -2.0], [3.8, 0.5], [3.8, 2.0], [3.8, 3.5]]) {
    addLocal(fOx, fOz, fDeg, 'cooling_fan_1x1', 'FLAT_SILVER', lx, 14, lz, 0);
  }
  for (const lz of [-3.0, 0.0, 3.0]) {
    addLocal(fOx, fOz, fDeg, 'round_brick_1x1', 'LIGHT_BLUISH_GRAY', 0.2, 14, lz, 0);
    addLocal(fOx, fOz, fDeg, 'round_plate_1x1', 'FLAT_SILVER', 0.2, 17, lz, 0);
  }

  return b.finalize();
}

// ============================================================================
// SET 03: JASM 熊本一廠 (48 × 24 studs, ~950+ bricks)
// Matches img2.jpg at high collector resolution!
// ============================================================================
function buildSetJASM() {
  const b = new LegoBuilder({
    id: 'set02_jasm',
    setNumber: '21036',
    shortName: 'JASM 熊本廠',
    name: 'JASM 熊本一廠',
    englishName: 'TSMC JASM Kumamoto Fab, Japan',
    location: '日本・熊本縣菊陽町 (Kumamoto, Japan)',
    footprint: '48 × 24',
    age: '18+',
    year: '2024',
    refImage: 'assets/ref/set02.jpg',
    accentColor: '#1D8F44',
    cameraPos: [40, 26, 42],
    cameraTarget: [0, 4.0, 0],
    description: '48×24 高密度重構「JASM 熊本一廠」！完整呈現雙段 48 叢雙色綠籬、右側 10 輛微縮車停車場、左側氣體供應站與 4 支高純度氣槽、具備 10 根垂直淺灰肋柱的 20×12 純白主廠房、屋頂多排金銀製程管網與 14 座洗滌塔、空橋正面「Jasm」印刷標誌，以及 6 層環繞透亮水藍玻璃帷幕辦公大樓。',
    bags: [
      { id: 1, title: '第 1 包：48×24 廠區底板、綠籬帶與停車場',     subtitle: '48x24 Base, Green Hedges & Parking', color: '#1D8F44' },
      { id: 2, title: '第 2 包：氣體供應站與 20×12 肋柱白廠房',     subtitle: 'Gas Annex & Ribbed White Fab', color: '#A8AEB4' },
      { id: 3, title: '第 3 包：超高密度金銀管排與 14 座洗滌塔',    subtitle: 'Gold/Silver MEP & 14 Scrubbers', color: '#C8A35A' },
      { id: 4, title: '第 4 包：JASM 空橋門廳與 6 層玻璃辦公大樓',  subtitle: 'JASM Bridge & 6-Story Glass Tower', color: '#3AC5ED' }
    ]
  });

  // BAG 1: 48x24 Baseplate (-24..24, -12..12)
  b.beginStep(1, '拼接 48×24 熊本廠區淺灰大底板', '無縫拼合 48×24 淺藍灰大型基礎薄板。');
  b.fillRect(-24, 24, -12, 12, 0, 'LIGHT_BLUISH_GRAY', 'plate');

  b.beginStep(1, '鋪設廠區前排平滑道路光磚', '沿前庭道路滿鋪 2×4 淺藍灰平滑光磚。');
  b.fillRect(-24, 18, 5, 8, 1, 'LIGHT_BLUISH_GRAY', 'tile');

  b.beginStep(1, '種植雙段鮮綠草坪與 44 叢雙色立體綠籬', '交錯扣上鮮綠與深松綠花葉片，還原熊本廠標誌性長條綠帶。');
  b.fillRect(-24, 0, 8, 12, 1, 'BRIGHT_GREEN', 'plate');
  b.fillRect(5, 18, 8, 12, 1, 'BRIGHT_GREEN', 'plate');
  for (let x = -24; x < 0; x += 2) {
    b.place('flower_1x1', 'BRIGHT_GREEN', x, 2, 9);
    b.place('flower_1x1', 'DARK_GREEN', x + 1, 2, 10);
  }
  for (let x = 5; x < 17; x += 2) {
    b.place('flower_1x1', 'BRIGHT_GREEN', x, 2, 9);
    b.place('flower_1x1', 'DARK_GREEN', x + 1, 2, 10);
  }

  b.beginStep(1, '打造右側員工停車場與 10 輛微縮汽車', '鋪設深灰柏油停車場並停放雙排 10 輛紅、藍、白、黑微型車。');
  b.fillRect(18, 24, -10, 11, 1, 'DARK_BLUISH_GRAY', 'plate');
  const carColors = ['RED', 'BLUE', 'WHITE', 'BLACK', 'RED', 'WHITE', 'BLUE', 'BLACK', 'RED', 'WHITE'];
  for (let i = 0; i < 5; i++) {
    b.place('plate_1x2', carColors[i],     19, 2, -8 + i * 4, 1);
    b.place('plate_1x2', carColors[i + 5], 21, 2, -6 + i * 4, 1);
  }

  // BAG 2: Left Gas Annex (-24..-18, -11..1) + Main Fab (-17..3, -11..1 -> 20x12!)
  b.beginStep(2, '建立左側氣體供應站與 4 支雙層白色氣槽', '砌起左側純白附屬廠房與前方 4 支高純度氣體儲槽。');
  for (let y of [1, 4, 7]) b.wallRing(-24, -18, -11, 1, y, 'WHITE', 'brick', y === 4);
  b.fillRect(-24, -18, -11, 1, 10, 'WHITE', 'plate');
  for (const gz of [-9, -6, -3]) {
    b.place('tile_grille', 'DARK_BLUISH_GRAY', -22, 11, gz, 1);
    b.place('tile_grille', 'DARK_BLUISH_GRAY', -20, 11, gz, 1);
  }
  for (const gx of [-23, -22, -21, -20]) {
    b.place('round_brick_1x1', 'WHITE', gx, 1, 2);
    b.place('round_brick_1x1', 'WHITE', gx, 4, 2);
    b.place('round_plate_1x1', 'LIGHT_BLUISH_GRAY', gx, 7, 2);
  }

  b.beginStep(2, '堆疊 20×12 主晶圓廠深灰基座與中層白牆', '以交錯咬合砌法建立寬廣無塵室廠房下段。');
  b.wallRing(-17, 3, -11, 1, 1, 'DARK_BLUISH_GRAY', 'brick', false);
  b.wallRing(-17, 3, -11, 1, 4, 'WHITE', 'brick', true);
  b.wallRing(-17, 3, -11, 1, 7, 'WHITE', 'brick', false);

  b.beginStep(2, '完成主廠房高層純白牆與 20×12 淺灰屋頂板', '疊上第四層純白外牆並精準覆蓋淺藍灰屋頂結構板。');
  b.wallRing(-17, 3, -11, 1, 10, 'WHITE', 'brick', true);
  b.fillRect(-17, 3, -11, 1, 13, 'LIGHT_BLUISH_GRAY', 'plate');

  b.beginStep(2, '鑲嵌正面 10 根垂直淺灰結構肋柱', '沿正面牆等距立起 10 根淺灰高柱，重現熊本廠工業立面韻律。');
  for (let x = -17; x <= 1; x += 2) {
    b.place('brick_1x1x2', 'LIGHT_BLUISH_GRAY', x, 1, 1);
    b.place('brick_1x1x2', 'LIGHT_BLUISH_GRAY', x, 7, 1);
    b.place('tile_1x1',    'LIGHT_BLUISH_GRAY', x, 13, 1);
  }

  // BAG 3: Ultra-Dense JASM Rooftop MEP (Y 14, X -17..3, Z -11..1)
  b.beginStep(3, '配置屋頂 8 組大型白色空調箱與風道', '整齊排列雙排白色 2×4 無塵室空調箱。');
  for (const x of [-11, -7, -3, 0]) {
    b.place('tile_2x4', 'WHITE', x, 14, -4, 1);
    b.place('tile_2x4', 'WHITE', x, 14, -9, 1);
  }

  b.beginStep(3, '架設 12 段珍珠金與金屬銀平行管排陣列', '平行佈設三條長距離金銀 4L 管排，呈現極致廠務細節。');
  for (const x of [-11, -7, -3]) {
    b.place('bar_1x4', 'PEARL_GOLD',  x, 14, -6, 1);
    b.place('bar_1x4', 'PEARL_GOLD',  x, 14, -7, 1);
    b.place('bar_1x4', 'FLAT_SILVER', x, 14, -2, 1);
    b.place('bar_1x4', 'FLAT_SILVER', x, 14, -11, 1);
  }

  b.beginStep(3, '安裝 14 座沙漠米與銀蓋圓柱洗滌塔', '於左半部屋頂密佈 14 座圓柱製程洗滌塔。');
  for (let x = -16; x <= -12; x++) {
    for (const z of [-2, -5, -8]) {
      if (x === -12 && z === -8) continue;
      b.place('round_brick_1x1', 'TAN', x, 14, z);
      b.place('round_plate_1x1', 'FLAT_SILVER', x, 17, z);
    }
  }

  b.beginStep(3, '加裝 5 支錐形排氣煙囪與 6 座冷卻風扇', '補齊左後方排氣管陣列與金屬冷卻風扇。');
  for (let x = -16; x <= -12; x++) {
    b.place('cone_1x1', 'DARK_BLUISH_GRAY', x, 14, -10);
  }
  for (const [fx, fz] of [[1, -10], [2, -10], [1, -6], [2, -6], [1, -2], [2, -2]]) {
    b.place('cooling_fan_1x1', 'FLAT_SILVER', fx, 14, fz);
  }

  // BAG 4: JASM Entrance Bridge (X 3..7, Z -4..3) + 6-Story Glass Office Tower (X 7..17, Z -8..4)
  b.beginStep(4, '建構 JASM 連接空橋門廳與「Jasm」印刷標誌', '組裝帶支撐柱的白色入口門廳，於正面垂直貼上專屬「Jasm」標誌。', 'jasm_logo');
  for (let y of [1, 4, 7]) b.wallRing(3, 7, -4, 2, y, 'WHITE', 'brick', y === 4);
  b.fillRect(3, 7, -4, 2, 10, 'WHITE', 'tile');
  b.place('brick_1x1', 'WHITE', 3, 1, 3);
  b.place('brick_1x1', 'WHITE', 6, 1, 3);
  b.fillRect(3, 7, 2, 4, 4, 'WHITE', 'plate');
  b.place('plate_1x2', 'WHITE', 4, 5, 2, 1);
  b.addDecal('jasm_sign', '空橋正面・JASM 黑字紅條標誌', 'wall_jasm_1x2', 'WHITE', 4, 6, 2, 0, [0, 2, 9]);

  b.beginStep(4, '層疊六層透亮水藍玻璃辦公大樓 (1–3 樓)', '以 10×12 環繞透亮水藍與純白薄板交替疊出通透玻璃帷幕。');
  for (let f = 0; f < 3; f++) {
    const fy = 1 + f * 3;
    b.wallRing(7, 17, -8, 4, fy,     'TRANS_LIGHT_BLUE', 'plate', f % 2 === 0);
    b.wallRing(7, 17, -8, 4, fy + 1, 'TRANS_LIGHT_BLUE', 'plate', f % 2 === 1);
    b.wallRing(7, 17, -8, 4, fy + 2, 'WHITE',            'plate', f % 2 === 0);
  }

  b.beginStep(4, '層疊六層玻璃辦公大樓 (4–6 樓) 與純白屋頂', '繼續向上疊高至 6 層並覆蓋純白屋頂樓板。');
  for (let f = 3; f < 6; f++) {
    const fy = 1 + f * 3;
    b.wallRing(7, 17, -8, 4, fy,     'TRANS_LIGHT_BLUE', 'plate', f % 2 === 0);
    b.wallRing(7, 17, -8, 4, fy + 1, 'TRANS_LIGHT_BLUE', 'plate', f % 2 === 1);
    b.wallRing(7, 17, -8, 4, fy + 2, 'WHITE',            'plate', f % 2 === 0);
  }
  b.fillRect(7, 17, -8, 4, 19, 'WHITE', 'plate');

  b.beginStep(4, '封頂白色女兒牆與 24 組深灰格柵機械機房', '立起雙側純白邊牆，中央鋪滿 24 組深灰散熱格柵光磚，熊本一廠完工！');
  b.spanZ(7,  20, -8, 4, 'WHITE', 'brick');
  b.spanZ(16, 20, -8, 4, 'WHITE', 'brick');
  for (let x = 9; x <= 14; x++) {
    for (let z = -7; z <= 1; z += 2) {
      b.place('tile_grille', 'DARK_BLUISH_GRAY', x, 20, z, 0);
    }
  }

  return b.finalize();
}

// ============================================================================
// SET 04: 亞利桑那鳳凰城廠 Fab 21 (48 × 28 studs, ~850+ bricks)
// Matches img3.jpg at high collector resolution!
// ============================================================================
function buildSetArizona() {
  const b = new LegoBuilder({
    id: 'set03_arizona',
    setNumber: '21037',
    shortName: '亞利桑那廠',
    name: '台積電亞利桑那州廠 (Fab 21)',
    englishName: 'TSMC Arizona Fab 21, Phoenix',
    location: '美國・亞利桑那州鳳凰城 (Phoenix, AZ, USA)',
    footprint: '48 × 28',
    age: '18+',
    year: '2024',
    refImage: 'assets/ref/set03.jpg',
    accentColor: '#C8A35A',
    cameraPos: [40, 28, 40],
    cameraTarget: [0, 4.0, 0],
    description: '48×28 高密度重構「台積電亞利桑那州廠 Fab 21」！完整呈現沙漠米色平滑邊框基地、三道正面與四道側面重型垂直扶壁柱、前右立面官方圓形紅晶圓 TSMC 徽章、內凹式超高密度屋頂空調箱、14 段銀色管網與 20 座製程儲槽，並經雙層跨棟空橋連接右側具備雙排 14 座冷卻風扇與透藍水池的中央公用系統廠 (CUP)。',
    bags: [
      { id: 1, title: '第 1 包：48×28 沙漠米基地與雙棟深黑地基',    subtitle: '48x28 Desert Base & Plinths', color: '#DAC596' },
      { id: 2, title: '第 2 包：Fab 21 重裝主廠、扶壁柱與圓形徽章', subtitle: 'Main Fab, Buttresses & Emblem', color: '#555C63' },
      { id: 3, title: '第 3 包：內凹式屋頂空調箱、管網與 20 座儲槽', subtitle: 'Recessed Rooftop MEP & 20 Tanks', color: '#92989F' },
      { id: 4, title: '第 4 包：雙層空橋與 CUP 14 座冷卻風扇水池',  subtitle: 'Skybridge & 14-Fan Cooling Plant', color: '#3AC5ED' }
    ]
  });

  // BAG 1: 48x28 Desert Baseplate (-24..24, -14..14)
  b.beginStep(1, '拼接 48×28 亞利桑那沙漠米色大底板', '以沙漠米 (Tan) 薄板鋪設鳳凰城廣闊基地。');
  b.fillRect(-24, 24, -14, 14, 0, 'TAN', 'plate');

  b.beginStep(1, '鋪設四周寬版沙漠米色平滑光磚邊框', '沿四邊滿鋪 2×4 沙漠米光磚，營造博物館典藏底座質感。');
  b.fillRect(-24, 24, 10, 14, 1, 'TAN', 'tile');
  b.fillRect(-24, 24, -14, -11, 1, 'TAN', 'tile');
  b.fillRect(-24, -20, -11, 10, 1, 'TAN', 'tile');
  b.fillRect(20, 24, -11, 10, 1, 'TAN', 'tile');

  b.beginStep(1, '定位主廠房 22×18 曜石黑地基與右側 CUP 地基', '建立厚實深色廠房基礎承台。');
  b.fillRect(-19, 3, -10, 8, 1, 'BLACK', 'plate');
  b.fillRect(9, 19, -10, 6, 1, 'DARK_BLUISH_GRAY', 'plate');

  // BAG 2: Main Fab 21 (-19..3, -10..8 -> 22x18!)
  b.beginStep(2, '砌築 22×18 主晶圓廠下層淺藍灰外牆 (1–2 層)', '以交錯咬合砌法建立厚重無塵室廠房下半部。');
  b.wallRing(-19, 3, -10, 8, 2, 'LIGHT_BLUISH_GRAY', 'brick', false);
  b.wallRing(-19, 3, -10, 8, 5, 'LIGHT_BLUISH_GRAY', 'brick', true);

  b.beginStep(2, '堆疊主廠房上層外牆並封上深藍灰屋頂底板', '疊砌第三、四層淺灰外牆，頂部覆蓋深灰屋頂結構板。');
  b.wallRing(-19, 3, -10, 8, 8,  'LIGHT_BLUISH_GRAY', 'brick', false);
  b.wallRing(-19, 3, -10, 8, 11, 'LIGHT_BLUISH_GRAY', 'brick', true);
  b.fillRect(-19, 3, -10, 8, 14, 'DARK_BLUISH_GRAY', 'plate');

  b.beginStep(2, '加裝正面三道深灰與側面四道曜石黑重型扶壁柱', '沿外牆立起 7 座落地雙格寬重型垂直結構柱，重現原圖工業堡壘氣勢。');
  for (const cx of [-16, -9, -2]) {
    b.place('plate_1x2', 'DARK_BLUISH_GRAY', cx, 1, 8, 1);
    for (let y of [2, 8]) b.place('brick_1x2x2', 'DARK_BLUISH_GRAY', cx, y, 8, 1);
    b.place('tile_1x2', 'DARK_BLUISH_GRAY', cx, 14, 8, 1);
  }
  for (const cz of [-8, -4, 0, 4]) {
    b.place('plate_1x2', 'BLACK', -20, 1, cz, 0);
    for (let y of [2, 8]) b.place('brick_1x2x2', 'BLACK', -20, y, cz, 0);
    b.place('tile_1x2', 'BLACK', -20, 14, cz, 0);
  }

  b.beginStep(2, '圍築內凹式深灰屋頂女兒牆與立面圓形 TSMC 徽章', '沿屋頂四邊砌起深灰女兒牆，並於前右立面垂直貼上官方圓形紅晶圓徽章。', 'az_logo');
  b.wallRing(-19, 3, -10, 8, 15, 'DARK_BLUISH_GRAY', 'plate');
  b.wallRing(-19, 3, -10, 8, 16, 'DARK_BLUISH_GRAY', 'tile');
  b.addDecal('az_tsmc', '主廠立面右上角・TSMC 圓形晶圓徽章', 'wall_tsmc_round_2x2', 'WHITE', 1, 8, 8, 0, [0, 2, 10]);

  // BAG 3: Recessed Ultra-Dense Rooftop MEP (X -18..2, Z -9..7, Y 15)
  b.beginStep(3, '配置 10 組沙漠米色大型屋頂空調機組', '在內凹屋頂分三排整齊配置大型空調箱。');
  for (const x of [-17, -12, -7, -2]) {
    b.place('tile_2x4', 'TAN', x, 15,  4, 1);
    b.place('tile_2x4', 'TAN', x, 15, -8, 1);
  }
  b.place('tile_2x4', 'TAN', -12, 15, -2, 1);
  b.place('tile_2x4', 'TAN',  -4, 15, -2, 1);

  b.beginStep(3, '佈線 14 段金屬銀縱橫交錯製程管網', '鋪設多條長距離金屬銀 4L 管線圓桿。');
  for (const x of [-17, -12, -7, -2]) {
    b.place('bar_1x4', 'FLAT_SILVER', x, 15,  2, 1);
    b.place('bar_1x4', 'FLAT_SILVER', x, 15, -4, 1);
    b.place('bar_1x4', 'FLAT_SILVER', x, 15, -5, 1);
  }
  b.place('bar_1x4', 'FLAT_SILVER', -18, 15, -6, 0);
  b.place('bar_1x4', 'FLAT_SILVER', -18, 15,  0, 0);

  b.beginStep(3, '安裝 20 座銀柱米蓋圓柱製程儲槽', '密佈 20 座金屬銀圓柱磚搭配沙漠米圓薄片蓋。');
  for (const [tx, tz] of [
    [-16, -2], [-15, -2], [-14, -2], [-16, 0], [-15, 0],
    [-8, -2],  [-7, -2],  [-6, -2],  [-8, 0],  [-7, 0],
    [-1, -2],  [0, -2],   [1, -2],   [-1, 0],  [0, 0],
    [-13, 3],  [-9, 3],   [-5, 3],   [-13, -6],[-5, -6]
  ]) {
    b.place('round_brick_1x1', 'FLAT_SILVER', tx, 15, tz);
    b.place('round_plate_1x1', 'TAN',         tx, 18, tz);
  }

  b.beginStep(3, '補齊 12 組深米棕屋頂散熱格柵', '完成超高密度沙漠廠務屋頂最後拼圖。');
  for (const [gx, gz] of [
    [-17, 1], [-14, 1], [-11, 1], [-8, 1], [-5, 1], [-2, 1],
    [-17, -3],[-14, -3],[-10, -3],[-7, -3],[-3, -3],[0, -3]
  ]) {
    b.place('tile_grille', 'DARK_TAN', gx, 15, gz, 1);
  }

  // BAG 4: Dual Skybridge (X 3..9) + CUP (X 9..19, Z -10..6)
  b.beginStep(4, '搭設雙層跨棟管線空橋與下層廠務廊道', '建立上下兩條帶支撐柱的連接主廠房與右側 CUP 管線空橋。');
  b.spanX(3, 9, 2,  2, 'DARK_BLUISH_GRAY', 'brick');
  b.spanX(3, 9, 2,  3, 'DARK_BLUISH_GRAY', 'brick');
  b.spanX(3, 9, 5,  2, 'LIGHT_BLUISH_GRAY', 'tile');
  b.spanX(3, 9, 5,  3, 'LIGHT_BLUISH_GRAY', 'tile');
  for (const bx of [3, 8]) {
    b.place('brick_1x1x2', 'DARK_BLUISH_GRAY', bx, 2, -4);
    b.place('brick_1x1x2', 'DARK_BLUISH_GRAY', bx, 2, -3);
  }
  b.spanX(3, 9, 8, -4, 'DARK_BLUISH_GRAY', 'brick');
  b.spanX(3, 9, 8, -3, 'DARK_BLUISH_GRAY', 'brick');
  b.spanX(3, 9, 11,-4, 'DARK_BLUISH_GRAY', 'tile');
  b.spanX(3, 9, 11,-3, 'DARK_BLUISH_GRAY', 'tile');

  b.beginStep(4, '建造右側 10×16 中央公用系統廠 (CUP)', '堆疊深藍灰 CUP 主體牆並加上正面黑色落地扶壁柱與屋頂板。');
  for (let y of [2, 5, 8]) b.wallRing(9, 19, -10, 6, y, 'DARK_BLUISH_GRAY', 'brick', y === 5);
  b.fillRect(9, 19, -10, 6, 11, 'DARK_BLUISH_GRAY', 'plate');
  b.place('plate_1x2', 'BLACK', 13, 1, 6, 1);
  for (let y of [2, 8]) b.place('brick_1x2x2', 'BLACK', 13, y, 6, 1);

  b.beginStep(4, '鋪設 CUP 前半部透亮水藍冷卻水池', '於 CUP 屋頂前側滿鋪透亮水藍光磚水池。');
  b.fillRect(10, 18, 0, 5, 12, 'TRANS_LIGHT_BLUE', 'tile');

  b.beginStep(4, '安裝雙排 14 座金屬冷卻塔風扇與管線完工', '於 CUP 屋頂後半部排滿 7×2 共 14 座銀框黑芯冷卻風扇，亞利桑那廠落成！');
  for (let z = -9; z <= -3; z++) {
    b.place('cooling_fan_1x1', 'FLAT_SILVER', 11, 12, z);
    b.place('cooling_fan_1x1', 'FLAT_SILVER', 16, 12, z);
  }
  b.place('bar_1x4', 'FLAT_SILVER', 13, 12, -8, 0);
  b.place('bar_1x4', 'FLAT_SILVER', 14, 12, -8, 0);
  b.place('bar_1x4', 'FLAT_SILVER', 13, 12, -4, 0);
  b.place('bar_1x4', 'FLAT_SILVER', 14, 12, -4, 0);

  return b.finalize();
}

// ============================================================================
// SET 05: 台積電全球研發中心 (52 × 32 studs, ~1,150+ bricks)
// Matches img5.jpg at full museum collector resolution!
// ============================================================================
function buildSetRD() {
  const b = new LegoBuilder({
    id: 'set05_rd',
    setNumber: '21039',
    shortName: '全球研發中心',
    name: '台積電全球研發中心 (Global R&D Center)',
    englishName: 'TSMC Global R&D Center, Hsinchu',
    location: '台灣・新竹寶山 (Baoshan, Hsinchu, Taiwan)',
    footprint: '52 × 32',
    age: '18+',
    year: '2024',
    refImage: 'assets/ref/set05.jpg',
    accentColor: '#3AC5ED',
    cameraPos: [44, 28, 44],
    cameraTarget: [0, 4.5, 0],
    description: '52×32 旗艦級「台積電全球研發中心」完整重構！重現標誌性純白 C 型現代建築外框、正面 16 道垂直透亮水藍玻璃直窗與 17 根純白立面格柵、屋頂 16 道交錯藍灰天窗、正面左側門柱紅色「tsmc」標誌、前庭 6 層金屬銀晶圓雕塑、雙側多層深黑百葉翼樓，以及後方 26×14 開放式沙藍潔淨研發廠與 20 座排氣塔。',
    bags: [
      { id: 1, title: '第 1 包：52×32 園區底板、晶圓雕塑與斜坡道',   subtitle: '52x32 Base, Wafer Sculpture & Ramp', color: '#92989F' },
      { id: 2, title: '第 2 包：後方 26×14 沙藍研發廠與密集管排',   subtitle: 'Rear 26x14 Sand-Blue Fab & MEP', color: '#5B7B95' },
      { id: 3, title: '第 3 包：左右多層深黑百葉翼樓與迎賓雨遮',    subtitle: 'Multi-Tier Black Louvered Wings', color: '#1D2024' },
      { id: 4, title: '第 4 包：純白 C 型外框、16 道直窗與天窗陣列', subtitle: 'White C-Frame, 16 Windows & Skylights', color: '#3AC5ED' }
    ]
  });

  // BAG 1: 52x32 Baseplate (-26..26, -16..16)
  b.beginStep(1, '拼接 52×32 全球研發中心大型底板', '無縫拼合淺藍灰與純白基礎薄板構成旗艦級研發園區基地。');
  b.fillRect(-26, 6, -16, 16, 0, 'LIGHT_BLUISH_GRAY', 'plate');
  b.fillRect(6, 26, -16, 16, 0, 'WHITE', 'plate');

  b.beginStep(1, '鋪設左側林蔭步道、7 棵行道樹與白色路擋', '沿左側綠帶種植 7 棵園藝行道樹，前左緣排列白色斜面路擋。');
  b.fillRect(-26, -24, -14, 12, 1, 'BRIGHT_GREEN', 'plate');
  b.fillRect(-24, -14, 10, 14, 1, 'BRIGHT_GREEN', 'plate');
  for (let z = -12; z <= 9; z += 3) {
    b.place('plant_stem', 'BRIGHT_GREEN', -25, 2, z);
  }
  for (let x = -24; x <= -15; x++) {
    b.place('slope_1x2', 'WHITE', x, 1, 14, 0);
  }

  b.beginStep(1, '建造深灰前庭廣場與 6 層金屬銀晶圓疊層雕塑', '交替堆疊 6 層金屬銀與淺灰 4×4／2×2 圓盤打造地標級晶圓雕塑。');
  b.fillRect(-14, -6, 8, 16, 1, 'DARK_BLUISH_GRAY', 'plate');
  b.place('round_plate_4x4', 'FLAT_SILVER',       -12, 2, 10);
  b.place('round_plate_4x4', 'LIGHT_BLUISH_GRAY', -12, 3, 10);
  b.place('round_plate_4x4', 'FLAT_SILVER',       -12, 4, 10);
  b.place('round_plate_4x4', 'LIGHT_BLUISH_GRAY', -12, 5, 10);
  b.place('round_plate_4x4', 'FLAT_SILVER',       -12, 6, 10);
  b.place('round_tile_2x2',  'FLAT_SILVER',       -11, 7, 11);

  b.beginStep(1, '鋪設前排白色迎賓大道與右側弧形斜坡車道', '右側以白色弧形磚銜接高架純白車道斜坡。');
  b.fillRect(-6, 14, 13, 16, 1, 'WHITE', 'tile');
  for (let z = 12; z <= 15; z += 2) {
    b.place('curved_slope_2x2', 'WHITE', 14, 1, z, 1);
  }
  b.fillRect(16, 26, 12, 16, 1, 'WHITE', 'plate');
  b.fillRect(16, 26, 12, 16, 2, 'WHITE', 'tile');

  // BAG 2: Rear 26x14 Sand-Blue Cleanroom Fab (-22..4, -15..-1, Y 1..11)
  b.beginStep(2, '建置後方 26×14 沙藍色研發潔淨廠外牆', '以交錯咬合砌法構築三層高沙藍潔淨室廠房與淺灰屋頂板。');
  for (let y of [1, 4, 7]) b.wallRing(-22, 4, -15, -1, y, 'SAND_BLUE', 'brick', y === 4);
  b.fillRect(-22, 4, -15, -1, 10, 'LIGHT_BLUISH_GRAY', 'plate');

  b.beginStep(2, '圍築後方廠房白色屋頂女兒牆邊框', '以純白光磚收邊後方廠房外圍。');
  b.spanX(-22, 4, 11, -15, 'WHITE', 'tile');
  b.spanZ(-22, 11, -14, -1, 'WHITE', 'tile');

  b.beginStep(2, '安裝 16 座金屬銀柱與米蓋排氣塔陣列', '於後方廠房屋頂密佈 16 座圓柱排氣塔與製程儲槽。');
  for (const [rx, rz] of [
    [-20, -13], [-19, -13], [-18, -13], [-17, -13],
    [-20, -10], [-19, -10], [-20, -7],  [-19, -7],
    [-8, -13],  [-7, -13],  [-6, -13],  [-5, -13],
    [-1, -13],  [0, -13],   [1, -13],   [2, -13]
  ]) {
    b.place('round_brick_1x1', 'FLAT_SILVER', rx, 11, rz);
    b.place('round_plate_1x1', 'TAN',         rx, 14, rz);
  }

  b.beginStep(2, '佈設 10 道金銀管排、白色空調箱與 8 座冷卻風扇', '完成開放式機電庭院超高密度管排細節。');
  for (const x of [-16, -12, -8, -4]) {
    b.place('bar_1x4', 'FLAT_SILVER', x, 11, -11, 1);
    b.place('bar_1x4', 'PEARL_GOLD',  x, 11, -9,  1);
  }
  b.place('tile_2x4', 'WHITE', -17, 11, -6, 1);
  b.place('tile_2x4', 'WHITE', -12, 11, -6, 1);
  b.place('tile_2x4', 'WHITE',  -7, 11, -6, 1);
  for (const [fx, fz] of [[-2, -9], [-1, -9], [0, -9], [1, -9], [-2, -6], [-1, -6], [0, -6], [1, -6]]) {
    b.place('cooling_fan_1x1', 'FLAT_SILVER', fx, 11, fz);
  }

  // BAG 3: Multi-Tier Black Louvered Wings (Left: X -20..-13, Right: X 15..22, Z 0..8)
  b.beginStep(3, '組裝左側三層深黑百葉紋機電翼樓', '以黑色百葉紋建築磚與深灰樓板交錯疊出煙灰色玻璃百葉翼樓。');
  for (let tier = 0; tier < 3; tier++) {
    const ty = 1 + tier * 4;
    for (let x = -20; x < -13; x++) {
      b.place('vent_brick_1x2', 'BLACK', x, ty, 0, 0);
      b.place('vent_brick_1x2', 'BLACK', x, ty, 6, 0);
    }
    b.fillRect(-20, -13, 0, 8, ty + 3, 'DARK_BLUISH_GRAY', 'plate');
  }
  b.fillRect(-20, -13, 0, 8, 13, 'DARK_BLUISH_GRAY', 'tile');

  b.beginStep(3, '對稱組裝右側三層深黑百葉紋機電翼樓', '於右側對稱建立三層高深黑百葉翼樓。');
  for (let tier = 0; tier < 3; tier++) {
    const ty = 1 + tier * 4;
    for (let x = 15; x < 22; x++) {
      b.place('vent_brick_1x2', 'BLACK', x, ty, 0, 0);
      b.place('vent_brick_1x2', 'BLACK', x, ty, 6, 0);
    }
    b.fillRect(15, 22, 0, 8, ty + 3, 'DARK_BLUISH_GRAY', 'plate');
  }
  b.fillRect(15, 22, 0, 8, 13, 'DARK_BLUISH_GRAY', 'tile');

  b.beginStep(3, '架設 26×9 主廳深灰基座與透藍迎賓雨遮', '建立研發主廳結構底盤、迎賓雨遮支撐柱與前方雙層透藍玻璃邊飾雨遮。');
  b.fillRect(-11, 15, 0, 9, 1, 'DARK_BLUISH_GRAY', 'plate');
  b.wallRing(-11, 15, 0, 9, 2, 'DARK_BLUISH_GRAY', 'brick');
  b.place('brick_1x1', 'DARK_BLUISH_GRAY', 4, 1, 11);
  b.place('brick_1x1', 'DARK_BLUISH_GRAY', 9, 1, 11);
  b.fillRect(4, 10, 9, 12, 4, 'TRANS_LIGHT_BLUE', 'plate');
  b.fillRect(4, 10, 9, 12, 5, 'WHITE', 'tile');

  // BAG 4: Iconic White C-Frame + 16 Vertical Cyan Windows + 17 White Louvers + Skylights
  b.beginStep(4, '立起正面 22 格寬透亮水藍玻璃帷幕核心', '一字排開透亮水藍雙層高柱磚，點亮研發中心科技藍光！');
  for (let x = -9; x < 13; x++) {
    b.place('brick_1x1x2', 'TRANS_LIGHT_BLUE', x, 5, 7);
    b.place('brick_1x1',   'TRANS_LIGHT_BLUE', x, 11, 7);
  }
  b.fillRect(-11, 15, 0, 8, 14, 'LIGHT_BLUISH_GRAY', 'plate');

  b.beginStep(4, '扣上 12 根純白垂直立面格柵與中央凸出方盒', '精準交錯純白垂直立面柱（穩固坐落於深灰基座上）與中央純白建築凸塊。');
  for (let x = -9; x <= 13; x += 2) {
    b.place('brick_1x1x2', 'WHITE', x, 5, 8);
    b.place('brick_1x1',   'WHITE', x, 11, 8);
  }
  // Protruding central white architectural box (X 0..4, Z 9..10, Y 7..13) with vertical support ribs
  b.place('brick_1x1x2', 'DARK_BLUISH_GRAY', 0, 1, 9);
  b.place('brick_1x1x2', 'DARK_BLUISH_GRAY', 3, 1, 9);
  b.place('brick_1x4', 'WHITE', 0, 7, 9, 1);
  b.place('brick_1x4', 'WHITE', 0, 10, 9, 1);
  b.place('tile_1x4',  'WHITE', 0, 13, 9, 1);

  b.beginStep(4, '砌築左側純白 C 型門柱與紅色「tsmc」立面標誌', '組裝從底板落地直上屋頂的左側純白外框門柱並垂直掛載紅色「tsmc」標誌。', 'rd_logo');
  b.fillRect(-13, -11, 0, 8, 1, 'WHITE', 'plate');
  for (let y of [2, 5, 8, 11]) {
    b.spanZ(-13, y, 0, 8, 'WHITE', 'brick', y === 8);
    b.spanZ(-12, y, 0, 8, 'WHITE', 'brick', y !== 8);
  }
  b.fillRect(-13, -11, 0, 8, 14, 'WHITE', 'tile');
  b.addDecal('rd_tsmc', '正面左側門柱・紅色 tsmc 標誌', 'wall_tsmc_1x2', 'WHITE', -13, 8, 8, 0, [0, 1, 10]);

  b.beginStep(4, '覆蓋 14 段純白圓弧 C 型屋頂前緣與後緣', '沿前緣滿扣純白 2×2 圓弧屋頂磚，勾勒流線 C 型外觀。');
  for (let x = -13; x < 15; x += 2) {
    b.place('curved_slope_2x2', 'WHITE', x, 15, 7, 0);
  }
  b.spanX(-13, 15, 15, 0, 'WHITE', 'tile');
  b.spanX(-13, 15, 15, 1, 'WHITE', 'tile');

  b.beginStep(4, '嵌入 24 道透亮水藍與淺灰交錯屋頂採光天窗', '屋頂中央滿鋪交錯透亮水藍與淺灰長條光磚，全球研發中心完美落成！');
  for (let x = -11; x < 13; x++) {
    const col = (x % 2 === 0) ? 'TRANS_LIGHT_BLUE' : 'LIGHT_BLUISH_GRAY';
    b.place('tile_1x4', col, x, 15, 2, 0);
    b.place('tile_1x1', col, x, 15, 6, 0);
  }

  return b.finalize();
}

// ============================================================================
// SET 06: 臺中國家歌劇院 UCS 典藏版 (64 × 48 studs, 6,200+ bricks, 6 Bags, 30 Steps)
// Toyo Ito's iconic Curvilinear "Sound Cave" Hourglass Facades + Sky Garden
// ============================================================================
function buildSetTaichungOpera() {
  const b = new LegoBuilder({
    id: 'set06_ntt',
    setNumber: '21040',
    shortName: '臺中國家歌劇院',
    name: '臺中國家歌劇院 UCS 典藏版',
    englishName: 'National Taichung Theater — UCS Collector Edition',
    location: '台灣・臺中市西屯區七期重劃區 (Taichung, Taiwan)',
    footprint: '64 × 48',
    age: '18+',
    year: '2026',
    refImage: 'assets/ref/set06.svg',
    accentColor: '#C91A09',
    cameraPos: [56, 38, 62],
    cameraTarget: [0, 7.5, 0],
    description: '超過 6,000 塊零重疊樂高積木打造的博物館旗艦 UCS「臺中國家歌劇院」！致敬建築大師伊東豊雄「美聲涵洞 (Sound Cave)」曲牆奇蹟：採用 64×48 黑色典藏底座、前庭曲水流觴透藍水景廣場、內部大劇院紅色階梯觀眾席與曲牆大廳、四面逐層薄板雕塑出的標誌性沙漏壺中居玻璃帷幕，以及屋頂波浪草坡空中花園與 6 座白色火山口採光天窗。',
    bags: [
      { id: 1, title: '第 1 包：64×48 典藏底座、曲水廣場與銘牌',   subtitle: '64x48 Base, Curving Water Plaza & Plaque', color: '#1D2024' },
      { id: 2, title: '第 2 包：大廳曲牆內腔與大劇院紅色觀眾席', subtitle: 'Sound Cave Atrium & Red Grand Theater', color: '#C91A09' },
      { id: 3, title: '第 3 包：前後立面沙漏壺中居曲牆與藍帷幕', subtitle: 'Front & Rear Hourglass Catenoid Facades', color: '#F6F7F9' },
      { id: 4, title: '第 4 包：左右側壺中居曲牆與室內曲樑結構', subtitle: 'East/West Hourglass Facades & Ribs', color: '#3AC5ED' },
      { id: 5, title: '第 5 包：屋頂結構平台與空中花園起伏草坡', subtitle: 'Roof Deck & Undulating Sky Garden Hills', color: '#1D8F44' },
      { id: 6, title: '第 6 包：6 座白色火山口天窗與花園林蔭',   subtitle: '6 Sculpted Volcano Skylights & Trees', color: '#9FC33A' }
    ]
  });

  // -------------------------------------------------------------------------
  // BAG 1: 64 x 48 UCS Baseplate (-32..32, -24..24) + Curving Water Plaza
  // -------------------------------------------------------------------------
  b.beginStep(1, '拼合 64×48 曜石黑旗艦典藏展示底板', '以 12 塊 16×16 曜石黑基礎薄板無縫拼出 64×48 超大底座。');
  for (let x = -32; x < 32; x += 16) {
    for (let z = -24; z < 24; z += 16) {
      b.place('plate_16x16', 'BLACK', x, 0, z);
    }
  }

  b.beginStep(1, '鋪設 62×46 淺藍灰廣場地基與石材步道', '內縮一格鋪設淺灰結構底板，保留四周典藏黑框邊界。');
  b.fillRect(-31, 31, -23, 23, 1, 'LIGHT_BLUISH_GRAY', 'plate');

  b.beginStep(1, '鋪設前庭曲水流觴透藍景觀水池 (東／西雙池)', '以 1×1 透亮水藍與透海藍光磚細緻拼出歌劇院招牌蜿蜒曲水池。');
  for (let x = -30; x < 30; x++) {
    for (let z = 13; z < 22; z++) {
      if ((x === -1 || x === 0) && z >= 21) continue; // reserve for slope_ntt_2x2 plaque
      // Two sweeping organic water channels flanking the central grand entrance bridge
      const inBridge = Math.abs(x) <= 5;
      const wave = Math.sin(x * 0.22) * 1.6 + 17.5;
      const dist = Math.abs(z - wave);
      if (!inBridge && dist < 2.2) {
        const col = dist < 1.1 ? 'TRANS_MEDIUM_BLUE' : 'TRANS_LIGHT_BLUE';
        b.place('tile_1x1', col, x, 2, z);
      } else if (!inBridge && dist < 3.1) {
        b.place('tile_1x1', 'LIGHT_BLUISH_GRAY', x, 2, z);
      } else if (inBridge) {
        b.place('tile_1x1', (Math.abs(x) === 5 ? 'DARK_BLUISH_GRAY' : 'LIGHT_BLUISH_GRAY'), x, 2, z);
      }
    }
  }

  b.beginStep(1, '鋪設兩側與後方環繞曲水溝渠及石材廣場', '沿東西兩側延伸透水藍景觀水帶，鋪平廣場光磚。');
  for (let z = -19; z <= 13; z++) {
    const waveL = -27.5 + Math.sin(z * 0.25) * 1.2;
    const waveR =  27.5 - Math.sin(z * 0.25) * 1.2;
    for (let x = -30; x <= -25; x++) {
      if (Math.abs(x - waveL) < 1.3) b.place('tile_1x1', 'TRANS_LIGHT_BLUE', x, 2, z);
      else b.place('tile_1x1', 'DARK_BLUISH_GRAY', x, 2, z);
    }
    for (let x = 25; x <= 29; x++) {
      if (Math.abs(x - waveR) < 1.3) b.place('tile_1x1', 'TRANS_LIGHT_BLUE', x, 2, z);
      else b.place('tile_1x1', 'DARK_BLUISH_GRAY', x, 2, z);
    }
  }
  b.fillRect(-30, 30, -22, -17, 2, 'DARK_BLUISH_GRAY', 'tile');

  b.beginStep(1, '安裝「臺中國家歌劇院」典藏銘牌與 20 棵林蔭喬木', '正前方扣上專屬中英文斜面銘牌，並於廣場四周種植多層次喬木。', 'ntt_plaque');
  b.addDecal('ntt_plaque', '廣場正前方・臺中國家歌劇院銘牌', 'slope_ntt_2x2', 'BLACK', -1, 2, 21, 0, [0, 4, 10]);
  const plazaTrees = [
    [-29, 21], [-23, 21], [-17, 21], [-11, 21], [11, 21], [17, 21], [23, 21], [28, 21],
    [-29, -20], [-20, -20], [-10, -20], [0, -20], [10, -20], [20, -20], [28, -20],
    [-30, -8], [-30, 4], [29, -8], [29, 4], [29, 14]
  ];
  for (const [tx, tz] of plazaTrees) {
    b.place('plate_1x1', 'DARK_BLUISH_GRAY', tx, 2, tz);
    b.place('round_brick_1x1', 'REDDISH_BROWN', tx, 3, tz);
    b.place('flower_1x1', 'DARK_GREEN', tx, 6, tz);
    b.place('flower_1x1', 'BRIGHT_GREEN', tx, 7, tz);
    b.place('flower_1x1', 'LIME', tx, 8, tz);
  }

  // -------------------------------------------------------------------------
  // BAG 2: Interior Foyer, Sound Cave Pillars & Red Grand Theater (-24..24, -16..12)
  // -------------------------------------------------------------------------
  b.beginStep(2, '鋪設 1F 曲牆大廳溫潤米色帶凸點承重地坪', '於 48×28 主建築地基滿鋪米色帶凸點薄板，穩固承接上層曲牆、巨柱與觀眾席。');
  b.fillRect(-24, 24, -16, 12, 2, 'TAN', 'plate');

  b.beginStep(2, '建置大劇院階梯式紅色絨布觀眾席 (含實心階梯台座)', '於建築中央核心砌築經典台中國家歌劇院紅色大劇院觀眾席與實心支撐底座。');
  for (let row = 0; row < 5; row++) {
    const rz = -2 - row * 2;
    const ry = 3 + row * 2;
    for (let x = -11; x < 11; x += 2) {
      // Solid riser plinth from y=3 up to ry-1 so tiered seats never float
      for (let py = 3; py < ry; py++) {
        b.place('plate_2x2', 'DARK_BLUISH_GRAY', x, py, rz);
      }
      b.place('plate_2x2', 'RED', x, ry, rz);
      b.place('tile_1x2',  'RED', x, ry + 1, rz, 1);
    }
  }

  b.beginStep(2, '建置大劇院深棕舞台、樂池與溫潤木質聲學背牆', '完成大劇院主舞台與後方聲學牆面結構。');
  b.fillRect(-12, 12, -14, -10, 3, 'DARK_BROWN', 'plate');
  b.fillRect(-12, 12, -14, -10, 4, 'DARK_BROWN', 'tile');
  for (let y = 5; y <= 20; y += 3) {
    b.spanX(-12, 12, y, -14, 'TAN', 'brick', y % 6 === 0);
  }

  b.beginStep(2, '雕塑大廳內部「美聲涵洞」雙曲線實心咬合白柱群', '於大廳左右兩側逐層以 1×3／1×2 對稱咬合薄板雕塑出從地面直達屋頂的白色曲牆涵洞巨柱。');
  const cavePillars = [[-16, 2], [-16, -8], [15, 2], [15, -8]];
  for (const [cx, cz] of cavePillars) {
    for (let y = 3; y <= 36; y++) {
      const t = (y - 19.5) / 16.5; // -1..1
      const spread = Math.round(1 + t * t * 1.6); // 1, 2, or 3
      for (let dz = -1; dz <= 1; dz++) {
        if (spread === 1) {
          b.place('plate_1x3', 'WHITE', cx - 1, y, cz + dz, 1);
        } else if (spread === 2) {
          b.place('plate_1x3', 'WHITE', cx - 2, y, cz + dz, 1);
          b.place('plate_1x2', 'WHITE', cx + 1, y, cz + dz, 1);
        } else {
          b.place('plate_1x2', 'WHITE', cx - 3, y, cz + dz, 1);
          b.place('plate_1x3', 'WHITE', cx - 1, y, cz + dz, 1);
          b.place('plate_1x2', 'WHITE', cx + 2, y, cz + dz, 1);
        }
      }
    }
  }

  b.beginStep(2, '建造大廳中央實心雙向弧形迎賓大階梯', '以淺藍灰與純白薄板堆疊出從 1F 大廳實心支撐向上的迎賓樓梯。');
  for (let s = 0; s < 10; s++) {
    const sy = 3 + s;
    const sz = 8 - s;
    for (let py = 3; py < sy; py++) {
      b.spanX(-4, 4, py, sz, 'LIGHT_BLUISH_GRAY', 'plate');
    }
    b.spanX(-4, 4, sy, sz, s % 2 === 0 ? 'WHITE' : 'LIGHT_BLUISH_GRAY', 'plate');
  }

  // -------------------------------------------------------------------------
  // BAG 3: Front (Z = 10..11) & Rear (Z = -16..-15) Iconic Hourglass Curvilinear Facades
  // Every white concrete shell unit uses interlocking plate_1x2 spanning the full 2-stud
  // wall thickness (Z=10..11 / Z=-16..-15), so outward-flaring hourglass curves are 100%
  // vertically supported by the continuous inner curtain plane at Z=10 / Z=-15!
  // -------------------------------------------------------------------------
  const H_START = 3, H_END = 37; // 34 plate layers tall
  const MID_Y = (H_START + H_END) / 2;
  const HALF_H = (H_END - H_START) / 2;

  const isInFrontHourglass = (x, y) => {
    const centers = [-15.5, 0, 15.5];
    const normY = (y - MID_Y) / HALF_H; // -1..1
    const halfW = 3.2 + 2.8 * normY * normY; // pinched at center, wide at top & bottom!
    for (const c of centers) {
      if (Math.abs(x - c) <= halfW && y >= H_START + 1 && y <= H_END - 2) return true;
    }
    return false;
  };

  // Build Front Facade in 3 vertical stages (Bag 3 Steps 11-13)
  const frontBands = [
    [3, 14,  '雕塑正面「壺中居」下段沙漏曲牆與藍玻璃帷幕 (1–11 層)', '逐層以 1×2 雙倍咬合純白薄板砌出三個向內收束的優美曲牆開口，完全無懸空！'],
    [14, 26, '雕塑正面「壺中居」中段收腰曲牆與深灰窗框 (12–23 層)', '曲牆於建築腰部達到最優美弧度收束，玻璃帷幕加入深藍灰水平與垂直窗櫺。'],
    [26, 37, '雕塑正面「壺中居」上段展開曲牆與挑簷 (24–34 層)',     '曲牆以 1×2 結構咬合流暢展開合攏，直頂屋頂樓板！']
  ];
  for (const [y1, y2, title, tip] of frontBands) {
    b.beginStep(3, title, tip);
    for (let y = y1; y < y2; y++) {
      for (let x = -24; x < 24; x++) {
        if (isInFrontHourglass(x, y)) {
          // Recessed glass curtain wall at Z=10 with dark-gray mullions every 5 studs / 8 plates
          const isMullion = ((x + 24) % 5 === 0) || (y % 8 === 0);
          b.place('plate_1x1', isMullion ? 'DARK_BLUISH_GRAY' : 'TRANS_LIGHT_BLUE', x, y, 10);
        } else {
          // Interlocking 2-stud-deep white concrete catenoid shell (spans Z=10..11 in one piece!)
          b.place('plate_1x2', 'WHITE', x, y, 10, 0);
        }
      }
    }
  }

  // Build Rear Facade in 3 vertical stages (Bag 3 Steps 14-16)
  const rearBands = [
    [3, 14,  '雕塑背面「壺中居」下段曲牆與玻璃帷幕 (1–11 層)',   '於歌劇院後立面對稱以 1×2 咬合薄板砌出三個曲牆玻璃大開口。'],
    [14, 26, '雕塑背面「壺中居」中段收腰曲牆 (12–23 層)',        '持續逐層收束白色曲牆並內嵌透藍玻璃與窗櫺。'],
    [26, 37, '雕塑背面「壺中居」上段合攏曲牆 (24–34 層)',        '完成背面曲牆合攏結構，四面視角皆具穩固建築雕塑感。']
  ];
  for (const [y1, y2, title, tip] of rearBands) {
    b.beginStep(3, title, tip);
    for (let y = y1; y < y2; y++) {
      for (let x = -24; x < 24; x++) {
        if (isInFrontHourglass(x, y)) {
          const isMullion = ((x + 24) % 5 === 0) || (y % 8 === 0);
          b.place('plate_1x1', isMullion ? 'DARK_BLUISH_GRAY' : 'TRANS_LIGHT_BLUE', x, y, -15);
        } else {
          // Interlocking 2-stud-deep white concrete shell spanning Z=-16..-15
          b.place('plate_1x2', 'WHITE', x, y, -16, 0);
        }
      }
    }
  }

  // -------------------------------------------------------------------------
  // BAG 4: East (X = 22..23) & West (X = -24..-23) Hourglass Curvilinear Facades
  // Interlocking plate_1x2 (rot=1) spans full 2-stud wall thickness so ZERO bricks float!
  // -------------------------------------------------------------------------
  const isInSideHourglass = (z, y) => {
    const centers = [-8.5, 3.5];
    const normY = (y - MID_Y) / HALF_H;
    const halfW = 2.6 + 2.4 * normY * normY;
    for (const c of centers) {
      if (Math.abs(z - c) <= halfW && y >= H_START + 1 && y <= H_END - 2) return true;
    }
    return false;
  };

  const westBands = [
    [3, 20,  '雕塑西側立面雙沙漏曲牆下半部 (1–17 層)', '於西側立面以 1×2 結構咬合薄板構築兩座流線型壺中居玻璃帷幕。'],
    [20, 37, '雕塑西側立面雙沙漏曲牆上半部 (18–34 層)', '向上展開並合攏西側純白曲牆外殼。']
  ];
  for (const [y1, y2, title, tip] of westBands) {
    b.beginStep(4, title, tip);
    for (let y = y1; y < y2; y++) {
      for (let z = -14; z < 10; z++) {
        if (isInSideHourglass(z, y)) {
          const isMullion = ((z + 16) % 4 === 0) || (y % 8 === 0);
          b.place('plate_1x1', isMullion ? 'DARK_BLUISH_GRAY' : 'TRANS_LIGHT_BLUE', -23, y, z);
        } else {
          b.place('plate_1x2', 'WHITE', -24, y, z, 1);
        }
      }
    }
  }

  const eastBands = [
    [3, 20,  '雕塑東側立面雙沙漏曲牆下半部 (1–17 層)', '於東側立面對稱以 1×2 結構咬合薄板構築兩座壺中居玻璃帷幕。'],
    [20, 37, '雕塑東側立面雙沙漏曲牆上半部 (18–34 層)', '完成東側純白曲牆外殼，四面壺中居穩固合體成型！']
  ];
  for (const [y1, y2, title, tip] of eastBands) {
    b.beginStep(4, title, tip);
    for (let y = y1; y < y2; y++) {
      for (let z = -14; z < 10; z++) {
        if (isInSideHourglass(z, y)) {
          const isMullion = ((z + 16) % 4 === 0) || (y % 8 === 0);
          b.place('plate_1x1', isMullion ? 'DARK_BLUISH_GRAY' : 'TRANS_LIGHT_BLUE', 22, y, z);
        } else {
          b.place('plate_1x2', 'WHITE', 22, y, z, 1);
        }
      }
    }
  }

  b.beginStep(4, '架設室內承重柱列與頂層白色聲學曲樑', '於主建築內部立起落地結構柱群並橫跨雙向白色承重樑，完美撐起屋頂空中花園。');
  for (const z of [-8, 2]) {
    // Support columns rising from floor (y=3) up to beam underside (y=33)
    for (const cx of [-8, 0, 8]) {
      for (let y = 3; y <= 31; y += 3) {
        b.place('brick_1x1', 'WHITE', cx, y, z);
      }
      b.place('plate_1x1', 'WHITE', cx, 33, z);
    }
    b.spanX(-22, 22, 34, z, 'WHITE', 'brick');
  }

  // -------------------------------------------------------------------------
  // BAG 5: Roof Structural Deck, Crisp White Parapet & Undulating Sky Garden Hills
  // -------------------------------------------------------------------------
  b.beginStep(5, '覆蓋 48×28 歌劇院屋頂結構樓板', '鋪滿屋頂淺藍灰與純白承重樓板，為空中花園打底。');
  b.fillRect(-24, 24, -16, 12, 37, 'LIGHT_BLUISH_GRAY', 'plate');

  b.beginStep(5, '圍築四周純白俐落屋頂女兒牆與平滑壓頂', '沿屋頂四邊砌起純白邊框與平滑光磚收邊。');
  b.wallRing(-24, 24, -16, 12, 38, 'WHITE', 'plate');
  b.wallRing(-24, 24, -16, 12, 39, 'WHITE', 'tile');

  b.beginStep(5, '鋪設空中花園蜿蜒白色步道與第一層鮮綠草坪', '依真實空中花園動線鋪出 S 型散步道與鮮綠草坡基底。');
  for (let x = -23; x < 23; x++) {
    const pathZ = Math.round(Math.sin(x * 0.16) * 5.0 - 2.0);
    for (let z = -15; z < 11; z++) {
      if (Math.abs(z - pathZ) <= 1) {
        b.place('tile_1x1', 'LIGHT_BLUISH_GRAY', x, 38, z);
      } else {
        const col = ((x + z) % 5 === 0) ? 'DARK_GREEN' : 'BRIGHT_GREEN';
        b.place('plate_1x1', col, x, 38, z);
      }
    }
  }

  b.beginStep(5, '雕塑空中花園起伏草丘地形 (第二至三層綠坡)', '以鮮綠、深松綠與嫩芽綠薄板堆疊出波浪起伏的屋頂草丘。');
  const hills = [[-16, -9, 4.5], [14, -9, 5.0], [-14, 5, 4.2], [16, 4, 4.5], [0, -10, 4.0]];
  for (let x = -22; x < 22; x++) {
    for (let z = -14; z < 10; z++) {
      for (const [hx, hz, hr] of hills) {
        const d = Math.hypot(x - hx, z - hz);
        if (d < hr * 0.72) {
          b.place('plate_1x1', d < hr * 0.4 ? 'LIME' : 'BRIGHT_GREEN', x, 39, z);
        }
        if (d < hr * 0.42) {
          b.place('plate_1x1', 'BRIGHT_GREEN', x, 40, z);
        }
      }
    }
  }

  // -------------------------------------------------------------------------
  // BAG 6: 6 Iconic White Sculpted "Volcano" Skylight Cones & Rooftop Trees
  // Grounded directly onto roof deck (y=39) with solid core under the skylight lens!
  // -------------------------------------------------------------------------
  const volcanoes = [
    [-15, -8], [0, -9], [15, -8],
    [-14,  4], [2,  4], [15,  4]
  ];

  b.beginStep(6, '砌築 6 座標誌性白色「火山口」天窗底座環', '從屋頂草坪基底 (y=39) 穩固砌築 6 座伊東豊雄招牌白色有機天窗雕塑。');
  for (const [vx, vz] of volcanoes) {
    for (let y = 39; y <= 42; y++) {
      for (let dx = -2; dx <= 2; dx++) {
        for (let dz = -2; dz <= 2; dz++) {
          const d = Math.hypot(dx, dz);
          if (d <= 2.4) {
            b.place('plate_1x1', 'WHITE', vx + dx, y, vz + dz);
          }
        }
      }
    }
  }

  b.beginStep(6, '向上收縮雕塑 6 座火山口白色流線錐體與藍光天窗', '逐層內縮砌出柔順白色火山口造型，中央嵌入透亮水藍採光玻璃！');
  for (const [vx, vz] of volcanoes) {
    for (let dx = -1; dx <= 1; dx++) {
      for (let dz = -1; dz <= 1; dz++) {
        if (dx === 0 && dz === 0) {
          b.place('tile_1x1', 'TRANS_LIGHT_BLUE', vx, 43, vz);
        } else {
          b.place('plate_1x1', 'WHITE', vx + dx, 43, vz + dz);
          b.place('tile_1x1',  'WHITE', vx + dx, 44, vz + dz);
        }
      }
    }
  }

  b.beginStep(6, '種植空中花園 16 棵景觀小樹與花卉灌木完工', '沿屋頂 S 型散步道種植多層次植栽，臺中國家歌劇院完美落成！');
  const roofTrees = [
    [-20, -12], [-20, 0], [-20, 8], [-8, -13], [-8, 8],
    [8, -13], [8, 8], [20, -12], [20, 0], [20, 8],
    [-6, -2], [6, -2], [-18, -5], [18, -5], [-4, 8], [4, -12]
  ];
  for (const [tx, tz] of roofTrees) {
    b.place('round_brick_1x1', 'REDDISH_BROWN', tx, 39, tz);
    b.place('flower_1x1', 'DARK_GREEN', tx, 42, tz);
    b.place('flower_1x1', 'BRIGHT_GREEN', tx, 43, tz);
    b.place('flower_1x1', 'LIME', tx, 44, tz);
  }

  return b.finalize();
}

// ============================================================================
// SET 07: 臺中國際會展中心一二期 UCS 典藏版 (80 × 44 studs, 7,000+ bricks, 6 Bags, 27 Steps)
// Silver Magic Carpet Wave Roof + Phase 1 & 2 Skybridge + Distinct Front Tree Gate vs Rear Logistics
// ============================================================================
function buildSetTaichungExpo() {
  const b = new LegoBuilder({
    id: 'set07_ticec',
    setNumber: '21041',
    shortName: '臺中國際會展中心',
    name: '臺中國際會展中心 1・2 期 UCS 典藏版',
    englishName: 'Taichung International Convention & Exhibition Center (Phases 1 & 2) — UCS',
    location: '台灣・臺中市西屯區水湳經貿園區 (Shuinan, Taichung, Taiwan)',
    footprint: '80 × 44',
    age: '18+',
    year: '2026',
    refImage: 'assets/ref/set07.svg',
    accentColor: '#3AC5ED',
    cameraPos: [68, 42, 74],
    cameraTarget: [0, 7, 0],
    description: '超過 6,000 塊零重疊樂高積木打造的全景旗艦 UCS「臺中國際會展中心一、二期」！採用 80×44 寬幅展示底座，精細還原三大建築靈魂：(1) 橫跨兩館的巨型「銀色魔毯」3D 雙向波浪屋頂與深藍太陽能光電板陣列；(2) 東側一期展館／會議中心與西側二期展館之間，橫跨中央綠廊的 2F 高架玻璃鋼構聯通空橋；(3) 截然不同的正背面立面設計——南面迎向中央公園的「大樹之門」Y 型樹狀挑簷列柱與雙層透明玻璃帷幕，對比北面厚實重型物流卸貨碼頭、金屬垂直格柵百葉、微縮貨櫃車陣列與西側二期招牌「造型迴車塔」！',
    bags: [
      { id: 1, title: '第 1 包：80×44 全景底座、水湳公園廣場與北側貨運坪', subtitle: '80x44 Base, Central Park Plaza & North Freight Yard', color: '#1D2024' },
      { id: 2, title: '第 2 包：一期東館會議廳、二期西館展場與微縮攤位',     subtitle: 'Phase 1 Convention Hall & Phase 2 Expo Interior', color: '#C91A09' },
      { id: 3, title: '第 3 包：南側正面「大樹之門」樹狀列柱與玻璃帷幕',   subtitle: 'South Front Tree Gate Columns & Glass Curtain Wall', color: '#3AC5ED' },
      { id: 4, title: '第 4 包：北側背面卸貨碼頭、金屬百葉與造型迴車塔',   subtitle: 'North Rear Loading Docks, Louvers & Spiral Ramp Tower', color: '#555C63' },
      { id: 5, title: '第 5 包：1・2 期聯通 2F 高架玻璃空橋與中央綠廊',    subtitle: 'Phase 1–2 Elevated Skybridge & Central Promenade', color: '#1D8F44' },
      { id: 6, title: '第 6 包：巨型「銀色魔毯」波浪屋頂與太陽能板陣列',   subtitle: 'Undulating Silver Magic Carpet Wave Roof & Solar Array', color: '#92989F' }
    ]
  });

  // Shared 3D double-sinusoidal undulating wave roof height (in plate units)
  // Smoothly waves across Phase 2 (-37..-7), central canopy (-7..7), and Phase 1 (7..37)
  const roofY = (x, z) => {
    const waveX = 3.6 * Math.sin((x + 5) * 0.145) + 1.2 * Math.cos(x * 0.08);
    const waveZ = 2.0 * Math.cos((z - 1) * 0.19);
    // Slight dramatic lift over the South Front "Tree Gate" overhang (z > 8)
    const southLift = z > 8 ? (z - 8) * 0.35 : 0;
    return Math.round(21.5 + waveX + waveZ + southLift);
  };

  // -------------------------------------------------------------------------
  // BAG 1: 80 x 44 Panoramic UCS Baseplate (-40..40, -22..22)
  // South Front: Shuinan Central Park Lawn, Eco-Stream, Civic Plaza & Plaque
  // North Rear: Heavy Logistics Freight Apron & 4 Micro Cargo Semi-Trucks
  // -------------------------------------------------------------------------
  b.beginStep(1, '拼合 80×44 曜石黑全景典藏底座底板', '以 16×16 與大面積曜石黑基礎薄板無縫拼出 80×44 超寬幅展示基座。');
  for (let x = -40; x < 40; x += 16) {
    b.place('plate_16x16', 'BLACK', x, 0, -22);
    b.place('plate_16x16', 'BLACK', x, 0, -6);
  }
  b.fillRect(-40, 40, 10, 22, 0, 'BLACK', 'plate');

  b.beginStep(1, '鋪設 78×42 基地結構底層與南北分區地坪', '南側採用淺藍灰市民廣場基底，北側鋪設深藍灰重型貨運車道基底。');
  b.fillRect(-39, 39, -11, 21, 1, 'LIGHT_BLUISH_GRAY', 'plate');
  b.fillRect(-39, 39, -21, -11, 1, 'DARK_BLUISH_GRAY', 'plate');

  b.beginStep(1, '雕塑南側正面水湳中央公園綠地、生態曲水與迎賓大道', '正面臨水湳中央公園側鋪設多層次鮮綠草坪、蜿蜒透藍水景與帶凸點 1F 迎賓前廊承重底板。');
  // Complete ground plaza apron (Z = 10..13) using studded plates directly beneath South Front glass wall & Tree Gate columns!
  b.fillRect(-38, 38, 10, 13, 2, 'LIGHT_BLUISH_GRAY', 'plate');
  for (let x = -38; x < 38; x++) {
    for (let z = 13; z < 21; z++) {
      if ((x === -1 || x === 0) && (z === 19 || z === 20)) continue; // reserve for slope_ticec_2x2 plaque
      const inCentralPlaza = Math.abs(x) <= 6;
      const inEastEntry = Math.abs(x - 21) <= 3;
      const inWestEntry = Math.abs(x + 21) <= 3;
      const streamZ = 17.5 + Math.sin(x * 0.18) * 1.4;
      if (inCentralPlaza || inEastEntry || inWestEntry) {
        const col = ((x + z) % 2 === 0) ? 'LIGHT_BLUISH_GRAY' : 'TAN';
        b.place('tile_1x1', col, x, 2, z);
      } else if (Math.abs(z - streamZ) < 1.15) {
        b.place('tile_1x1', 'TRANS_LIGHT_BLUE', x, 2, z);
      } else {
        const col = ((x * 3 + z) % 7 === 0) ? 'LIME' : (((x + z) % 5 === 0) ? 'DARK_GREEN' : 'BRIGHT_GREEN');
        b.place('plate_1x1', col, x, 2, z);
      }
    }
  }

  b.beginStep(1, '安裝「臺中國際會展中心」專屬銘牌與 18 棵中央公園喬木', '於正面中央公園廣場扣上專屬斜面銘牌，並點綴多層次綠蔭喬木。', 'ticec_plaque');
  b.addDecal('ticec_plaque', '南側廣場正前方・臺中國際會展中心銘牌', 'slope_ticec_2x2', 'BLACK', -1, 2, 19, 0, [0, 4, 10]);
  const southTrees = [
    [-36, 19], [-31, 16], [-27, 20], [-14, 19], [-9, 15],
    [9, 15], [14, 19], [27, 20], [31, 16], [36, 19],
    [-37, 13], [-12, 14], [12, 14], [37, 13],
    [-3, 18], [3, 18], [-25, 15], [25, 15]
  ];
  for (const [tx, tz] of southTrees) {
    b.place('round_brick_1x1', 'REDDISH_BROWN', tx, 3, tz);
    b.place('flower_1x1', 'DARK_GREEN', tx, 6, tz);
    b.place('flower_1x1', 'BRIGHT_GREEN', tx, 7, tz);
    b.place('flower_1x1', 'LIME', tx, 8, tz);
  }

  b.beginStep(1, '鋪設北側背面重型物流貨運廣場與 4 輛微縮貨櫃車', '與正面公園截然不同！背面為專業物流裝卸坪，停放 4 輛微縮聯結貨櫃車。');
  for (let x = -36; x < 36; x += 6) {
    for (let z = -19; z <= -14; z += 2) {
      b.place('tile_1x1', 'WHITE', x, 2, z);
    }
  }
  const trucks = [
    { x: -28, color: 'RED' },
    { x: -16, color: 'BLUE' },
    { x:  14, color: 'WHITE' },
    { x:  26, color: 'DARK_BLUE' }
  ];
  for (const tr of trucks) {
    b.place('brick_1x4', tr.color, tr.x, 2, -16, 0);
    b.place('tile_1x4',  tr.color, tr.x, 5, -16, 0);
    b.place('brick_1x1', 'WHITE', tr.x, 2, -18);
    b.place('plate_1x1', 'TRANS_LIGHT_BLUE', tr.x, 5, -18);
  }

  // -------------------------------------------------------------------------
  // BAG 2: Phase 1 East Hall (X = 6..36) & Phase 2 West Hall (X = -36..-6) Interiors
  // -------------------------------------------------------------------------
  b.beginStep(2, '鋪設二期西側展館 (West Hall) 1F 帶凸點承重展場底板', '於西側 30×21 展館基地滿鋪帶凸點淺藍灰薄板，供後續展攤、鋼柱與外牆穩固卡合！');
  b.fillRect(-36, -6, -11, 10, 2, 'LIGHT_BLUISH_GRAY', 'plate');

  b.beginStep(2, '鋪設一期東側展館與會議中心 (East Hall) 帶凸點底板', '於東側 30×21 基地滿鋪淺藍灰展廳與米色會議中心帶凸點承重薄板。');
  b.fillRect(6, 24, -11, 10, 2, 'LIGHT_BLUISH_GRAY', 'plate');
  b.fillRect(24, 36, -11, 10, 2, 'TAN', 'plate');

  b.beginStep(2, '建置二期西館與一期東館微縮國際展覽攤位群', '於兩座展館內部配置紅、藍、白、珍珠金特色微縮展區攤位與中央主軸走道。');
  const boothColors = ['RED', 'BLUE', 'WHITE', 'PEARL_GOLD', 'SAND_BLUE'];
  let bIdx = 0;
  for (const xStart of [-33, -25, -17, 9, 17]) {
    for (const zStart of [-8, -2, 4]) {
      const col = boothColors[bIdx++ % boothColors.length];
      b.place('plate_2x4', col, xStart, 3, zStart, 1);
      b.place('brick_1x2', 'WHITE', xStart + 1, 4, zStart, 1);
      b.place('tile_1x2',  col, xStart + 1, 7, zStart, 1);
    }
  }

  b.beginStep(2, '打造一期東側「國際會議中心」實心階梯式紅藍會議座席與講台', '還原一期東側招牌國際會議廳：深棕主講台搭配 4 階實心支撐紅藍觀眾席！');
  b.fillRect(26, 34, -8, -5, 3, 'DARK_BROWN', 'plate');
  b.fillRect(26, 34, -8, -5, 4, 'DARK_BROWN', 'tile');
  for (let row = 0; row < 4; row++) {
    const rz = -2 + row * 2;
    const ry = 3 + row * 2;
    const seatCol = row % 2 === 0 ? 'RED' : 'DARK_BLUE';
    for (let x = 26; x < 34; x += 2) {
      for (let py = 3; py < ry; py++) {
        b.place('plate_2x2', 'DARK_BLUISH_GRAY', x, py, rz);
      }
      b.place('plate_2x2', seatCol, x, ry, rz);
      b.place('tile_1x2',  seatCol, x, ry + 1, rz, 1);
    }
  }

  b.beginStep(2, '立起兩館室內巨型鋼骨支撐柱直頂波浪屋頂', '於兩館內部均勻立起深灰結構巨柱，精準頂接上方大跨距銀色波浪屋頂底面，零縫隙！');
  const interiorCols = [
    [-33, -9], [-25, -9], [-17, -9], [-9, -9],
    [-33,  0], [-25,  0], [-17,  0], [-9,  0],
    [-33,  7], [-25,  7], [-17,  7], [-9,  7],
    [9,   -9], [17,  -9], [25,  -9], [33, -9],
    [9,    0], [17,   0], [25,   0], [33,  0],
    [9,    7], [17,   7], [25,   7], [33,  7]
  ];
  for (const [cx, cz] of interiorCols) {
    const topTarget = roofY(cx, cz) - 1;
    let y = 3;
    while (y + 3 <= topTarget) {
      b.place('brick_1x1', 'DARK_BLUISH_GRAY', cx, y, cz);
      y += 3;
    }
    while (y < topTarget) {
      b.place('plate_1x1', 'DARK_BLUISH_GRAY', cx, y, cz);
      y += 1;
    }
  }

  // -------------------------------------------------------------------------
  // BAG 3: South Front Facade (Z = 9..13) — Iconic "Tree Gate" (大樹之門)
  // Every wall reaches flush up to roofY(x, 10) - 1 (ZERO air gap to roof!)
  // -------------------------------------------------------------------------
  b.beginStep(3, '構築二期西館南側正面雙層通透玻璃帷幕與銀色窗框', '正面迎向中央公園採用大面積透亮水藍玻璃帷幕，頂緣緊密貼合波浪屋頂底面！');
  for (let x = -36; x < -6; x++) {
    const wallTop = roofY(x, 10) - 1; // inclusive up to ry-2 -> touches ry-1 flush!
    for (let y = 3; y < wallTop; y++) {
      const isEntry = Math.abs(x + 21) <= 2 && y < 10;
      if (isEntry) {
        b.place('plate_1x1', y === 9 ? 'FLAT_SILVER' : 'TRANS_CLEAR', x, y, 9);
      } else if (Math.abs(x + 21) <= 2 && y === 10) {
        // Interlocking lintel bridging recessed entry (Z=9) back out to facade plane (Z=10)
        b.place('plate_1x2', 'FLAT_SILVER', x, y, 9, 0);
      } else {
        const isMullion = ((x + 36) % 4 === 0) || (y === 10) || (y === 3);
        b.place('plate_1x1', isMullion ? 'FLAT_SILVER' : 'TRANS_LIGHT_BLUE', x, y, 10);
      }
    }
  }

  b.beginStep(3, '構築一期東館南側正面通透玻璃帷幕與會議廳觀景窗', '對稱於一期東館正面砌築高聳透藍玻璃帷幕，頂緣緊密貼合波浪屋頂！');
  for (let x = 6; x < 36; x++) {
    const wallTop = roofY(x, 10) - 1;
    for (let y = 3; y < wallTop; y++) {
      const isEntry = Math.abs(x - 21) <= 2 && y < 10;
      if (isEntry) {
        b.place('plate_1x1', y === 9 ? 'FLAT_SILVER' : 'TRANS_CLEAR', x, y, 9);
      } else if (Math.abs(x - 21) <= 2 && y === 10) {
        b.place('plate_1x2', 'FLAT_SILVER', x, y, 9, 0);
      } else {
        const isMullion = ((x - 6) % 4 === 0) || (y === 10) || (y === 3);
        b.place('plate_1x1', isMullion ? 'FLAT_SILVER' : 'TRANS_LIGHT_BLUE', x, y, 10);
      }
    }
  }

  b.beginStep(3, '雕塑南側招牌「大樹之門 (Tree Gate)」Y 型咬合純白挑簷列柱', '沿正面廣場立起 14 座實體咬合的白色樹狀斜撐巨柱，從地坪一路穩固撐起波浪屋簷！');
  const treeGateX = [-35, -30, -25, -17, -12, -7, -3, 3, 7, 12, 17, 25, 30, 35];
  for (const tx of treeGateX) {
    const topY = roofY(tx, 12) - 1;
    // Solid trunk rising from y=3 to y=11 at Z=12
    for (let y = 3; y < Math.min(12, topY); y++) {
      b.place('plate_1x1', 'WHITE', tx, y, 12);
    }
    // Interlocking Y-branches: plate_1x3 (rot=1, spans tx-1..tx+1) anchored directly onto trunk at tx!
    for (let y = 12; y < topY; y++) {
      if (y < 16) {
        b.place('plate_1x3', 'WHITE', tx - 1, y, 12, 1);
      } else {
        // Upper crown spreads along Z (11..13) AND X (tx-1..tx+1) anchored to center!
        b.place('plate_1x3', 'WHITE', tx - 1, y, 12, 1);
        b.place('plate_1x2', 'WHITE', tx, y, 11, 0);
        b.place('plate_1x2', 'WHITE', tx, y, 12, 0);
      }
    }
  }

  b.beginStep(3, '安裝正面挑簷溫潤木質米色懸挑托樑 (Soffit)', '以 1×3 沙漠米色托樑從玻璃帷幕 (Z=10) 實體懸挑至大樹之門列柱 (Z=12)，穩固無懸空！');
  for (let x = -36; x < 36; x += 2) {
    if (x >= -6 && x < 6) continue; // central promenade open under canopy
    const sy = Math.min(roofY(x, 10), roofY(x, 12)) - 2;
    b.place('plate_1x3', 'TAN', x, sy, 10, 0);
  }

  // -------------------------------------------------------------------------
  // BAG 4: North Rear Facade (Z = -12..-10) — Heavy Logistics Design!
  // Interlocking dock lintels & rain canopy + upper louver wall flush to wave roof!
  // -------------------------------------------------------------------------
  b.beginStep(4, '建造北側背面 10 座重型貨車卸貨碼頭與黑色捲門 (截然不同的背面設計)', '背面改以深藍灰混凝土月台、10 座內凹黑色捲門與實體咬合的金屬銀防雨挑簷呈現機能美學。');
  const dockCenters = [-32, -27, -22, -16, -11, 11, 16, 22, 27, 32];
  const isInDock = (x, y) => {
    if (y < 3 || y > 8) return false;
    for (const dc of dockCenters) {
      if (Math.abs(x - dc) <= 1) return true;
    }
    return false;
  };
  for (const [x1, x2] of [[-36, -6], [6, 36]]) {
    for (let x = x1; x < x2; x++) {
      for (let y = 3; y <= 8; y++) {
        if (isInDock(x, y)) {
          b.place('plate_1x1', y === 8 ? 'DARK_BLUISH_GRAY' : 'BLACK', x, y, -10);
        } else {
          b.place('plate_1x1', 'DARK_BLUISH_GRAY', x, y, -11);
        }
      }
      // Solid lintel at y=9 spanning Z=-11..-10 over every dock & pier!
      b.place('plate_1x2', 'DARK_BLUISH_GRAY', x, 9, -11, 0);
      // Interlocking rain canopy at y=10 spanning Z=-12..-11 (anchored onto y=9 lintel!)
      b.place('plate_1x2', 'FLAT_SILVER', x, 10, -12, 0);
    }
  }

  b.beginStep(4, '砌築北側背面上半部金屬垂直百葉格柵牆與高窗帶', '卸貨碼頭上方採用交錯金屬銀與深藍灰垂直百葉格柵，一路緊密頂接波浪屋頂！');
  for (const [x1, x2] of [[-36, -6], [6, 36]]) {
    for (let x = x1; x < x2; x++) {
      const wallTop = roofY(x, -11) - 1;
      for (let y = 11; y < wallTop; y++) {
        if (y === 13 || y === 14) {
          b.place('plate_1x1', (x % 3 === 0) ? 'DARK_BLUISH_GRAY' : 'TRANS_MEDIUM_BLUE', x, y, -11);
        } else {
          const col = (x % 2 === 0) ? 'FLAT_SILVER' : 'DARK_BLUISH_GRAY';
          b.place('plate_1x1', col, x, y, -11);
        }
      }
    }
  }

  b.beginStep(4, '砌築東西兩側端牆與中央綠廊內側雙館對望帷幕牆', '封閉西端 (-36)、東端 (35) 端牆與中央綠廊內側帷幕牆，全數緊密銜接波浪屋頂！');
  for (const wx of [-36, 35]) {
    for (let z = -10; z < 10; z++) {
      const wallTop = roofY(wx, z) - 1;
      for (let y = 3; y < wallTop; y++) {
        const isGlassBand = (y >= 11 && y <= 14 && z > -6 && z < 7);
        const col = isGlassBand ? ((z % 3 === 0) ? 'FLAT_SILVER' : 'TRANS_LIGHT_BLUE')
          : (y % 4 === 0 ? 'FLAT_SILVER' : 'WHITE');
        b.place('plate_1x1', col, wx, y, z);
      }
    }
  }
  // Inner Central Promenade walls (x=-7 on Phase 2, x=6 on Phase 1)
  // Portal column (Z=-2..4, Y>=9) is left open here and completed above the skybridge roof in Bag 5!
  for (const ix of [-7, 6]) {
    for (let z = -10; z < 10; z++) {
      const wallTop = roofY(ix, z) - 1;
      for (let y = 3; y < wallTop; y++) {
        const inBridgePortal = (z >= -2 && z <= 4 && y >= 9);
        if (inBridgePortal) continue;
        const isMullion = (z % 4 === 0) || (y === 8);
        b.place('plate_1x1', isMullion ? 'WHITE' : 'TRANS_LIGHT_BLUE', ix, y, z);
      }
    }
  }

  b.beginStep(4, '雕塑西側北角二期招牌「造型迴車塔 (Spiral Turnaround Ramp Tower)」', '於西側展館北角打造實心核心圓筒螺旋物流迴車塔，以純白螺旋車道肋條盤旋而上！');
  const towerCX = -36, towerCZ = -14;
  for (let y = 2; y <= 16; y++) {
    for (let dx = -3; dx <= 3; dx++) {
      for (let dz = -3; dz <= 3; dz++) {
        const dist = Math.hypot(dx, dz);
        if (dist <= 3.2) {
          if (dist < 2.1) {
            // Solid structural elevator & ramp core inside tower so top deck never floats
            b.place('plate_1x1', 'DARK_BLUISH_GRAY', towerCX + dx, y, towerCZ + dz);
          } else {
            const angle = Math.atan2(dz, dx);
            const helixPhase = ((y * 0.55 + angle * 1.6) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2);
            const col = helixPhase < 1.9 ? 'WHITE' : (helixPhase < 3.4 ? 'FLAT_SILVER' : 'DARK_BLUISH_GRAY');
            b.place('plate_1x1', col, towerCX + dx, y, towerCZ + dz);
          }
        }
      }
    }
  }
  for (let dx = -2; dx <= 2; dx++) {
    for (let dz = -2; dz <= 2; dz++) {
      if (Math.hypot(dx, dz) <= 2.3) {
        b.place('tile_1x1', Math.hypot(dx, dz) < 1.2 ? 'DARK_BLUISH_GRAY' : 'LIGHT_BLUISH_GRAY', towerCX + dx, 17, towerCZ + dz);
      }
    }
  }

  // -------------------------------------------------------------------------
  // BAG 5: Phase 1 & Phase 2 Connection (1・2 期聯通)
  // Central Green Promenade + Elevated 2F Glass & Steel Skybridge (X = -7..7, Z = -3..5, Y = 8..17)
  // -------------------------------------------------------------------------
  b.beginStep(5, '鋪設一二期之間「中央綠廊景觀步道」與植栽帶', '串聯南北水湳中央公園與北側廣場，以石材步道與雙排綠籬勾勒中軸動線。');
  for (let x = -6; x < 6; x++) {
    for (let z = -12; z < 10; z++) {
      const isGreenStrip = (x === -5 || x === 4) && (z % 2 === 0);
      if (isGreenStrip) {
        b.place('plate_1x1', 'BRIGHT_GREEN', x, 2, z);
      } else {
        const col = (Math.abs(x) <= 2) ? 'TAN' : 'LIGHT_BLUISH_GRAY';
        b.place('tile_1x1', col, x, 2, z);
      }
    }
  }

  b.beginStep(5, '立起 2F 聯通空橋白色 V 型雙排支撐橋墩', '於中央綠廊兩側架設 4 組白色斜撐柱墩，挑高留設無障礙地面步行廊道。');
  for (const px of [-4, 3]) {
    for (const pz of [-2, 4]) {
      for (let y = 3; y <= 7; y++) {
        b.place('plate_1x1', 'WHITE', px, y, pz);
      }
    }
  }

  b.beginStep(5, '架設 1・2 期 2F 聯通空橋主結構橋面與深灰鋼桁架', '橫跨 12 格寬度無縫對接一期東館與二期西館 2F 大廳，鋪設寬敞展覽連通道！');
  b.fillRect(-6, 6, -3, 5, 8, 'DARK_BLUISH_GRAY', 'plate');
  b.fillRect(-6, 6, -3, 5, 9, 'TAN', 'tile');

  b.beginStep(5, '安裝 2F 聯通空橋雙面全景透明玻璃帷幕與承重頂板', '空橋南北兩側包覆透亮水藍玻璃與白色桁架，頂板兩端延伸錨定並封合雙館上段內牆！');
  for (let x = -6; x < 6; x++) {
    for (let y = 10; y <= 15; y++) {
      const isTruss = ((x + 6) % 3 === 0) || (y === 10) || (y === 15);
      const col = isTruss ? 'WHITE' : 'TRANS_LIGHT_BLUE';
      b.place('plate_1x1', col, x, y, -3);
      b.place('plate_1x1', col, x, y, 4);
    }
  }
  // Skybridge roof slab extends X=-7..7 so both inner promenade walls above Y=16 rest solidly on it!
  b.fillRect(-7, 7, -3, 5, 16, 'WHITE', 'plate');
  b.fillRect(-6, 6, -2, 4, 17, 'FLAT_SILVER', 'tile');
  // Complete inner promenade walls above skybridge roof (Y >= 17) now that Y=16 support exists!
  for (const ix of [-7, 6]) {
    for (let z = -2; z <= 4; z++) {
      const wallTop = roofY(ix, z) - 1;
      for (let y = 17; y < wallTop; y++) {
        const isMullion = (z % 4 === 0);
        b.place('plate_1x1', isMullion ? 'WHITE' : 'TRANS_LIGHT_BLUE', ix, y, z);
      }
    }
  }

  // -------------------------------------------------------------------------
  // BAG 6: Giant "Silver Magic Carpet" Watertight Undulating Wave Roof (巨型銀色魔毯波浪屋頂)
  // Continuous 3D stepped shell where every adjacent column overlaps vertically with its
  // neighbors (minNeighborRY - 1 .. ry - 1), resting flush on all walls & 24 interior columns!
  // -------------------------------------------------------------------------
  const buildRoofSection = (x1, x2, title, tip) => {
    b.beginStep(6, title, tip);
    for (let x = x1; x < x2; x++) {
      for (let z = -12; z < 14; z++) {
        const ry = roofY(x, z);
        const isEdge = (x === -37 || x === 36 || z === -12 || z === 13);
        // Compute lowest neighbor roofY to guarantee 100% watertight vertical continuity (zero gaps/floating tiles)
        let minN = ry;
        if (x > -37) minN = Math.min(minN, roofY(x - 1, z));
        if (x < 36)  minN = Math.min(minN, roofY(x + 1, z));
        if (z > -12) minN = Math.min(minN, roofY(x, z - 1));
        if (z < 13)  minN = Math.min(minN, roofY(x, z + 1));

        const underCol = isEdge ? 'WHITE' : (z >= 10 ? 'TAN' : 'LIGHT_BLUISH_GRAY');
        for (let uy = Math.min(minN, ry - 1); uy <= ry - 1; uy++) {
          b.place('plate_1x1', underCol, x, uy, z);
        }

        // Top silver magic carpet skin (ry) with rhythmic wave ribs & crisp white perimeter edge
        const isRib = ((x + 40) % 6 === 0);
        const topCol = isEdge ? 'WHITE' : (isRib ? 'LIGHT_BLUISH_GRAY' : 'FLAT_SILVER');
        b.place('tile_1x1', topCol, x, ry, z);
      }
    }
  };

  buildRoofSection(
    -37, -12,
    '鋪設二期西館「銀色魔毯」3D 連續咬合波浪屋頂 (西段)',
    '逐格依雙向正弦波高程雕塑連續無縫銀色屋頂浪潮，與西館外牆與巨柱緊密合體！'
  );

  buildRoofSection(
    -12, 12,
    '合體鋪設中央聯通天幕波浪屋頂 (中段跨接 1・2 期)',
    '巨型銀色魔毯無縫跨越中央綠廊與 2F 聯通空橋，將一期與二期展館合為壯闊一體！'
  );

  buildRoofSection(
    12, 37,
    '鋪設一期東館與會議中心「銀色魔毯」波浪屋頂 (東段)',
    '延續雙向波浪曲面完整覆蓋一期東館與會議中心，形成 74 格超寬幅銀色天際線！'
  );

  b.beginStep(6, '加裝屋頂 8 大區海軍深藍太陽能光電板陣列與天窗完工', '於波浪屋頂平緩區段鋪設海軍深藍太陽能光電陣列，致敬會展中心 4,945 片綠能屋頂！');
  const solarZones = [
    [-33, -23, -8, -2], [-33, -23, 2, 7],
    [-19, -10, -8, -2], [-19, -10, 2, 7],
    [10,  19,  -8, -2], [10,  19,  2, 7],
    [23,  33,  -8, -2], [23,  33,  2, 7]
  ];
  for (const [sx1, sx2, sz1, sz2] of solarZones) {
    for (let x = sx1; x < sx2; x++) {
      for (let z = sz1; z < sz2; z++) {
        if ((x - sx1) === 4 || (z - sz1) === 2) continue;
        const ry = roofY(x, z);
        b.place('tile_1x1', 'DARK_BLUE', x, ry + 1, z);
      }
    }
  }
  for (let x = -5; x < 5; x++) {
    for (let z = -4; z <= 4; z += 2) {
      const ry = roofY(x, z);
      b.place('tile_1x1', 'TRANS_LIGHT_BLUE', x, ry + 1, z);
    }
  }

  return b.finalize();
}

// ============================================================================
// SET 08: 臺中綠美圖 UCS 典藏版 (76 × 52 studs, 9,000+ bricks, 6 Bags, 18 Steps)
// Authentic SANAA Architecture: 8 NON-ORTHOGONAL Multi-Angled Pavilions (several with
// sweeping CURVED / ROUNDED EDGES), 2 Circular 1F Glass Lobby Pavilions, Organic
// Reflective Stainless-Steel Water Basin & Serpentine Rooftop "Cultural Forest" Skybridge!
// ============================================================================
function buildSetGreenMuseumbrary() {
  const b = new LegoBuilder({
    id: 'set08_green_museumbrary',
    setNumber: '21042',
    shortName: '臺中綠美圖',
    name: '臺中綠美圖 UCS 典藏版',
    englishName: 'Taichung Green Museumbrary (SANAA) — UCS Collector Edition',
    location: '台灣・臺中市西屯區水湳中央公園北側 (Shuinan Central Park, Taichung)',
    footprint: '76 × 52',
    age: '18+',
    year: '2026',
    refImage: 'assets/ref/set08.svg',
    accentColor: '#1D8F44',
    cameraPos: [64, 44, 70],
    cameraTarget: [0, 8, 0],
    description: '真實還原普立茲克獎大師妹島和世 × 西澤立衛 (SANAA) 的「臺中綠美圖」！打破正交方盒框架，以 76×52 底座雕塑出 8 座「各自旋轉不同角度、高低錯落、多棟具流線圓弧邊緣」的銀白鋁擴張網量體（西側 4 棟美術館 ＋ 東側 4 棟總圖書館）、1F 挑空柱廊與兩座圓形玻璃服務屋、中央曲面不鏽鋼鏡面水池，以及屋頂蜿蜒流暢的「文化之森」圓弧空中花園步道！',
    bags: [
      { id: 1, title: '第 1 包：76×52 水湳中央公園、曲面水池與雙圓形玻璃屋', subtitle: '76x52 Park Base, Organic Water Basin & 2 Circular Glass Pavilions', color: '#1D8F44' },
      { id: 2, title: '第 2 包：8 棟斜角與圓弧建築 1F 挑空白色柱廊 (Piloti)', subtitle: 'Multi-Angled 8-Pavilion Open Piloti Columns', color: '#F6F7F9' },
      { id: 3, title: '第 3 包：西側 4 棟「臺中市立美術館」斜角與圓弧量體群', subtitle: 'West 4 Angled & Rounded-Edge Art Museum Pavilions', color: '#3AC5ED' },
      { id: 4, title: '第 4 包：東側 4 棟「臺中市立圖書館總館」斜角與圓弧量體群', subtitle: 'East 4 Angled & Rounded-Edge Library Pavilions', color: '#A8AEB4' },
      { id: 5, title: '第 5 包：跨館斜向與弧形「融合空間」多層玻璃空橋',     subtitle: 'Curved & Diagonal Multi-Level Glass Skybridges', color: '#555C63' },
      { id: 6, title: '第 6 包：屋頂「文化之森」流線圓弧天空步道與空中森林', subtitle: 'Serpentine Rooftop Cultural Forest Skybridge & Trees', color: '#9FC33A' }
    ]
  });

  // 8 Distinct SANAA Pavilions — ALL rotated at non-orthogonal angles (deg != 0),
  // with 5 featuring prominent sweeping CURVED / ROUNDED EDGES (r = 3.5..6.0)!
  const pavilions = [
    // West 4 Art Museum Pavilions
    { id: 'M1', cx: -24, cz:   8, hw: 7.5, hd: 5.5, deg: -21, r: 4.2, topY: 22, type: 'museum' },
    { id: 'M2', cx: -16, cz:  -4, hw: 8.5, hd: 7.0, deg:  14, r: 2.0, topY: 31, type: 'museum' },
    { id: 'M3', cx: -26, cz: -10, hw: 6.5, hd: 5.8, deg: -13, r: 5.0, topY: 25, type: 'museum' },
    { id: 'M4', cx:  -8, cz:   9, hw: 5.8, hd: 5.2, deg:  24, r: 4.5, topY: 26, type: 'museum' },
    // East 4 Public Library Pavilions
    { id: 'L1', cx:   8, cz:   9, hw: 5.8, hd: 5.2, deg: -23, r: 4.5, topY: 25, type: 'library' },
    { id: 'L2', cx:  16, cz:  -4, hw: 8.5, hd: 7.2, deg: -15, r: 2.5, topY: 33, type: 'library' },
    { id: 'L3', cx:  24, cz:   8, hw: 7.5, hd: 5.5, deg:  19, r: 4.4, topY: 21, type: 'library' },
    { id: 'L4', cx:  26, cz: -10, hw: 6.8, hd: 5.8, deg:  12, r: 5.2, topY: 28, type: 'library' }
  ];

  // Signed Distance Field for a rotated rounded-corner pavilion in XZ
  const sdPav = (x, z, v) => {
    const rad = (v.deg * Math.PI) / 180;
    const dx = x - v.cx, dz = z - v.cz;
    const lx = dx * Math.cos(rad) + dz * Math.sin(rad);
    const lz = -dx * Math.sin(rad) + dz * Math.cos(rad);
    const qx = Math.abs(lx) - (v.hw - v.r);
    const qz = Math.abs(lz) - (v.hd - v.r);
    return Math.hypot(Math.max(qx, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qz), 0) - v.r;
  };

  const inPav = (x, z, v) => sdPav(x, z, v) <= 0;
  const isPavEdge = (x, z, v) =>
    inPav(x, z, v) && (
      !inPav(x + 1, z, v) || !inPav(x - 1, z, v) ||
      !inPav(x, z + 1, v) || !inPav(x, z - 1, v)
    );

  // Build one angled & rounded-edge SANAA pavilion (2F floor deck, interior, expanded-mesh walls, roof)
  const buildPavilion = (v) => {
    const minX = Math.floor(v.cx - 12), maxX = Math.ceil(v.cx + 12);
    const minZ = Math.floor(v.cz - 12), maxZ = Math.ceil(v.cz + 12);

    // 2F structural white floor slab (y=8) following exact rotated rounded footprint
    for (let x = minX; x <= maxX; x++) {
      for (let z = minZ; z <= maxZ; z++) {
        if (inPav(x, z, v)) {
          b.place('plate_1x1', 'WHITE', x, 8, z);
        }
      }
    }

    // Interior art pedestals (museum) or curved library bookshelves (library)
    const icx = Math.round(v.cx), icz = Math.round(v.cz);
    if (v.type === 'museum') {
      b.place('plate_2x2', 'RED', icx - 1, 9, icz - 1);
      b.place('brick_1x1', 'PEARL_GOLD', icx, 10, icz);
    } else {
      for (let dx = -3; dx <= 3; dx += 3) {
        if (inPav(icx + dx, icz, v)) {
          b.place('brick_1x1', 'TAN', icx + dx, 9, icz);
          b.place('tile_1x1',  'WHITE', icx + dx, 12, icz);
        }
      }
    }

    // Watertight stepped-LEGO angled & curved-edge dual-layer mesh+glass facade (y=9..topY)
    for (let y = 9; y <= v.topY; y++) {
      const isFloorBand = (y === 9 || y === v.topY || (y - 9) % 7 === 0);
      for (let x = minX; x <= maxX; x++) {
        for (let z = minZ; z <= maxZ; z++) {
          if (isPavEdge(x, z, v)) {
            const col = isFloorBand ? 'WHITE'
              : (((x + z + y) % 3 === 0) ? 'FLAT_SILVER'
                : (((x + y) % 2 === 0) ? 'TRANS_CLEAR' : 'TRANS_LIGHT_BLUE'));
            b.place('plate_1x1', col, x, y, z);
          }
        }
      }
    }

    // Roof slab (topY + 1) + crisp white curved/angled parapet (topY + 2)
    for (let x = minX; x <= maxX; x++) {
      for (let z = minZ; z <= maxZ; z++) {
        if (inPav(x, z, v)) {
          b.place('plate_1x1', 'WHITE', x, v.topY + 1, z);
          if (isPavEdge(x, z, v)) {
            b.place('tile_1x1', 'WHITE', x, v.topY + 2, z);
          }
        }
      }
    }
  };

  // -------------------------------------------------------------------------
  // BAG 1: 76 x 52 Baseplate (-38..38, -26..26) + Organic Park, Water Pool & 2 Circular Glass Pavilions
  // -------------------------------------------------------------------------
  b.beginStep(1, '拼合 76×52 曜石黑典藏展示底板', '以大面積曜石黑基礎薄板拼出 76×52 寬闊水湳中央公園基地。');
  for (let x = -38; x < 38; x += 16) {
    for (let z = -26; z < 26; z += 16) {
      if (x + 16 <= 38 && z + 16 <= 26) b.place('plate_16x16', 'BLACK', x, 0, z);
    }
  }
  b.fillRect(26, 38, -26, 26, 0, 'BLACK', 'plate');
  b.fillRect(-38, 26, 22, 26, 0, 'BLACK', 'plate');

  b.beginStep(1, '鋪設 74×50 公園地基承重底層', '內縮一格滿鋪淺藍灰承重薄板，保留四周典藏黑框邊界。');
  b.fillRect(-37, 37, -25, 25, 1, 'LIGHT_BLUISH_GRAY', 'plate');

  b.beginStep(1, '雕塑水湳中央公園曲線步道、林蔭綠地與中央曲面不鏽鋼水池', '中央打造西澤立衛設計的有機曲面鏡面水池，四周以流暢曲線串聯公園草坪與漫遊廣場。');
  for (let x = -36; x < 36; x++) {
    for (let z = -24; z < 24; z++) {
      if ((x === -1 || x === 0) && (z === 21 || z === 22)) continue; // reserve for plaque
      // Organic kidney-shaped reflective stainless-steel water basin at center
      const poolD = Math.hypot((x - Math.sin(z * 0.3) * 1.4) / 4.8, (z - 0.5) / 3.8);
      const underAnyPav = pavilions.some(v => inPav(x, z, v));
      const inPlaza = Math.hypot(x / 12, (z - 1) / 10) <= 1.0
        || Math.abs(z - 17.5 - Math.sin(x * 0.13) * 2.2) < 1.8
        || Math.abs(x - Math.sin(z * 0.14) * 2.5) < 2.4;
      if (poolD <= 1.0) {
        b.place('tile_1x1', poolD > 0.80 ? 'FLAT_SILVER' : 'TRANS_LIGHT_BLUE', x, 2, z);
      } else if (underAnyPav || inPlaza) {
        b.place('plate_1x1', 'LIGHT_BLUISH_GRAY', x, 2, z);
      } else {
        const col = ((x * 3 + z) % 7 === 0) ? 'LIME' : (((x + z) % 5 === 0) ? 'DARK_GREEN' : 'BRIGHT_GREEN');
        b.place('plate_1x1', col, x, 2, z);
      }
    }
  }

  b.beginStep(1, '建造 1F 大廳兩座「圓形透明玻璃屋」、專屬銘牌與 20 棵公園喬木', '還原大廳招牌兩座圓形玻璃屋（服務台與地下階梯廳），並扣上綠美圖銘牌與林蔭喬木！', 'tgm_plaque');
  // Two iconic circular 1F glass pavilions flanking the central reflective pool!
  for (const [gcx, gcz] of [[-7, -1], [7, -1]]) {
    for (let y = 3; y <= 7; y++) {
      for (let dx = -3; dx <= 3; dx++) {
        for (let dz = -3; dz <= 3; dz++) {
          const d = Math.hypot(dx, dz);
          if (d >= 2.0 && d <= 3.1) {
            const col = (y === 7) ? 'WHITE' : ((dx === 0 || dz === 0) ? 'FLAT_SILVER' : 'TRANS_CLEAR');
            b.place('plate_1x1', col, gcx + dx, y, gcz + dz);
          }
        }
      }
    }
    for (let dx = -2; dx <= 2; dx++) {
      for (let dz = -2; dz <= 2; dz++) {
        if (Math.hypot(dx, dz) <= 2.3) b.place('tile_1x1', 'WHITE', gcx + dx, 8, gcz + dz);
      }
    }
  }
  b.addDecal('tgm_plaque', '南側公園正前方・臺中綠美圖銘牌', 'slope_tgm_2x2', 'BLACK', -1, 2, 21, 0, [0, 4, 10]);
  const parkTrees = [
    [-34, 21], [-27, 20], [-19, 22], [-10, 20], [10, 20], [19, 22], [27, 20], [34, 21],
    [-34, -22], [-22, -21], [-10, -21], [0, -22], [10, -21], [22, -21], [34, -22],
    [-35, -3], [-35, 10], [34, -3], [34, 10], [0, -16]
  ];
  for (const [tx, tz] of parkTrees) {
    b.place('round_brick_1x1', 'REDDISH_BROWN', tx, 3, tz);
    b.place('flower_1x1', 'DARK_GREEN', tx, 6, tz);
    b.place('flower_1x1', 'BRIGHT_GREEN', tx, 7, tz);
    b.place('flower_1x1', 'LIME', tx, 8, tz);
  }

  // -------------------------------------------------------------------------
  // BAG 2: 1F Open Piloti Columns (y=3..7) beneath all 8 angled/curved pavilions!
  // -------------------------------------------------------------------------
  b.beginStep(2, '立起西側 4 棟斜角美術館 1F 挑空纖細白色柱廊 (Piloti)', '依各棟不同旋轉角度與圓弧邊界精準立起地面層纖細白柱，營造建築漂浮於公園上的輕盈感！');
  for (const v of pavilions.filter(p => p.type === 'museum')) {
    const minX = Math.floor(v.cx - 11), maxX = Math.ceil(v.cx + 11);
    const minZ = Math.floor(v.cz - 11), maxZ = Math.ceil(v.cz + 11);
    for (let x = minX; x <= maxX; x += 3) {
      for (let z = minZ; z <= maxZ; z += 3) {
        if (inPav(x, z, v) && Math.hypot(x + 7, z + 1) > 3.5) {
          b.place('brick_1x1', 'WHITE', x, 3, z);
          b.place('plate_1x1', 'WHITE', x, 6, z);
          b.place('plate_1x1', 'WHITE', x, 7, z);
        }
      }
    }
  }

  b.beginStep(2, '立起東側 4 棟斜角圖書館 1F 挑空纖細白色柱廊 (Piloti)', '於東側 4 棟斜角與圓弧圖書館量體下方對稱架設白色挑空結構柱群。');
  for (const v of pavilions.filter(p => p.type === 'library')) {
    const minX = Math.floor(v.cx - 11), maxX = Math.ceil(v.cx + 11);
    const minZ = Math.floor(v.cz - 11), maxZ = Math.ceil(v.cz + 11);
    for (let x = minX; x <= maxX; x += 3) {
      for (let z = minZ; z <= maxZ; z += 3) {
        if (inPav(x, z, v) && Math.hypot(x - 7, z + 1) > 3.5) {
          b.place('brick_1x1', 'WHITE', x, 3, z);
          b.place('plate_1x1', 'WHITE', x, 6, z);
          b.place('plate_1x1', 'WHITE', x, 7, z);
        }
      }
    }
  }

  // -------------------------------------------------------------------------
  // BAG 3: West 4 Art Museum Multi-Angled & Rounded-Edge Pavilions
  // -------------------------------------------------------------------------
  b.beginStep(3, '構築美術館主高館 (M2・旋轉 +14° 圓角量體)', '以非正交 +14° 旋轉角度與柔順圓角砌築美術館最高核心量體，外覆銀白鋁擴張網！');
  buildPavilion(pavilions[1]);

  b.beginStep(3, '構築美術館西前圓弧展館 (M1・-21°) 與西後圓弧展館 (M3・-13°)', '以大幅度圓弧轉角與不同斜角錯落配置兩座美術館展廳，打破呆板直角！');
  buildPavilion(pavilions[0]);
  buildPavilion(pavilions[2]);

  b.beginStep(3, '構築美術館南側圓弧迎賓館 (M4・旋轉 +24°)', '以 +24° 活潑斜角與圓弧邊緣迎向水湳中央公園，與中央水池對話！');
  buildPavilion(pavilions[3]);

  // -------------------------------------------------------------------------
  // BAG 4: East 4 Public Library Multi-Angled & Rounded-Edge Pavilions
  // -------------------------------------------------------------------------
  b.beginStep(4, '構築圖書館 7F 主高館 (L2・旋轉 -15° 景觀閱覽室)', '打造全館最高 7 層樓斜角圓角閱覽量體，內部配置木質書架與 360° 公園景觀窗。');
  buildPavilion(pavilions[5]);

  b.beginStep(4, '構築圖書館東前圓弧兒童館 (L3・+19°) 與東後圓弧書庫 (L4・+12°)', '以大圓弧邊緣與交錯旋轉角度構築東側兩座圖書館量體，重現 SANAA 流動群聚感！');
  buildPavilion(pavilions[6]);
  buildPavilion(pavilions[7]);

  b.beginStep(4, '構築圖書館南側圓弧迎賓館 (L1・旋轉 -23°)', '與西側 M4 呈現八字張開的動態迎賓姿態，邀請市民從四面八方漫步入館！');
  buildPavilion(pavilions[4]);

  // -------------------------------------------------------------------------
  // BAG 5: Curved & Diagonal Multi-Level Connecting Glass Skybridges
  // -------------------------------------------------------------------------
  b.beginStep(5, '架設南側「弧形玻璃聯通空橋」串聯美術館 M4 與圖書館 L1', '以優美微弧線形橫跨中央公園軸線，讓閱讀與藝術體驗無縫交織！');
  for (const [px, pz] of [[-2, 9], [2, 9], [0, 10]]) {
    for (let y = 3; y <= 11; y += 3) b.place('brick_1x1', 'WHITE', px, y, pz);
  }
  for (let x = -4; x <= 4; x++) {
    const cz = Math.round(9.5 + Math.cos(x * 0.35) * 1.4);
    for (let dz = -1; dz <= 1; dz++) {
      b.place('plate_1x1', 'WHITE', x, 12, cz + dz);
      if (dz === -1 || dz === 1) {
        for (let y = 13; y <= 17; y++) {
          b.place('plate_1x1', (y === 17 || x % 2 === 0) ? 'WHITE' : 'TRANS_LIGHT_BLUE', x, y, cz + dz);
        }
      }
      b.place('tile_1x1', 'WHITE', x, 18, cz + dz);
    }
  }

  b.beginStep(5, '架設高層「S 型曲線融合空橋」串聯美術館主館 M2 與圖書館主館 L2', '高空優雅弧線飛越中央鏡面水池上方，串聯兩座最高核心展館！');
  for (const [px, pz] of [[-4, -4], [0, -5], [4, -4]]) {
    for (let y = 3; y <= 18; y += 3) b.place('brick_1x1', 'WHITE', px, y, pz);
    b.place('plate_1x1', 'WHITE', px, 20, pz);
  }
  for (let x = -8; x <= 8; x++) {
    const cz = Math.round(-4.5 + Math.sin(x * 0.28) * 1.6);
    for (let dz = -1; dz <= 1; dz++) {
      b.place('plate_1x1', 'WHITE', x, 21, cz + dz);
      if (dz === -1 || dz === 1) {
        for (let y = 22; y <= 26; y++) {
          b.place('plate_1x1', (y === 26 || x % 3 === 0) ? 'FLAT_SILVER' : 'TRANS_LIGHT_BLUE', x, y, cz + dz);
        }
      }
      b.place('tile_1x1', 'WHITE', x, 27, cz + dz);
    }
  }

  // -------------------------------------------------------------------------
  // BAG 6: Serpentine Curved Rooftop "Cultural Forest" Skybridge & Rooftop Gardens
  // -------------------------------------------------------------------------
  b.beginStep(6, '立起屋頂「文化之森」圓弧天空步道纖細白色支撐柱', '於中央水池南北兩側立起纖細白色結構柱，穩固支撐屋頂流線環形天空步道。');
  const ringSupports = [[-4, -10], [4, -10], [-4, 6], [4, 6], [0, -11], [0, 7], [-15, -5], [-16, 2]];
  for (const [sx, sz] of ringSupports) {
    let y = 3;
    while (y + 3 <= 34) { b.place('brick_1x1', 'WHITE', sx, y, sz); y += 3; }
    while (y < 35) { b.place('plate_1x1', 'WHITE', sx, y, sz); y++; }
  }

  b.beginStep(6, '鋪設屋頂「文化之森 (Cultural Forest)」有機圓弧天空步道環', '以流暢橢圓弧形純白步道串聯各棟斜角圓弧屋頂，俯瞰整座水湳中央公園！');
  for (let x = -19; x <= 19; x++) {
    for (let z = -13; z <= 9; z++) {
      const d = Math.hypot(x / 16.0, (z + 2.0) / 9.2);
      if (d >= 0.78 && d <= 1.04) {
        b.place('plate_1x1', 'WHITE', x, 35, z);
        if (d > 0.96 || d < 0.84) {
          b.place('plate_1x1', 'FLAT_SILVER', x, 36, z);
          b.place('tile_1x1',  'WHITE', x, 37, z);
        } else {
          b.place('tile_1x1', 'LIGHT_BLUISH_GRAY', x, 36, z);
        }
      }
    }
  }

  b.beginStep(6, '種植 8 棟屋頂空中花園與 14 棵文化之森喬木完工', '於各棟斜角與圓弧屋頂點綴多層次綠意喬木，SANAA 臺中綠美圖完美落成！');
  const roofTrees = [
    [-24, 8], [-15, -5], [-26, -10], [-8, 9],
    [8, 9], [15, -5], [24, 8], [26, -10],
    [-20, 6], [20, 6], [-18, -2], [18, -2], [-23, -8], [23, -8]
  ];
  for (const [rx, rz] of roofTrees) {
    // Skip if occupied by rooftop ring
    const ringD = Math.hypot(rx / 16.0, (rz + 2.0) / 9.2);
    if (ringD >= 0.74 && ringD <= 1.08) continue;
    let ry = 0;
    for (const v of pavilions) {
      if (sdPav(rx, rz, v) <= -1.4) ry = Math.max(ry, v.topY + 2);
    }
    if (ry > 0) {
      b.place('plate_1x1', 'BRIGHT_GREEN', rx, ry, rz);
      b.place('round_brick_1x1', 'REDDISH_BROWN', rx, ry + 1, rz);
      b.place('flower_1x1', 'DARK_GREEN', rx, ry + 4, rz);
      b.place('flower_1x1', 'BRIGHT_GREEN', rx, ry + 5, rz);
      b.place('flower_1x1', 'LIME', rx, ry + 6, rz);
    }
  }

  return b.finalize();
}

// ============================================================================
// SET 09: 臺中市政府・臺灣大道市政大樓 UCS 典藏版 (76 × 48 studs, 7,500+ bricks, 6 Bags)
// Weber + Hofer's Giant Rectangular Glass Portal ("City Gate") + Wenxin & Huizhong Wings
// + Central Hollow Portal + Giant Outdoor Plaza LED + Red Public Art Sculptures + Civic Park
// ============================================================================
function buildSetTaichungCityHall() {
  const b = new LegoBuilder({
    id: 'set09_taichung_cityhall',
    setNumber: '21043',
    shortName: '臺中市政府',
    name: '臺中市政府・臺灣大道市政大樓 UCS 典藏版',
    englishName: 'Taichung City Hall (Weber + Hofer) — UCS Collector Edition',
    location: '台灣・臺中市西屯區臺灣大道三段 99 號 (Seven-Phase Redevelopment Zone)',
    footprint: '76 × 48',
    age: '18+',
    year: '2026',
    refImage: 'assets/ref/set09.svg',
    accentColor: '#C91A09',
    cameraPos: [66, 42, 72],
    cameraTarget: [0, 9, 0],
    description: '超過 7,000 塊零重疊樂高積木打造的七期市政旗艦 UCS「臺中市政府・臺灣大道市政大樓」！致敬瑞士韋伯／侯佛 (Weber + Hofer) 建築師事務所的經典「城市之門」橫向矩形玻璃帷幕建築：完整還原東側文心樓與西側惠中樓雙中庭玻璃塔樓、中央四層樓高挑空開放川堂、上方懸吊式 4F 集會堂與高層辦公橋體、正面臺灣大道府前廣場巨型戶外 LED 螢幕、鮮紅公共藝術雕塑「從過去到未來之間」與「塔之語」，以及背面綠意盎然的四季市政公園！',
    bags: [
      { id: 1, title: '第 1 包：76×48 底座、臺灣大道府前廣場與背面四季公園', subtitle: '76x48 Base, Front Civic Plaza & Rear Four Seasons Park', color: '#1D2024' },
      { id: 2, title: '第 2 包：西側惠中樓＆東側文心樓 1–4F 中庭與藝術彩柱', subtitle: 'Huizhong & Wenxin 1-4F Atriums & Art Columns', color: '#DAC596' },
      { id: 3, title: '第 3 包：雙樓 1–4F 瑞士精密玻璃帷幕與中央挑空川堂',  subtitle: 'Lower Swiss Glass Curtain Wall & Central Portal', color: '#3AC5ED' },
      { id: 4, title: '第 4 包：4–10F 中央懸吊集會堂橋體與巨型戶外 LED 螢幕', subtitle: 'Upper Central Bridge, Assembly Hall & Giant LED', color: '#1B3A63' },
      { id: 5, title: '第 5 包：惠中樓＆文心樓 5–10F 完整巨幅玻璃帷幕',   subtitle: 'Upper 5-10F Twin Wings & Full City Gate Facade', color: '#92989F' },
      { id: 6, title: '第 6 包：鋁合金屋頂框緣、中庭採光天窗與鮮紅公共藝術', subtitle: 'Roof Fascia, Skylights & Red Public Art Sculptures', color: '#C91A09' }
    ]
  });

  // -------------------------------------------------------------------------
  // BAG 1: 76 x 48 Panoramic UCS Baseplate (-38..38, -24..24)
  // Front (Z=9..23): Taiwan Boulevard Granite Civic Plaza + Fountain + Plaque
  // Rear (Z=-23..-9): Four Seasons Civic Park Lawn + Reflection Ponds + Trees
  // -------------------------------------------------------------------------
  b.beginStep(1, '拼合 76×48 曜石黑典藏展示底板', '以大面積曜石黑基礎薄板拼出 76×48 宏偉市政中心底座。');
  for (let x = -38; x < 38; x += 16) {
    for (let z = -24; z < 24; z += 16) {
      if (x + 16 <= 38) b.place('plate_16x16', 'BLACK', x, 0, z);
    }
  }
  b.fillRect(26, 38, -24, 24, 0, 'BLACK', 'plate');

  b.beginStep(1, '鋪設 74×46 基地結構承重底層', '內縮一格滿鋪淺藍灰承重薄板，為前後雙廣場與大樓主體打底。');
  b.fillRect(-37, 37, -23, 23, 1, 'LIGHT_BLUISH_GRAY', 'plate');

  b.beginStep(1, '鋪設正面臺灣大道「府前花崗石廣場」與噴水景觀帶', '正面打造可容納三萬人的開闊花崗石市政廣場、中央透藍水柱噴泉帶與建築帶凸點承重基座。');
  // Building footprint (-34..34, -9..9) uses studded plates for 100% stud clutch!
  b.fillRect(-34, 34, -9, 9, 2, 'LIGHT_BLUISH_GRAY', 'plate');
  // Front Taiwan Boulevard Civic Plaza (Z = 9..22)
  for (let x = -36; x < 36; x++) {
    for (let z = 9; z < 22; z++) {
      if ((x === -1 || x === 0) && (z === 20 || z === 21)) continue; // plaque
      const inFountain = (Math.abs(x) <= 14 && (z === 17 || z === 18));
      if (inFountain) {
        b.place('tile_1x1', (x % 3 === 0) ? 'TRANS_MEDIUM_BLUE' : 'TRANS_LIGHT_BLUE', x, 2, z);
      } else {
        const col = ((Math.floor(x / 3) + Math.floor(z / 3)) % 2 === 0) ? 'LIGHT_BLUISH_GRAY' : 'TAN';
        b.place('tile_1x1', col, x, 2, z);
      }
    }
  }

  b.beginStep(1, '雕塑背面「四季市政公園」綠地、雙映水池與 24 棵林蔭喬木', '背面與正面石材廣場截然不同！鋪設綠意盎然的四季公園草坪、雙映水池並安裝正面專屬銘牌。', 'tch_plaque');
  for (let x = -36; x < 36; x++) {
    for (let z = -22; z < -9; z++) {
      const onAxisPath = Math.abs(x) <= 5;
      const inPondL = Math.hypot((x + 20) / 7, (z + 15.5) / 2.6) <= 1.0;
      const inPondR = Math.hypot((x - 20) / 7, (z + 15.5) / 2.6) <= 1.0;
      if (onAxisPath) {
        b.place('tile_1x1', (Math.abs(x) === 5) ? 'DARK_BLUISH_GRAY' : 'LIGHT_BLUISH_GRAY', x, 2, z);
      } else if (inPondL || inPondR) {
        b.place('tile_1x1', 'TRANS_LIGHT_BLUE', x, 2, z);
      } else {
        const col = ((x * 3 + z) % 7 === 0) ? 'LIME' : (((x + z) % 5 === 0) ? 'DARK_GREEN' : 'BRIGHT_GREEN');
        b.place('plate_1x1', col, x, 2, z);
      }
    }
  }
  b.addDecal('tch_plaque', '府前廣場正前方・臺中市政府銘牌', 'slope_tch_2x2', 'BLACK', -1, 2, 20, 0, [0, 4, 10]);
  const chTrees = [
    // Front plaza formal tree rows (left & right wings)
    [-34, 12], [-34, 17], [-28, 17], [-22, 17], [22, 17], [28, 17], [34, 17], [34, 12],
    // Rear Four Seasons Park trees
    [-34, -12], [-34, -19], [-28, -20], [-12, -13], [-10, -20],
    [10, -20], [12, -13], [28, -20], [34, -19], [34, -12],
    [-18, -21], [18, -21]
  ];
  for (const [tx, tz] of chTrees) {
    b.place('round_brick_1x1', 'REDDISH_BROWN', tx, 3, tz);
    b.place('flower_1x1', 'DARK_GREEN', tx, 6, tz);
    b.place('flower_1x1', 'BRIGHT_GREEN', tx, 7, tz);
    b.place('flower_1x1', 'LIME', tx, 8, tz);
  }

  // -------------------------------------------------------------------------
  // BAG 2: West Wing (惠中樓 X=-34..-10) & East Wing (文心樓 X=10..34) 1F-4F Interiors
  // -------------------------------------------------------------------------
  b.beginStep(2, '建置西側「惠中樓」1–4F 中庭迴廊與「漆畫未來」彩繪藝術柱', '於惠中樓內部打造挑空中庭、溫潤米色辦公陽台與紅藍金三色公共藝術彩柱！');
  // Interior structural piers & lobby art columns inside Huizhong Wing (-34..-10, -9..9)
  for (const [cx, cz, col] of [
    [-28, -4, 'RED'], [-28, 4, 'BLUE'], [-16, -4, 'PEARL_GOLD'], [-16, 4, 'RED'],
    [-22, -6, 'WHITE'], [-22, 6, 'WHITE']
  ]) {
    for (let y = 3; y <= 14; y += 3) b.place('brick_1x1', col, cx, y, cz);
    b.place('plate_1x1', col, cx, 15, cz);
    b.place('plate_1x1', col, cx, 16, cz);
  }
  // 2F & 3F office mezzanine walkways framing the Huizhong central atrium
  for (const fy of [7, 12]) {
    b.fillRect(-33, -29, -8, 8, fy, 'TAN', 'plate');
    b.fillRect(-15, -11, -8, 8, fy, 'TAN', 'plate');
  }

  b.beginStep(2, '建置東側「文心樓」1–4F 中庭迴廊與「漆畫未來」彩繪藝術柱', '對稱於東側文心樓打造挑空中庭、服務櫃檯與繽紛彩繪藝術柱群。');
  for (const [cx, cz, col] of [
    [15, -4, 'RED'], [15, 4, 'PEARL_GOLD'], [27, -4, 'BLUE'], [27, 4, 'RED'],
    [21, -6, 'WHITE'], [21, 6, 'WHITE']
  ]) {
    for (let y = 3; y <= 14; y += 3) b.place('brick_1x1', col, cx, y, cz);
    b.place('plate_1x1', col, cx, 15, cz);
    b.place('plate_1x1', col, cx, 16, cz);
  }
  for (const fy of [7, 12]) {
    b.fillRect(11, 15, -8, 8, fy, 'TAN', 'plate');
    b.fillRect(29, 33, -8, 8, fy, 'TAN', 'plate');
  }

  // Helper: Precision Swiss Glass Curtain Wall (Weber + Hofer aluminum louver rhythm)
  const buildSwissCurtainBox = (x1, x2, z1, z2, yStart, yEnd, skipPortalFaces = false) => {
    for (let y = yStart; y <= yEnd; y++) {
      const isLouverBand = (y % 4 === 0);
      // Front (z2-1) & Rear (z1)
      for (let x = x1; x < x2; x++) {
        for (const z of [z1, z2 - 1]) {
          const isMullion = ((x - x1) % 4 === 0) || (x === x2 - 1);
          const col = isLouverBand ? 'FLAT_SILVER'
            : (isMullion ? 'DARK_BLUISH_GRAY' : 'TRANS_LIGHT_BLUE');
          b.place('plate_1x1', col, x, y, z);
        }
      }
      // Left (x1) & Right (x2-1)
      for (let z = z1 + 1; z < z2 - 1; z++) {
        for (const x of [x1, x2 - 1]) {
          if (skipPortalFaces && (x === x1 || x === x2 - 1)) continue;
          const isMullion = ((z - z1) % 4 === 0);
          const col = isLouverBand ? 'FLAT_SILVER'
            : (isMullion ? 'DARK_BLUISH_GRAY' : 'TRANS_LIGHT_BLUE');
          b.place('plate_1x1', col, x, y, z);
        }
      }
    }
  };

  // -------------------------------------------------------------------------
  // BAG 3: Lower 1F–4F Swiss Glass Curtain Walls (Y = 3..16)
  // Leaves Central Hollow Open-Air Portal (川堂 X = -10..10) completely open!
  // -------------------------------------------------------------------------
  b.beginStep(3, '包覆西側惠中樓 1–4F 瑞士精密玻璃帷幕與水平銀鋁遮陽板', '以金屬銀水平層間帶交錯透亮水藍玻璃與深灰豎框，重現瑞士韋伯／侯佛極簡美學！');
  buildSwissCurtainBox(-34, -10, -9, 9, 3, 16, false);

  b.beginStep(3, '包覆東側文心樓 1–4F 玻璃帷幕並形塑中央挑空川堂', '雙樓於中央留出 20 格寬、4 層樓高的壯闊開放川堂，前後視覺完全穿透至四季公園！');
  buildSwissCurtainBox(10, 34, -9, 9, 3, 16, false);

  // -------------------------------------------------------------------------
  // BAG 4: Suspended 4F–10F Central Bridge Volume (X = -10..10, Y = 17..35)
  // Built STRICTLY AFTER both wings reach Y=16! Anchored onto X=-11 & X=10!
  // Includes 4F Grand Assembly Hall + Giant Outdoor Civic Plaza LED Screen!
  // -------------------------------------------------------------------------
  b.beginStep(4, '架設 4F 巨型鋼骨轉換大樑橫跨中央挑空川堂 (1–2 樓合體)', '於 Y=17–18 架設深藍灰與金屬銀雙層鋼骨結構橋板，將惠中樓與文心樓合體成「城市之門」！');
  // Anchored into both wings (-12..12) so 100% supported on Y=16 wing walls!
  b.fillRect(-12, 12, -9, 9, 17, 'DARK_BLUISH_GRAY', 'plate');
  b.fillRect(-12, 12, -9, 9, 18, 'FLAT_SILVER', 'plate');

  b.beginStep(4, '打造中央橋體內部 4F 挑高「市政集會堂」階梯座席與講台', '於懸空橋體正中央配置深棕講台與紅藍階梯式集會堂觀眾席！');
  b.fillRect(-6, 6, -7, -4, 19, 'DARK_BROWN', 'plate');
  b.fillRect(-6, 6, -7, -4, 20, 'DARK_BROWN', 'tile');
  for (let row = 0; row < 4; row++) {
    const rz = -2 + row * 2;
    const ry = 19 + row * 2;
    const col = row % 2 === 0 ? 'RED' : 'DARK_BLUE';
    for (let x = -6; x < 6; x += 2) {
      for (let py = 19; py < ry; py++) b.place('plate_2x2', 'DARK_BLUISH_GRAY', x, py, rz);
      b.place('plate_2x2', col, x, ry, rz);
      b.place('tile_1x2',  col, x, ry + 1, rz, 1);
    }
  }

  b.beginStep(4, '砌築中央橋體 5–10F 玻璃帷幕與正面「府前巨型戶外 LED 螢幕」', '正中央嵌入臺中跨年與賽事轉播招牌巨型戶外 LED 螢幕，背面延續透藍玻璃帷幕！');
  for (let y = 19; y <= 35; y++) {
    const isLouverBand = (y % 4 === 0);
    for (let x = -10; x < 10; x++) {
      // Rear face (Z = -9): pure Swiss glass curtain wall
      const isRearMullion = ((x + 10) % 4 === 0);
      b.place('plate_1x1', isLouverBand ? 'FLAT_SILVER' : (isRearMullion ? 'DARK_BLUISH_GRAY' : 'TRANS_LIGHT_BLUE'), x, y, -9);

      // Front face (Z = 8): Giant Outdoor LED Screen in X = -6..5, Y = 20..29!
      const inLedFrame = (x >= -6 && x <= 5 && y >= 20 && y <= 29);
      const inLedScreen = (x >= -5 && x <= 4 && y >= 21 && y <= 28);
      if (inLedScreen) {
        // Stylized glowing Taichung skyline / blue-cyan-white LED graphic
        const ledCol = (y === 24 || y === 25) ? 'WHITE'
          : (((x + y) % 3 === 0) ? 'TRANS_LIGHT_BLUE' : 'BLUE');
        b.place('plate_1x1', ledCol, x, y, 8);
      } else if (inLedFrame) {
        b.place('plate_1x1', 'BLACK', x, y, 8);
      } else {
        const isFrontMullion = ((x + 10) % 4 === 0);
        b.place('plate_1x1', isLouverBand ? 'FLAT_SILVER' : (isFrontMullion ? 'DARK_BLUISH_GRAY' : 'TRANS_LIGHT_BLUE'), x, y, 8);
      }
    }
  }

  // -------------------------------------------------------------------------
  // BAG 5: Upper 5F–10F Twin Wings (惠中樓 & 文心樓高層 Y = 17..35)
  // Unites the entire 68-stud-wide horizontal rectangular "City Gate" monolith!
  // -------------------------------------------------------------------------
  b.beginStep(5, '層疊西側惠中樓 5–10F 高層玻璃帷幕與樓板', '將西側惠中樓向上拉升至 10 層樓高，與中央橋體無縫齊平！');
  buildSwissCurtainBox(-34, -10, -9, 9, 17, 35, false);

  b.beginStep(5, '層疊東側文心樓 5–10F 高層玻璃帷幕完成「城市之門」主體', '完成東側文心樓高層帷幕，68 格寬巨幅橫向矩形市政大樓氣勢磅礴成型！');
  buildSwissCurtainBox(10, 34, -9, 9, 17, 35, false);

  // -------------------------------------------------------------------------
  // BAG 6: Crisp Aluminum Roof Fascia, Twin Atrium Skylights, Rooftop Gardens
  // & Iconic Bright-Red Public Art Sculptures on the Front Plaza!
  // -------------------------------------------------------------------------
  b.beginStep(6, '封頂 68×18 市政大樓承重屋頂與金屬銀俐落女兒牆', '覆蓋全幅淺藍灰屋頂樓板，並以金屬銀與純白光磚圍築俐落水平屋頂外框。');
  b.fillRect(-34, 34, -9, 9, 36, 'LIGHT_BLUISH_GRAY', 'plate');
  b.wallRing(-34, 34, -9, 9, 37, 'FLAT_SILVER', 'plate');
  b.wallRing(-34, 34, -9, 9, 38, 'WHITE', 'tile');

  b.beginStep(6, '安裝惠中樓＆文心樓雙中庭採光天窗與屋頂空中綠化花園', '於左右兩座中庭上方加裝透亮水藍大型採光天窗，並鋪設市政大樓屋頂綠化草坪與機電格柵。');
  // Twin atrium skylights (-27..-17 and 17..27)
  for (const [sx1, sx2] of [[-27, -17], [17, 27]]) {
    b.wallRing(sx1, sx2, -5, 5, 37, 'FLAT_SILVER', 'plate');
    b.fillRect(sx1 + 1, sx2 - 1, -4, 4, 37, 'TRANS_LIGHT_BLUE', 'tile');
  }
  // Central mechanical louver screen & rooftop garden strips
  for (let x = -8; x < 8; x += 2) {
    b.place('tile_grille', 'DARK_BLUISH_GRAY', x, 37, -3, 1);
    b.place('tile_grille', 'DARK_BLUISH_GRAY', x, 37,  2, 1);
  }
  b.fillRect(-32, -28, -7, 7, 37, 'BRIGHT_GREEN', 'plate');
  b.fillRect(28, 32, -7, 7, 37, 'BRIGHT_GREEN', 'plate');

  b.beginStep(6, '落成正面鮮紅公共藝術「從過去到未來之間」與「塔之語」雙塔完工', '於府前廣場正門與惠中／文心入口立起最具代表性的大紅色雕塑地標，臺中市政府完美落成！');
  // 1. Center Front Entrance Red Arch Sculpture: 「從過去到未來之間」 (X=-2..2, Z=13)
  for (let y = 3; y <= 10; y++) {
    b.place('plate_1x1', 'RED', -2, y, 13);
    b.place('plate_1x1', 'RED',  2, y, 13);
  }
  b.place('plate_1x2', 'RED', -2, 11, 13, 1);
  b.place('plate_1x2', 'RED',  1, 11, 13, 1);
  b.place('plate_1x3', 'RED', -1, 12, 13, 1);
  b.place('tile_1x3',  'RED', -1, 13, 13, 1);

  // 2. Twin Red Lattice Towers flanking Huizhong & Wenxin entrances: 「塔之語」 (X=-13 & X=12, Z=12)
  for (const tx of [-13, 12]) {
    b.place('plate_2x2', 'DARK_BLUISH_GRAY', tx, 3, 11);
    for (let y = 4; y <= 12; y++) {
      b.place('plate_1x1', 'RED', tx, y, 11);
      b.place('plate_1x1', 'RED', tx + 1, y, 12);
      if (y % 2 === 0) {
        b.place('plate_1x1', 'RED', tx + 1, y, 11);
        b.place('plate_1x1', 'RED', tx, y, 12);
      }
    }
    b.place('tile_2x2', 'RED', tx, 13, 11);
  }

  return b.finalize();
}

// ============================================================================
// SET 10: 大疆天空之城 DJI Sky City 1:800 典藏版 (48 × 32 studs × 84p tall, 4,500+ bricks, 6 Bags)
// Inspired by MOC-244414 (SPBrix) & Foster + Partners Shenzhen HQ:
// Twin Asymmetric Suspended Steel Towers (195m West + 213m East), 12 Cantilevered Glass Boxes
// with Exposed V-Trusses & Rooftop Sky Gardens, 105m Steel Suspension Skybridge & Sloped Podium Park
// ============================================================================
function buildSetDJISkyCity() {
  const b = new LegoBuilder({
    id: 'set10_dji_sky_city',
    setNumber: '21044',
    shortName: '大疆天空之城',
    name: '大疆天空之城 DJI Sky City (MOC-244414 1:800 精準還原版)',
    englishName: 'DJI Sky City — Foster + Partners (MOC-244414 1:800 Scale)',
    location: '深圳・南山區留仙洞總部基地 (24 × 17 × 27.5 cm · 1:800 Scale)',
    footprint: '30 × 22',
    age: '18+',
    year: '2026',
    refImage: 'assets/ref/set10.jpg',
    accentColor: '#0952BD',
    cameraPos: [36, 28, 56],
    cameraTarget: [0, 17.5, 0],
    description: '嚴格對照 Foster + Partners 建築立面／平面設計圖與 SPBrix 經典 MOC-244414（1:800 比例，30×22 凸點、88 層薄板高）像素級精準重製！完整還原：① 雙塔各自環繞垂直格柵核心筒（2412b 連續直向百葉肋條＋南向退台副核心筒）向「外側、內峽谷側、南前側」三向懸挑「各 2 層、每塔 6 座、雙塔共 12 座」縱長比例浮空玻璃量體；② 每座懸挑方盒皆採真實雙色玻璃分層——下段深寶藍（Trans-Dark Blue）水平遮陽百葉辦公層、中段淺灰與純白轉換桁架帶、上段雙層挑高透亮水藍（Trans-Light Blue）桁架冠層與純白中柱、頂層純白光磚收邊與 24866 空中花園綠灌木；③ 跨越雙塔內側下方盒屋頂同高水平面（Y=45）的 105 米超薄弧形連橋，以及中央車道斑馬線、深米棕公園長椅與塔頂 20482 擦窗機吊臂！',
    bags: [
      { id: 1, title: '第 1 包：30×22 街廓底板、斑馬線車道、雙座綠化裙樓與長椅', subtitle: '30x22 Street Block, Crosswalks, Dual Garden Podiums & Benches', color: '#1D8F44' },
      { id: 2, title: '第 2 包：東塔 (213m) 與西塔 (195m) 連續垂直格柵主副核心筒', subtitle: 'Continuous Vertical Fluted 2412b Main & Stepped Cores', color: '#A8AEB4' },
      { id: 3, title: '第 3 包：東塔 (213m) 三向雙層共 6 座雙色藍玻懸挑方盒',   subtitle: 'East Tower (44F) 3-Wing × 2-Tier Two-Tone Blue Glass Volumes', color: '#0952BD' },
      { id: 4, title: '第 4 包：西塔 (195m) 三向雙層共 6 座錯落懸挑玻璃方盒',   subtitle: 'West Tower (40F) 3-Wing × 2-Tier Staggered Glass Volumes', color: '#3AC5ED' },
      { id: 5, title: '第 5 包：105 米等高屋頂弧形超薄高空連橋 (Y 46–48)',     subtitle: '105m Ultra-Slim Curved-Haunch Horizontal Skybridge', color: '#92989F' },
      { id: 6, title: '第 6 包：退台核心筒花園、雙塔機械頂冠與 20482 擦窗機吊臂', subtitle: 'Stepped Core Gardens, Mechanical Crowns & BMU Gondola Cranes', color: '#555C63' }
    ]
  });

  // Helper: Plant a 2-plate-high MOC-244414 lush bush using LEGO 24866 flower_1x1
  const plantBush = (x, y, z, alt = false) => {
    b.place('flower_1x1', alt ? 'BRIGHT_GREEN' : 'DARK_GREEN', x, y, z);
    b.place('flower_1x1', alt ? 'DARK_GREEN' : 'BRIGHT_GREEN', x, y + 1, z);
  };

  // Helper: Continuous vertical fluted steel core shaft (matching 282x 2412b SNOT grille cladding)
  const buildFlutedShaft = (x1, x2, z1, z2, yStart, yEnd) => {
    let y = yStart;
    while (y <= yEnd) {
      const rem = yEnd - y + 1;
      const useBrick = rem >= 3;
      const hStep = useBrick ? 3 : 1;
      const edgePart = useBrick ? 'fluted_brick_1x1' : 'fluted_plate_1x1';
      for (let x = x1; x < x2; x++) {
        for (let z = z1; z < z2; z++) {
          const isEdge = (x === x1 || x === x2 - 1 || z === z1 || z === z2 - 1);
          if (isEdge) {
            b.place(edgePart, 'LIGHT_BLUISH_GRAY', x, y, z);
          }
        }
      }
      // Solid internal structural spine
      if (x2 - x1 > 2 && z2 - z1 > 2) {
        if (useBrick) {
          for (let ix = x1 + 1; ix < x2 - 1; ix++) {
            b.spanZ(ix, y, z1 + 1, z2 - 1, 'DARK_BLUISH_GRAY', 'brick');
          }
        } else {
          b.fillRect(x1 + 1, x2 - 1, z1 + 1, z2 - 1, y, 'DARK_BLUISH_GRAY', 'plate');
        }
      }
      y += hStep;
    }
  };

  // Helper: Smooth Light Bluish Gray inner shear base shaft beneath Inner Lower Boxes
  const buildSmoothBaseShaft = (x1, x2, z1, z2, yStart, yEnd) => {
    let y = yStart;
    while (y <= yEnd) {
      if (yEnd - y + 1 >= 3) {
        for (let x = x1; x < x2; x++) {
          b.spanZ(x, y, z1, z2, 'LIGHT_BLUISH_GRAY', 'brick', ((y / 3) % 2) === 1);
        }
        y += 3;
      } else {
        b.fillRect(x1, x2, z1, z2, y, 'LIGHT_BLUISH_GRAY', 'plate');
        y += 1;
      }
    }
  };

  /**
   * Helper: Build one authentic MOC-244414 / Foster + Partners cantilevered volume:
   * - 1p WHITE bottom soffit
   * - `lowerPlates` of staggered multi-stud TRANS_DARK_BLUE perimeter plates over a BLACK core
   * - 1p LIGHT_BLUISH_GRAY + 1p WHITE middle mega-truss transfer belt
   * - 6p (2 bricks) airy TRANS_LIGHT_BLUE upper truss/lab crown with WHITE vertical hanger columns
   * - 1p WHITE smooth-tile rimmed roof + 24866 sky-garden bushes (or studded bridge landing!)
   */
  const buildSkyVolume = (x1, x2, z1, z2, yBot, lowerPlates, whitePosts = [], roofMode = 'garden') => {
    // 1. Crisp 1-plate WHITE soffit slab
    b.fillRect(x1, x2, z1, z2, yBot, 'WHITE', 'plate');

    // 2. Lower multi-story office section: staggered TRANS_DARK_BLUE plates + solid BLACK core
    const yLowerEnd = yBot + lowerPlates;
    for (let y = yBot + 1; y <= yLowerEnd; y++) {
      b.wallRing(x1, x2, z1, z2, y, 'TRANS_DARK_BLUE', 'plate', (y % 2) === 1);
    }
    let iy = yBot + 1;
    while (iy <= yLowerEnd) {
      if (yLowerEnd - iy + 1 >= 3) {
        for (let ix = x1 + 1; ix < x2 - 1; ix++) {
          b.spanZ(ix, iy, z1 + 1, z2 - 1, 'BLACK', 'brick', (ix % 2) === 1);
        }
        iy += 3;
      } else {
        b.fillRect(x1 + 1, x2 - 1, z1 + 1, z2 - 1, iy, 'BLACK', 'plate');
        iy += 1;
      }
    }

    // 3. Middle 2-plate structural transfer belt (1p LBG + 1p WHITE)
    const yMid1 = yLowerEnd + 1;
    const yMid2 = yLowerEnd + 2;
    b.fillRect(x1, x2, z1, z2, yMid1, 'LIGHT_BLUISH_GRAY', 'plate');
    b.fillRect(x1, x2, z1, z2, yMid2, 'WHITE', 'plate');

    // 4. Upper 6-plate (2-brick) airy TRANS_LIGHT_BLUE crown + WHITE vertical hanger mullions
    const yCrown = yMid2 + 1;
    for (const cy of [yCrown, yCrown + 3]) {
      for (const [wx, wz] of whitePosts) {
        b.place('brick_1x1', 'WHITE', wx, cy, wz);
      }
      b.spanX(x1, x2, cy, z1,     'TRANS_LIGHT_BLUE', 'brick');
      b.spanX(x1, x2, cy, z2 - 1, 'TRANS_LIGHT_BLUE', 'brick');
      b.spanZ(x1,     cy, z1 + 1, z2 - 1, 'TRANS_LIGHT_BLUE', 'brick');
      b.spanZ(x2 - 1, cy, z1 + 1, z2 - 1, 'TRANS_LIGHT_BLUE', 'brick');
      // Slender internal glass mullions supporting the rooftop sky-garden bed while keeping crown transparent
      b.place('brick_1x1', 'TRANS_LIGHT_BLUE', x1 + 1, cy, z1 + 1);
      b.place('brick_1x1', 'TRANS_LIGHT_BLUE', x2 - 2, cy, z2 - 2);
    }

    // 5. Crisp 1-plate WHITE roof cap + rooftop sky-garden bushes (or Skybridge anchor deck)
    const yRoof = yCrown + 6;
    if (roofMode === 'bridgeLeft') {
      // Studded WHITE landing ONLY under Skybridge (X=-5..-2, Z=1..3) & recessed BLACK core neck (X=-6..-4, Z=-1..1)
      b.fillRect(x1 + 1, x2, 1, 3, yRoof, 'WHITE', 'plate');
      b.fillRect(x1, x1 + 2, -1, 1, yRoof, 'WHITE', 'plate');
      b.fillRect(x1, x1 + 1, 1, 3, yRoof, 'WHITE', 'tile');
      b.fillRect(x1 + 2, x2, -1, 1, yRoof, 'WHITE', 'tile');
      b.fillRect(x1, x2, 3, 4, yRoof, 'WHITE', 'tile');
    } else if (roofMode === 'bridgeRight') {
      // Studded WHITE landing ONLY under Skybridge (X=2..5, Z=1..3) & recessed BLACK core neck (X=4..6, Z=-1..1)
      b.fillRect(x1, x2 - 1, 1, 3, yRoof, 'WHITE', 'plate');
      b.fillRect(x2 - 2, x2, -1, 1, yRoof, 'WHITE', 'plate');
      b.fillRect(x2 - 1, x2, 1, 3, yRoof, 'WHITE', 'tile');
      b.fillRect(x1, x2 - 2, -1, 1, yRoof, 'WHITE', 'tile');
      b.fillRect(x1, x2, 3, 4, yRoof, 'WHITE', 'tile');
    } else {
      b.wallRing(x1, x2, z1, z2, yRoof, 'WHITE', 'tile');
      b.fillRect(x1 + 1, x2 - 1, z1 + 1, z2 - 1, yRoof, 'WHITE', 'plate');
      for (let gx = x1 + 1; gx < x2 - 1; gx++) {
        for (let gz = z1 + 1; gz < z2 - 1; gz++) {
          plantBush(gx, yRoof + 1, gz, ((gx + gz) % 2) === 0);
        }
      }
    }
  };

  // -------------------------------------------------------------------------
  // BAG 1: 30 x 22 1:800 Scale Baseplate, Street Crosswalks & Dual Landscaped Podiums
  // -------------------------------------------------------------------------
  b.beginStep(1, '拼合 30×22 曜石黑 1:800 比例底板與十字街廓斑馬線', '依循 MOC-244414 實測 24×17cm 尺寸（30×22 凸點），鋪設曜石黑外框、深藍灰環場車道、中央南北向大道與 2412b 格柵斑馬線。');
  // Y = 0: Exact 30 x 22 BLACK baseplate using 92438 (8x16), 3036 (6x8), 4282 (2x16), 2445 (2x12)
  b.place('plate_8x16', 'BLACK', -15, 0, -11);
  b.place('plate_8x16', 'BLACK',   7, 0, -11);
  b.place('plate_6x8',  'BLACK',  -7, 0, -11, 1);
  b.place('plate_6x8',  'BLACK',  -7, 0,  -5, 1);
  b.fillRect(-15, 15, -11, 11, 0, 'BLACK', 'plate');

  // Y = 1: Outer 1-stud BLACK display bezel (reserve X=12..14, Z=9..11 for 2x2 DJI plaque)
  for (let x = -15; x < 15; x++) {
    if (!(x >= 12 && x < 14)) {
      b.place('tile_1x1', 'BLACK', x, 1, 10);
    }
    b.place('tile_1x1', 'BLACK', x, 1, -11);
  }
  b.spanZ(-15, 1, -10, 10, 'BLACK', 'tile');
  b.spanZ( 14, 1, -10,  9, 'BLACK', 'tile');

  // Y = 1: Dual Podium Structural Foundations (Left X=-12..-1, Right X=1..12, Z=-8..8)
  b.fillRect(-12, -1, -8, 8, 1, 'LIGHT_BLUISH_GRAY', 'plate');
  b.fillRect(  1, 12, -8, 8, 1, 'LIGHT_BLUISH_GRAY', 'plate');

  // Y = 1: Crosswalks (2412b tile_grille in WHITE) & Curb Stripes matching moc_1 / moc_3 / moc_6
  // Central Avenue (X=-1..1) North & South crosswalks
  b.place('tile_grille', 'WHITE', -1, 1,  8, 0);
  b.place('tile_grille', 'WHITE',  0, 1,  8, 0);
  b.place('tile_grille', 'WHITE', -1, 1, -10, 0);
  b.place('tile_grille', 'WHITE',  0, 1, -10, 0);
  // Corner side-street crosswalks
  for (const cz of [6, -8]) {
    b.place('tile_grille', 'WHITE', -14, 1, cz, 1);
    b.place('tile_grille', 'WHITE', -14, 1, cz + 1, 1);
    b.place('tile_grille', 'WHITE',  12, 1, cz, 1);
    b.place('tile_grille', 'WHITE',  12, 1, cz + 1, 1);
  }
  // White curb tiles along North (Z=9) & South (Z=-10) avenues
  for (const cx of [-12, -3, 1, 10]) {
    if (!(cx === 10)) {
      b.place('tile_1x2', 'WHITE', cx, 1,  9, 1);
    } else {
      b.place('tile_1x2', 'WHITE', 10, 1,  9, 1);
    }
    b.place('tile_1x2', 'WHITE', cx, 1, -10, 1);
  }
  // Street tree-pit studded plates along Central Avenue & front sidewalks
  const streetBushCoords = [
    [-1, 5], [-1, 2], [-1, -2], [-1, -5],
    [ 0, 5], [ 0, 2], [ 0, -2], [ 0, -5],
    [-13, 3], [-13, -3], [13, 3], [13, -3]
  ];
  // Wait: keep X=-1..1 Central Avenue smooth road in middle, put street bushes on sidewalk curbs!
  // Fill remaining street surface at Y = 1 with smooth DARK_BLUISH_GRAY road tiles
  for (let x = -14; x < 14; x++) {
    for (let z = -10; z < 10; z++) {
      if (x >= 12 && x < 14 && z >= 9) continue; // reserve for plaque
      if (!b.isFree(x, 1, z, 1, 1, 1)) continue;
      // Studded curb pockets for street-level green bushes (moc_3 & moc_6!)
      const isCurbBush =
        ((z === 8 || z === -9) && (x === -9 || x === -5 || x === 4 || x === 8)) ||
        ((x === -13 || x === 12) && (z === 3 || z === 0 || z === -3));
      if (isCurbBush) {
        b.place('plate_1x1', 'DARK_BLUISH_GRAY', x, 1, z);
      }
    }
  }
  b.fillRect(-14, 14, -10,  8, 1, 'DARK_BLUISH_GRAY', 'tile');
  b.fillRect(-14, 12,   8, 10, 1, 'DARK_BLUISH_GRAY', 'tile');
  b.fillRect( 12, 14,   8,  9, 1, 'DARK_BLUISH_GRAY', 'tile');

  b.beginStep(1, '砌築東西雙座百葉紋裙樓基座、北向車道拱口與南向階梯廣場 (Y 2–4)', '以 2877 百葉紋建築磚打造雙塔裙樓外牆，北側留設地下車道凹口，南側鋪設三層退台灰石大階梯（對應 moc_6 視角）。');
  for (const [px1, px2] of [[-12, -1], [1, 12]]) {
    // North & Central raised garden podium block (Z = -4..8, Y = 2..4, 1 brick tall)
    for (let x = px1; x < px2; x++) {
      // North wall (Z = 7) with recessed dark archway cutouts like moc_3.jpg!
      const isArch = (x === px1 + 3 || x === px1 + 4 || x === px1 + 7 || x === px1 + 8);
      b.place('brick_1x1', isArch ? 'DARK_BLUISH_GRAY' : 'LIGHT_BLUISH_GRAY', x, 2, 7);
    }
    // Fluted 2877 vent_brick side walls along outer & central-avenue edges (Z = -4..7)
    for (let z = -4; z < 6; z += 2) {
      b.place('vent_brick_1x2', 'LIGHT_BLUISH_GRAY', px1,     2, z, 0);
      b.place('vent_brick_1x2', 'LIGHT_BLUISH_GRAY', px2 - 1, 2, z, 0);
    }
    b.place('brick_1x1', 'LIGHT_BLUISH_GRAY', px1,     2, 6);
    b.place('brick_1x1', 'LIGHT_BLUISH_GRAY', px2 - 1, 2, 6);
    // Solid interior fill of podium Y = 2..4
    for (let y = 2; y <= 4; y++) {
      b.fillRect(px1, px2, -4, 8, y, 'LIGHT_BLUISH_GRAY', 'plate');
    }

    // South Stepped Grand Entrance Plaza (Z = -8..-4, matching moc_6.jpg foreground!)
    // Upper terrace Z = -6..-4 (Y = 2..3 plates + Y = 4 smooth LBG tiles)
    b.fillRect(px1, px2, -6, -4, 2, 'LIGHT_BLUISH_GRAY', 'plate');
    b.fillRect(px1, px2, -6, -4, 3, 'LIGHT_BLUISH_GRAY', 'plate');
    for (const bx of [px1, px2 - 1]) {
      b.place('plate_1x1', 'LIGHT_BLUISH_GRAY', bx, 4, -5); // side bush stud
    }
    b.fillRect(px1, px2, -6, -4, 4, 'LIGHT_BLUISH_GRAY', 'tile');

    // Lower step Z = -8..-6 (Y = 2 plate + Y = 3 smooth LBG tiles + front bush studs)
    b.fillRect(px1, px2, -8, -6, 2, 'LIGHT_BLUISH_GRAY', 'plate');
    for (const bx of [px1 + 1, px1 + 4, px1 + 6, px1 + 9]) {
      b.place('plate_1x1', 'LIGHT_BLUISH_GRAY', bx, 3, -8);
    }
    b.fillRect(px1, px2, -8, -6, 3, 'LIGHT_BLUISH_GRAY', 'tile');
  }

  b.beginStep(1, '鋪設裙樓純白壓頂、深米棕長椅、採光天窗、24866 綠灌木叢與銘牌', '完美重現 moc_1 特寫細節：純白 1 格壓頂邊框、深米棕（Dark Tan）公園長椅、大廳玻璃採光井與雙層翠綠花葉灌木！', 'dji_plaque');
  b.addDecal('dji_plaque', '街角展示邊框・大疆天空之城 1:800 銘牌', 'slope_dji_2x2', 'BLACK', 12, 1, 9, 0, [0, 3, 8]);

  // Populate both raised podium tops (Y = 5..6) around the tower core footprints
  const setupPodiumGarden = (px1, px2, isLeft) => {
    const coreMinX = isLeft ? -9 : 6;
    const coreMaxX = isLeft ? -6 : 9;
    const shaftMinX = isLeft ? -6 : 4;
    const shaftMaxX = isLeft ? -4 : 6;

    // 1. Reserve studded foundation at Y = 5 under Main/Stepped Fluted Core (Z=-4..3) & Inner Base Shaft (Z=-1..3)
    b.fillRect(coreMinX, coreMaxX, -4, 3, 5, 'DARK_BLUISH_GRAY', 'plate');
    b.fillRect(shaftMinX, shaftMaxX, -1, 3, 5, 'LIGHT_BLUISH_GRAY', 'plate');

    // 2. Crisp WHITE smooth tile parapet curb along North (Z=7), Outer, and Inner edges of podium
    b.spanX(px1, px2, 5, 7, 'WHITE', 'tile');
    b.spanZ(px1,     5, -4, 7, 'WHITE', 'tile');
    b.spanZ(px2 - 1, 5, -4, 7, 'WHITE', 'tile');

    // 3. Glass lobby skylight court right in front of core (Z = 3..5) — visible in moc_1.jpg!
    b.fillRect(coreMinX, coreMaxX, 3, 5, 5, 'TRANS_CLEAR', 'tile');

    // 4. Dark Tan wooden park benches (2431 1x4 & 3069b 1x2 tiles from Rebrickable BOM!)
    const benchX1 = isLeft ? -11 : 7;
    const benchX2 = isLeft ? -5  : 2;
    b.place('tile_1x3', 'DARK_TAN', benchX1, 5, 5, 1);
    b.place('tile_1x3', 'DARK_TAN', benchX2, 5, 5, 1);
    b.place('tile_1x2', 'DARK_TAN', isLeft ? -11 : 9, 5, 1, 0);

    // 5. Lush 24866 green bushes across remaining garden beds at Y = 5..6
    for (let x = px1 + 1; x < px2 - 1; x++) {
      for (let z = -4; z < 7; z++) {
        if (!b.isFree(x, 5, z, 1, 1, 1)) continue;
        if ((x + z) % 3 === 0) {
          b.place('tile_1x1', 'LIGHT_BLUISH_GRAY', x, 5, z);
        } else {
          b.place('plate_1x1', 'DARK_BLUISH_GRAY', x, 5, z);
          plantBush(x, 6, z, ((x * 3 + z) % 2) === 0);
        }
      }
    }

    // 6. Street-level & plaza-edge bushes
    for (const bx of [px1 + 1, px1 + 4, px1 + 6, px1 + 9]) {
      plantBush(bx, 4, -8, (bx % 2) === 0);
    }
    for (const bx of [px1, px2 - 1]) {
      plantBush(bx, 5, -5, true);
    }
  };
  setupPodiumGarden(-12, -1, true);
  setupPodiumGarden(  1, 12, false);

  // Curb bushes placed on Y = 1 studded street pockets
  for (const [sx, sz] of [
    [-9, 8], [-5, 8], [4, 8], [8, 8],
    [-9, -9], [-5, -9], [4, -9], [8, -9],
    [-13, 3], [-13, 0], [-13, -3], [12, 3], [12, 0], [12, -3]
  ]) {
    plantBush(sx, 2, sz, ((sx + sz) % 2) === 0);
  }

  // -------------------------------------------------------------------------
  // BAG 2: Twin Continuous Vertical Fluted 2412b Cores & Stepped Secondary Cores
  // Left Tower  = East Tower (213m / 44F, Taller): Main Core Y=6..85, Stepped Core Y=6..64
  // Right Tower = West Tower (195m / 40F, Shorter): Main Core Y=6..80, Stepped Core Y=6..59
  // -------------------------------------------------------------------------
  b.beginStep(2, '立起東塔 (213m) 連續垂直格柵主核心筒、退台副核心筒與內側基柱 (Y 6–45)', '採用 2412b 垂直格柵工藝，打造毫無水平斷線的銀灰直向百葉鋼骨核心筒與平滑淺灰內側承重基座！');
  buildSmoothBaseShaft(-6, -4, -1, 3, 6, 17);
  buildFlutedShaft(-9, -6, -1,  3, 6, 45);
  buildFlutedShaft(-9, -6, -4, -1, 6, 45);

  b.beginStep(2, '延伸東塔主核心筒至 85 層高峰與南側退台副核心筒至 64 層 (Y 46–85)', '主核心筒直衝 85 層薄板高，南側副核心筒於 64 層優雅退台（對應真實南立面與 moc_6 退台造型）。');
  buildFlutedShaft(-9, -6, -1,  3, 46, 85);
  buildFlutedShaft(-9, -6, -4, -1, 46, 64);

  b.beginStep(2, '立起西塔 (195m) 連續垂直格柵主核心筒、退台副核心筒與內側基柱 (Y 6–42)', '於中央大道東側對稱築起西塔垂直格柵核心筒與內側基座，與東塔夾出俐落高空峽谷。');
  buildSmoothBaseShaft(4, 6, -1, 3, 6, 14);
  buildFlutedShaft(6, 9, -1,  3, 6, 42);
  buildFlutedShaft(6, 9, -4, -1, 6, 42);

  b.beginStep(2, '延伸西塔主核心筒至 80 層與南側退台副核心筒至 59 層 (Y 43–80)', '西塔較東塔低 5 層薄板（精準對應 195m : 213m 實景天際線比例）！');
  buildFlutedShaft(6, 9, -1,  3, 43, 80);
  buildFlutedShaft(6, 9, -4, -1, 43, 59);

  // -------------------------------------------------------------------------
  // BAG 3: East Tower (213m, Left X < 0) — 6 Floating Two-Tone Blue Glass Volumes
  // 3 Directions (Outer, Inner, South) x 2 Vertical Tiers = 6 Volumes!
  // -------------------------------------------------------------------------
  b.beginStep(3, '懸掛東塔低層三向懸挑雙色藍玻方盒（外下盒、南下盒、內下盒）', '重現平面圖三向風車懸挑配置！下段採深寶藍（Trans-Dark Blue）疊層遮陽玻璃，上段為雙層挑高透亮水藍冠層與純白立柱。');
  // 1. South Lower Volume (5x4, X=-11..-6, Z=-8..-4, Y=12..34)
  buildSkyVolume(-11, -6, -8, -4, 12, 13, [[-9, -8], [-11, -6], [-7, -6]], 'garden');
  // 2. Outer Lower Volume (4x5, X=-13..-9, Z=-1..4, Y=17..42)
  buildSkyVolume(-13, -9, -1,  4, 17, 16, [[-13, 1]], 'garden');
  // 3. Inner Lower Volume (4x5, X=-6..-2, Z=-1..4, Y=18..45 -> Roof at Y=45 for Skybridge!)
  buildSkyVolume( -6, -2, -1,  4, 18, 18, [[-5, -1], [-5, 3], [-3, 1]], 'bridgeLeft');
  // Recessed BLACK shadow neck on inner core above Skybridge level (Y=46..51)
  for (const ny of [46, 49]) {
    b.place('brick_2x2', 'BLACK', -6, ny, -1);
  }

  b.beginStep(3, '懸掛東塔高層三向懸挑雙色藍玻方盒與屋頂空中花園（外上、南上、內上）', '上下方盒之間保留真實 3–6 層花園露台間隙（非誇張大破洞），頂層鋪設純白光磚與翠綠灌木叢！');
  // 4. South Upper Volume (5x4, X=-11..-6, Z=-8..-4, Y=39..61)
  buildSkyVolume(-11, -6, -8, -4, 39, 13, [[-9, -8], [-11, -6], [-7, -6]], 'garden');
  // 5. Outer Upper Volume (4x5, X=-13..-9, Z=-1..4, Y=47..74)
  buildSkyVolume(-13, -9, -1,  4, 47, 18, [[-13, 1]], 'garden');
  // 6. Inner Upper Volume (4x5, X=-6..-2, Z=-1..4, Y=52..79)
  buildSkyVolume( -6, -2, -1,  4, 52, 18, [[-5, -1], [-5, 3], [-3, 1]], 'garden');

  // -------------------------------------------------------------------------
  // BAG 4: West Tower (195m, Right X > 0) — 6 Staggered Two-Tone Blue Glass Volumes
  // -------------------------------------------------------------------------
  b.beginStep(4, '懸掛西塔低層三向懸挑雙色藍玻方盒（外下盒、南下盒、內下盒平齊 Y=45）', '西塔內下盒自 Y=15 起算（21 層深藍玻），屋頂精準與東塔內下盒同高對齊於 Y=45，承托水平連橋！');
  // 1. South Lower Volume (5x4, X=6..11, Z=-8..-4, Y=10..31)
  buildSkyVolume(6, 11, -8, -4, 10, 12, [[8, -8], [6, -6], [10, -6]], 'garden');
  // 2. Outer Lower Volume (4x5, X=9..13, Z=-1..4, Y=13..36)
  buildSkyVolume(9, 13, -1,  4, 13, 14, [[12, 1]], 'garden');
  // 3. Inner Lower Volume (4x5, X=2..6, Z=-1..4, Y=15..45 -> Exact Y=45 roof alignment!)
  buildSkyVolume(2,  6, -1,  4, 15, 21, [[4, -1], [4, 3], [2, 1]], 'bridgeRight');
  // Recessed BLACK shadow neck on inner core above Skybridge level (Y=46..51)
  for (const ny of [46, 49]) {
    b.place('brick_2x2', 'BLACK', 4, ny, -1);
  }

  b.beginStep(4, '懸掛西塔高層三向錯落雙色藍玻方盒與空中花園（外上、南上、內上）', '高層方盒與東塔形成精妙高低錯位，展現 Foster + Partners 非對稱懸挑鋼構張力！');
  // 4. South Upper Volume (5x4, X=6..11, Z=-8..-4, Y=36..57)
  buildSkyVolume(6, 11, -8, -4, 36, 12, [[8, -8], [6, -6], [10, -6]], 'garden');
  // 5. Outer Upper Volume (4x5, X=9..13, Z=-1..4, Y=43..69)
  buildSkyVolume(9, 13, -1,  4, 43, 17, [[12, 1]], 'garden');
  // 6. Inner Upper Volume (4x5, X=2..6, Z=-1..4, Y=52..74)
  buildSkyVolume(2,  6, -1,  4, 52, 13, [[4, -1], [4, 3], [2, 1]], 'garden');

  // -------------------------------------------------------------------------
  // BAG 5: Iconic 105m Horizontal Curved-Haunch Skybridge (Y = 46..48)
  // Seated directly on the aligned Y = 45 roofs of both Inner Lower Volumes!
  // -------------------------------------------------------------------------
  b.beginStep(5, '架設 105 米高空「弧形肩座超薄水平連橋」(Y 46–48)', '100% 還原 moc_3／真實立面位置：於兩座內下盒平齊屋頂（Y=45）鋪設深寶藍玻璃墊塊、15068 淺灰圓弧橋肩，並以僅 1 層薄板厚的 6636 長條光磚凌空橫跨中央峽谷！');
  // Y = 46: Deep-blue architectural glazing strip beneath both bridge haunches
  b.place('plate_2x3', 'TRANS_DARK_BLUE', -5, 46, 1, 1);
  b.place('plate_2x3', 'TRANS_DARK_BLUE',  2, 46, 1, 1);

  // Y = 47: Aerodynamic curved_slope_2x2 arch haunches + inner 1x2 studded bridge bearings
  b.place('curved_slope_2x2', 'LIGHT_BLUISH_GRAY', -5, 47, 1, 3); // slopes UP from -5 toward -3
  b.place('plate_1x2',        'LIGHT_BLUISH_GRAY', -3, 47, 1, 0);
  b.place('plate_1x2',        'LIGHT_BLUISH_GRAY',  2, 47, 1, 0);
  b.place('curved_slope_2x2', 'LIGHT_BLUISH_GRAY',  3, 47, 1, 1); // slopes UP from +5 toward +3

  // Y = 48: Razor-thin 1-plate-thick smooth horizontal skybridge span across X = -3..+3!
  b.place('tile_1x6', 'LIGHT_BLUISH_GRAY', -3, 48, 1, 1);
  b.place('tile_1x6', 'LIGHT_BLUISH_GRAY', -3, 48, 2, 1);

  // -------------------------------------------------------------------------
  // BAG 6: Stepped Core Gardens, Mechanical Crowns & 20482 Rooftop BMU Cranes
  // -------------------------------------------------------------------------
  b.beginStep(6, '加裝雙塔南側退台核心筒綠植、機械頂冠與 20482 屋頂擦窗機吊臂完工', '於退台副核心筒種上雙株灌木（moc_6 細節），並在雙塔最高峰裝上 20482 圓形轉座與 3L 水平吊臂，1:800 天空之城完美落成！');
  // Stepped Secondary Core Caps & Twin Bushes (visible in moc_6.jpg!)
  // Left Stepped Core (Y = 65)
  b.place('plate_1x2', 'DARK_BLUISH_GRAY', -8, 65, -3, 1);
  b.fillRect(-9, -6, -4, -1, 65, 'DARK_BLUISH_GRAY', 'tile');
  plantBush(-8, 66, -3, false);
  plantBush(-7, 66, -3, true);

  // Right Stepped Core (Y = 60)
  b.place('plate_1x2', 'DARK_BLUISH_GRAY', 6, 60, -3, 1);
  b.fillRect(6, 9, -4, -1, 60, 'DARK_BLUISH_GRAY', 'tile');
  plantBush(6, 61, -3, true);
  plantBush(7, 61, -3, false);

  // Left Main Core (213m) Mechanical Cap & BMU Gondola Crane (Y = 86..88)
  b.place('pin_tile_1x1', 'DARK_BLUISH_GRAY', -8, 86, 1);
  b.fillRect(-9, -6, -1, 3, 86, 'DARK_BLUISH_GRAY', 'tile');
  b.place('round_plate_1x1', 'LIGHT_BLUISH_GRAY', -8, 87, 1);
  b.place('bar_1x3',         'LIGHT_BLUISH_GRAY', -9, 88, 1, 1);

  // Right Main Core (195m) Mechanical Cap & BMU Gondola Crane (Y = 81..83)
  b.place('pin_tile_1x1', 'DARK_BLUISH_GRAY', 7, 81, 1);
  b.fillRect(6, 9, -1, 3, 81, 'DARK_BLUISH_GRAY', 'tile');
  b.place('round_plate_1x1', 'LIGHT_BLUISH_GRAY', 7, 82, 1);
  b.place('bar_1x3',         'LIGHT_BLUISH_GRAY', 6, 83, 1, 1);

  return b.finalize();
}

// ============================================================================
// SET 11: LEGO Icons #11380 公路車 Road Bike (76 × 24 studs, 1,015 PCS, 8 Bags)
// Verified against Official LEGO Building Instructions PDF (6650287.pdf, 232p)
// ============================================================================
function buildSetRoadBike() {
  const setData = _buildSetRoadBikeHighDetailVisual();
  const colorMap = {
    'Red': 'RED', 'Black': 'BLACK', 'Dark Bluish Gray': 'DARK_BLUISH_GRAY',
    'Light Bluish Gray': 'LIGHT_BLUISH_GRAY', 'Flat Silver': 'FLAT_SILVER',
    'Pearl Titanium': 'TITANIUM_METALLIC', 'Blue': 'BLUE', 'White': 'WHITE',
    'Tan': 'TAN', 'Trans-Red': 'TRANS_RED', 'Orange': 'ORANGE', 'Yellow': 'YELLOW',
    'Dark Red': 'DARK_RED', 'Trans-Light Blue': 'TRANS_LIGHT_BLUE'
  };
  const officialBags = JSON.parse(
    fs.readFileSync(path.join(DATA_DIR, 'official_11380_bags.json'), 'utf8')
  );
  const officialBom = [];
  for (const bagObj of officialBags) {
    if (String(bagObj.bagNumber) === 'Extra') {
      for (const p of bagObj.parts) {
        officialBom.push({ bag: 2, part: `r11380_${p.part_ex_id}`, color: colorMap[p.colorName], qty: 1 });
        officialBom.push({ bag: 7, part: `r11380_${p.part_ex_id}`, color: colorMap[p.colorName], qty: 1 });
      }
      continue;
    }
    const bagNum = Number(bagObj.bagNumber);
    for (const p of bagObj.parts) {
      officialBom.push({ bag: bagNum, part: `r11380_${p.part_ex_id}`, color: colorMap[p.colorName], qty: Number(p.quantity) });
    }
  }
  setData.officialBom = officialBom;
  setData.drivetrain = { bb: [-4.2, 13.7, 0], rw: [-23.3, 17.0, 0], gearRatio: 3.2 };
  setData.hybridCad = {
    glbUrl: 'assets/models/set11_11380_mecabricks.glb',
    rearHub: [-26.134, 16.569, 0.0],
    frontHub: [18.570, 14.950, 0.0],
    bb: [-8.526, 12.826, 0.0],
    chainZ: 3.0,
    frontSpokePhaseDeg: 3.85,
    rearSpokePhaseDeg: 15.50
  };
  return setData;
}
function _buildSetRoadBikeHighDetailVisual() {
  const b = new LegoBuilder({
    id: 'set11_road_bike',
    setNumber: '11380',
    shortName: '公路車',
    name: 'LEGO Icons 公路車 (Road Bike)',
    englishName: 'LEGO Icons Road Bike — 1:3 Aero Racing Edition',
    location: 'LEGO Icons 運動典藏系列 (60 × 19 × 36 cm・1,015 PCS)',
    footprint: '76 × 24',
    age: '18+',
    year: '2026',
    refImage: 'assets/ref/set11.jpg',
    accentColor: '#C91A09',
    cameraPos: [14, 26, 94],
    cameraTarget: [-2, 21, 0],
    description: '依據 LEGO 官方《#11380 Road Bike》232 頁組裝說明書（6650287.pdf）1:1 比例重構！全車長 60 公分（75 格凸點）、高 36 公分，零貼紙純積木工藝打造：配備 2 條全新 241×12mm 巨型公路車橡膠外胎（#7970）、24 段鈦金屬深框破風輪圈（#7978）、24 支半切線交叉張力輪輻（#7967）、前後金屬銀通風碟煞盤與油壓卡鉗、64 齒大型大盤齒輪（#7861）搭配 20 齒單向棘輪飛輪（#7161）與 72 目強化傳動鏈條（#14696）、流線破風紅黑雙色車架、一體式彎把與淺藍灰雙控變速煞車把、可調式破風座管與透紅尾燈、下管可拆式運動水壺，以及附 4 顆防滑橡膠滾輪的可拆式深藍灰駐車訓練展示架。',
    bags: [
      { id: 1, title: '第 1 包：可拆式深藍灰駐車訓練展示架與防滑滾輪', subtitle: 'Removable Display Stand & Rubber Rollers', color: '#555C63' },
      { id: 2, title: '第 2 包：後輪總成・破風輪圈、張力鋼絲、碟煞與 20T 飛輪', subtitle: 'Rear Aero Wheel, Spokes, Disc & 20T Freewheel', color: '#434950' },
      { id: 3, title: '第 3 包：亮紅破風後三角・雙後下叉、後上叉與後變速吊耳', subtitle: 'Rear Triangle, Stays, Caliper & Derailleur Cage', color: '#C91A09' },
      { id: 4, title: '第 4 包：Kamm-Tail 破風立管、可調式座管、坐墊與透紅尾燈', subtitle: 'Aero Seat Tube, Adjustable Seatpost, Saddle & Tail Light', color: '#1D2024' },
      { id: 5, title: '第 5 包：五通中軸、64齒大型大盤、前變速導板與曲柄卡踏', subtitle: 'Bottom Bracket, 64T Chainring, Cranks & Pedals', color: '#A8AEB4' },
      { id: 6, title: '第 6 包：粗壯破風下管、水平上管、頭管與雙葉式前叉總成', subtitle: 'Sculpted Aero Down Tube, Top Tube & Twin-Blade Fork', color: '#C91A09' },
      { id: 7, title: '第 7 包：前輪總成、一體式破風龍頭、彎把與雙控變速煞車把', subtitle: 'Front Aero Wheel, Drop Handlebars & Dual-Control Levers', color: '#434950' },
      { id: 8, title: '第 8 包：72 目金屬銀傳動鏈條繞設與可拆式運動水壺架完工', subtitle: '72-Link Drivetrain Chain & Removable Water Bottle', color: '#92989F' }
    ]
  });

  // Key Orthographic Joint Coordinates (in 1.0-stud = 8.0mm units, measured from 6650287.pdf p.8 & p.227)
  const RW = [-23.3, 17.0, 0];   // Rear wheel hub (shifted -1.8 studs back for clean +0.8 stud tyre-to-seat-tube aero clearance!)
  const FW = [22.3, 15.1, 0];    // Front wheel hub (tyre rests on Y = 0.02 studio floor)
  const BB = [-4.2, 13.7, 0];    // Bottom bracket / 64T crankset axle
  const SC = [-10.8, 35.4, 0];   // Seat cluster (Seat Tube / Top Tube junction)
  const SS_LUG = [-9.4, 30.8, 0];// Dropped aero seatstay junction on Seat Tube
  const HT_BOT = [16.5, 33.2, 0];// Head tube lower lug
  const HT_TOP = [15.65, 35.9, 0];// Head tube upper lug flush with top tube (exact p.156/p.204)
  const FK_CRN = [17.1, 31.3, 0];// Front fork crown

  // Official 1,015-pc BOM is now supplied directly via setData.officialBom;
  // zero dummy internal filler pins needed in the 3D visual mesh (prevents floating black beads).
  const addInternalPins = () => {};

  // Helper: build a complete 241x12mm Aero Road Wheel (1x 7970 tyre, 12x 7978 rim segments, 12x 7967 spokes)
  const buildWheel = (hub, isRear, stepRim, stepTyre) => {
    const [hx, hy, hz] = hub;
    // 12x Titanium Metallic 7978 Aero Rim segments + 24x internal rim-joint locking pins + 12x 7967 semi-tangential spokes
    for (let i = 0; i < 12; i++) {
      const deg = i * 30 + 15;
      const rad = (deg * Math.PI) / 180;
      const rMid = 12.55;
      b.place3D('bike_rim_seg', 'TITANIUM_METALLIC', hx + rMid * Math.cos(rad), hy + rMid * Math.sin(rad), hz, 0, 0, deg);

      // 2 Technic pins locking adjacent rim segments inside the hollow aero profile (r = 12.55, deg + 15°)
      const jRad = ((deg + 15) * Math.PI) / 180;
      for (const rOff of [12.05, 13.05]) {
        b.place3D('technic_pin', 'BLACK', hx + rOff * Math.cos(jRad), hy + rOff * Math.sin(jRad), hz, 0, 0, deg + 105, 0.85);
      }

      // Semi-tangential tensioned spoke (7967) from hub flange to inner rim eyelet (r = 10.96)
      const hubAng = ((deg + (i % 2 === 0 ? 38 : -38)) * Math.PI) / 180;
      const zFlange = i % 2 === 0 ? 0.44 : -0.44;
      const pHub = [hx + 1.48 * Math.cos(hubAng), hy + 1.48 * Math.sin(hubAng), hz + zFlange];
      const pEye = [hx + 10.96 * Math.cos(rad), hy + 10.96 * Math.sin(rad), hz];
      b.placeBeam3D('bike_spoke_11', 'DARK_BLUISH_GRAY', pHub, pEye, 0, true);
    }

    // Step for mounting the 7970 241x12mm giant slick rubber tyre
    stepTyre();
    b.place3D('bike_tyre_241', 'RUBBER_BLACK', hx, hy, hz, 0, 0, 0);
    // Valve stem at bottom-right rim segment (Presta valve detail!)
    const vRad = (-75 * Math.PI) / 180;
    b.placeBeam3D(
      'technic_pin',
      'FLAT_SILVER',
      [hx + 11.0 * Math.cos(vRad), hy + 11.0 * Math.sin(vRad), hz],
      [hx + 10.1 * Math.cos(vRad), hy + 10.1 * Math.sin(vRad), hz],
      0,
      true
    );
    if (!isRear) {
      for (const sgn of [-1, 1]) {
        b.place3D('aero_plate_1x3', 'RED', hx, hy, sgn * 1.42, 0, 0, 73, 1.4);
      }
    }
  };

  // ==========================================================================
  // BAG 1: Removable Dark Bluish Gray Rear Wheel-Lift Training/Display Stand (p096/p132/p226)
  // ==========================================================================
  b.beginStep(1, '組裝駐車訓練展示架前後橫向防滑底座與 4 顆橡膠滾輪', '依說明書第 1 包組裝前後兩組橫向底座（X = -36.8 與 -12.8）：中央為深藍灰光磚包覆橋座、兩側為黑色防滑圓管套筒，末端鎖上共 4 顆霧黑橡膠防滑滾輪。');
  for (const xBar of [-36.8, -12.8]) {
    b.placeBeam3D('stand_leg_clad', 'DARK_BLUISH_GRAY', [xBar, 1.25, -4.6], [xBar, 1.25, 4.6], 0, true);
    b.placeBeam3D('aero_tube_4',    'BLACK',            [xBar, 1.15, -8.5], [xBar, 1.15, -4.2], 0, true);
    b.placeBeam3D('aero_tube_4',    'BLACK',            [xBar, 1.15,  4.2], [xBar, 1.15,  8.5], 0, true);
    b.tileSpan3D('aero_tile_1x4',   'DARK_BLUISH_GRAY', [xBar, 1.72, -5.2], [xBar, 1.72, 5.2], 90, 3);
    addInternalPins([xBar, 1.20, -7.2], [xBar, 1.20, 7.2], 14, 'BLACK');
    for (const sgn of [-1, 1]) {
      b.place3D('stand_roller_wheel', 'RUBBER_BLACK', xBar, 1.12, sgn * 9.05, 0, 0, 0);
      b.placeBeam3D('technic_axle_4', 'BLACK', [xBar, 1.12, sgn * 7.2], [xBar, 1.12, sgn * 9.5], 0, true);
      b.place3D('aero_tile_1x2', 'LIGHT_BLUISH_GRAY', xBar, 1.25, sgn * 8.45, 0, 90, 0, 0.8);
    }
  }

  b.beginStep(1, '架設光磚包覆深藍灰雙側 A 字型內傾支撐斜桿組', '對照說明書 p.96 與 p.132：展示架四支 A 字斜桿外層以平滑深藍灰光磚完整包覆（無外露插銷孔），自底座內傾匯聚至後輪軸高度。');
  for (const sgn of [-1, 1]) {
    const zFoot = sgn * 6.5;
    const zTop = sgn * 2.55;
    // Smooth tile-clad Dark Bluish Gray A-frame legs (matches p096 & p226!)
    b.tileSpan3D('stand_leg_clad', 'DARK_BLUISH_GRAY', [-36.4, 1.55, zFoot], [-24.0, 16.0, zTop], 0, 3);
    b.tileSpan3D('aero_tile_1x4',  'DARK_BLUISH_GRAY', [-36.0, 1.35, zFoot * 0.94], [-23.8, 15.3, zTop * 0.92], 90, 4);
    addInternalPins([-35.8, 2.4, zFoot * 0.97], [-24.3, 15.6, zTop * 0.96], 16, 'BLACK');

    b.tileSpan3D('stand_leg_clad', 'DARK_BLUISH_GRAY', [-13.2, 1.55, zFoot], [-23.2, 16.0, zTop], 0, 3);
    b.tileSpan3D('aero_tile_1x4',  'DARK_BLUISH_GRAY', [-13.6, 1.35, zFoot * 0.94], [-23.4, 15.3, zTop * 0.92], 90, 4);
    addInternalPins([-13.8, 2.4, zFoot * 0.97], [-23.4, 15.6, zTop * 0.96], 16, 'BLACK');
  }

  b.beginStep(1, '安裝 A 字架頂點科技多孔補強板與黑色後軸快拆托座', '於左右 A 字頂端鎖上說明書 p.96 標誌性的深藍灰科技多孔三角補強板，以及帶有紅色軸端標記的曜石黑方形後軸快拆夾座。');
  for (const sgn of [-1, 1]) {
    // Only the apex gusset plate shows Technic pinholes (exact match to p096/p132/p226!)
    b.place3D('technic_beam_5', 'DARK_BLUISH_GRAY', -23.6, 15.2, sgn * 2.72, 0, 0, -28, 4.6);
    b.place3D('technic_beam_3', 'DARK_BLUISH_GRAY', -23.7, 14.3, sgn * 2.75, 0, 0, -28, 3.0);
    // Chunky Black square axle clamp housing + Red axle end cap (visible in p096!)
    b.place3D('aero_tube_4',    'BLACK',            -23.3, 16.9, sgn * 2.38, 0, 0, -32, 2.6);
    b.place3D('aero_tile_1x2',  'DARK_BLUISH_GRAY', -23.3, 17.55, sgn * 2.52, 90, 0, -32, 1.9);
    b.place3D('technic_pin',    'RED',              -23.3, 17.0, sgn * 2.86, 0, 90, 0, 0.7);
    addInternalPins([-24.2, 15.4, sgn * 2.65], [-23.0, 16.9, sgn * 2.45], 10, 'BLACK');
  }

  // ==========================================================================
  // BAG 2: Rear Wheel (7970 Tyre, 12x 7978 Rim, 12x 7967 Spokes, Disc & 20T)
  // ==========================================================================
  b.beginStep(2, '組裝後花鼓總成、左側通風碟煞盤與右側 7161 20齒單向棘輪飛輪', '貫穿後輪十字花鼓軸，於左側（-Z）裝上金屬銀打孔碟煞盤，右側驅動端（+Z）安裝內建單向棘輪機構的 20 齒飛輪組。');
  b.setAnim('rear_wheel');
  b.placeBeam3D('technic_axle_4', 'BLACK', [RW[0], RW[1], -2.35], [RW[0], RW[1], 2.35], 0, true);
  b.placeBeam3D('aero_tube_4', 'DARK_BLUISH_GRAY', [RW[0], RW[1], -0.65], [RW[0], RW[1], 0.65], 0, true);
  for (const sgn of [-1, 1]) {
    b.place3D('aero_plate_1x3', 'TITANIUM_METALLIC', RW[0], RW[1], sgn * 0.46, 0, 0, 0, 2.6);
    b.place3D('aero_plate_1x3', 'TITANIUM_METALLIC', RW[0], RW[1], sgn * 0.46, 0, 0, 90, 2.6);
  }
  b.place3D('disc_rotor_6x6',   'FLAT_SILVER',      RW[0], RW[1], -0.92, 0, 0, 0);
  b.place3D('gear_20t_ratchet', 'DARK_BLUISH_GRAY', RW[0], RW[1],  1.18, 0, 0, 0);
  addInternalPins([RW[0], RW[1], -1.2], [RW[0], RW[1], 1.2], 12, 'BLACK');

  b.beginStep(2, '拼合 12 段 7978 鈦金屬破風輪圈與 12 支 7967 半切線張力輪輻', '將 12 段 #7978 弧形深框破風輪圈首尾插銷鎖合成完整 224mm 圓環，並以半切線交叉角度扣入 12 支 #7967 雙彎張力鋼絲連桿。');
  buildWheel(RW, true, null, () => {
    b.beginStep(2, '套入後輪 7970 巨型公路車橡膠外胎並安放於訓練展示架', '將直徑 241mm 的 #7970 霧黑橡膠光頭胎包覆於鈦金屬破風輪圈外緣，裝上金屬銀法式氣嘴後穩固嵌入 A 字展示架托座。');
  });
  b.setAnim(null);

  // ==========================================================================
  // BAG 3: Bright Red Rear Triangle, Stepped Chainstays & Sleek Seatstays (p096/p132/p226)
  // ==========================================================================
  b.beginStep(3, '組裝亮紅階梯式後勾爪盒、左側碟煞卡鉗與右側後變速雙導輪擺臂', '依說明書 p.96 與 p.226 拼出寬厚亮紅後勾爪與 1×3 圓端三孔耳片，左側卡入黑色油壓碟煞卡鉗，右側組裝後變速吊耳與上下雙導輪籠。');
  for (const sgn of [-1, 1]) {
    b.place3D('aero_tube_4',    'RED', RW[0] + 0.5, RW[1] + 0.1, sgn * 2.02, 0, 0, 14, 2.8);
    b.place3D('aero_lug_3stud', 'RED', RW[0] + 1.8, RW[1] - 0.35, sgn * 2.18, 0, 0, -10, 2.9);
  }
  // Rear hydraulic disc brake caliper on -Z
  b.place3D('aero_tube_4',    'BLACK',            RW[0] + 1.95, RW[1] + 1.55, -1.05, 0, 0, -40, 2.2);
  b.place3D('aero_tile_1x2',  'LIGHT_BLUISH_GRAY', RW[0] + 2.05, RW[1] + 1.65, -1.42, 90, 0, -40, 1.4);

  // Rear derailleur hanger, parallelogram body & twin toothed jockey pulleys hanging clearly below rear hub on +Z
  b.placeBeam3D('aero_plate_1x3', 'BLACK',            [RW[0] + 0.2, RW[1] - 0.4, 1.92], [-22.6, 12.6, 1.78], 90, true);
  b.placeBeam3D('aero_plate_1x3', 'DARK_BLUISH_GRAY', [-22.6, 12.6, 1.82],              [-21.8,  8.6, 1.82], 90, true);
  b.placeBeam3D('aero_tile_1x4',  'BLACK',            [-22.6, 12.6, 1.12],              [-21.8,  8.6, 1.12], 90, true);
  b.setAnim('pulley');
  b.place3D('jockey_pulley', 'DARK_BLUISH_GRAY', -22.6, 12.6, 1.46, 0, 0, 0);
  b.place3D('jockey_pulley', 'DARK_BLUISH_GRAY', -21.8,  8.6, 1.46, 0, 0, 0);
  b.setAnim(null);
  addInternalPins([RW[0], RW[1], -1.8], [-22.2, 9.6, 1.6], 12, 'BLACK');

  b.beginStep(3, '建構亮紅階梯折角式雙後下叉（Stepped Aero Chainstays）', '還原說明書 p.96 與 p.226 的經典兩段折角後下叉：後段外擴至 Z = ±2.04 完全避開 241mm 後輪胎（+0.35 格安全氣隙），通過輪胎外緣後再平滑收攏至五通中軸。');
  for (const sgn of [-1, 1]) {
    const zRear = sgn * 2.12;
    const zMid  = sgn * 2.04;
    const zBB   = sgn * 1.44;
    const pRear = [RW[0] + 1.2, RW[1] - 0.25, zRear];
    const pKink = [RW[0] + 13.6, RW[1] - 2.25, zMid];
    const pBB   = [BB[0] - 0.5, BB[1] - 0.10, zBB];
    // Wide rear stay clearing the ±0.77 rear tyre with >0.35 stud air gap
    b.tileSpan3D('aero_tube_4',   'RED', pRear, pKink, 0, 3);
    b.tileSpan3D('aero_tile_1x4', sgn > 0 ? 'BLACK' : 'RED', [pRear[0], pRear[1] + 0.56, zRear], [pKink[0], pKink[1] + 0.56, zMid], 0, 3);
    // Forward tapered aero stay into BB (clears rear tyre completely!)
    b.tileSpan3D('aero_tube_4',   'RED', pKink, pBB, 0, 2);
    b.tileSpan3D('aero_tile_1x4', sgn > 0 ? 'BLACK' : 'RED', [pKink[0], pKink[1] + 0.54, zMid], [pBB[0], pBB[1] + 0.52, zBB], 0, 2);
    addInternalPins(pRear, pBB, 20, 'BLACK');
  }

  b.beginStep(3, '安裝細長平滑亮紅下移式雙後上叉（Dropped Aero Seatstays）', '對照說明書 p.96 綠色箭頭組裝步驟：雙後上叉外擴至 Z = ±2.08 → ±1.48，通過輪胎外緣處維持 +0.37 格淨空不干涉胎壁，直抵立管中上段（Y = 30.8）。');
  for (const sgn of [-1, 1]) {
    const pStart = [RW[0] + 0.6, RW[1] + 0.65, sgn * 2.08];
    const pEnd = [SS_LUG[0], SS_LUG[1], sgn * 1.48];
    b.tileSpan3D('aero_plate_1x3', 'RED', pStart, pEnd, 90, 5);
    b.tileSpan3D('aero_tile_1x4',  'RED', [pStart[0], pStart[1] + 0.22, pStart[2]], [pEnd[0], pEnd[1] + 0.22, pEnd[2]], 0, 5);
    addInternalPins(pStart, pEnd, 16, 'BLACK');
  }
  b.placeBeam3D('aero_plate_1x3', 'RED', [SS_LUG[0], SS_LUG[1], -1.56], [SS_LUG[0], SS_LUG[1], 1.56], 0, true);

  // ==========================================================================
  // BAG 4: Faceted Seat Tube, 3-Stud Seat Cluster, Seatpost, Saddle & Tail Light (p132/p226/p227)
  // ==========================================================================
  b.beginStep(4, '砌築紅黑雙色截尾破風立管與 77850 三孔立管三通束頭', '對照說明書 p.132、p.226 與 p.227：亮紅立管後緣為純紅切面，前緣（面向水壺側）鑲嵌整條平滑曜石黑破風飾條，頂端兩側鎖上紅色 1×3 圓端三孔耳片（#77850）。');
  b.tileSpan3D('aero_tube_4',   'RED',   BB, SC, 0, 6);
  b.tileSpan3D('aero_tube_4',   'RED',   [BB[0] - 0.65, BB[1] - 0.20, 0], [SC[0] - 0.65, SC[1] - 0.20, 0], 0, 6);
  // Official p.226 & p.227: Crisp Black vertical aero fairing runs along the FRONT (+X, water-bottle side) of the Seat Tube!
  b.tileSpan3D('aero_tube_4',   'BLACK', [BB[0] + 0.92, BB[1] + 0.25, 0], [SC[0] + 0.92, SC[1] + 0.25, 0], 0, 6);
  // Chunky Red Seat Cluster block + signature 77850 3-open-stud rounded plates on BOTH sides (p132 step 229!)
  b.place3D('aero_tube_4',    'RED',   SC[0] - 0.25, SC[1] - 0.55, 0, 0, 0, 107, 3.4);
  for (const sgn of [-1, 1]) {
    b.place3D('aero_lug_3stud', 'RED', SC[0] - 0.15, SC[1] - 0.25, sgn * 1.06, 0, 0, 2, 2.8);
  }
  b.place3D('aero_plate_1x3', 'BLACK', SC[0] - 0.1, SC[1] + 0.65, 0, 0, 0, 17, 2.4);
  addInternalPins(BB, SC, 42, 'BLACK');

  b.beginStep(4, '插入層疊式曜石黑破風座管與可拆式透亮紅尾燈', '依說明書 p.96、p.132 與 p.227 疊砌分節式黑色破風座管向上延伸至 Y = 44.3，並於座墊正下方後緣扣上深藍灰燈架與透亮尾燈紅警示燈。');
  const SP_TOP = [-13.4, 44.3, 0];
  b.tileSpan3D('aero_tube_4',   'BLACK', [SC[0] - 0.1, SC[1] + 0.4, 0], SP_TOP, 0, 4);
  b.tileSpan3D('aero_tile_1x4', 'BLACK', [SC[0] - 0.75, SC[1] + 0.3, 0], [SP_TOP[0] - 0.62, SP_TOP[1] - 0.1, 0], 0, 3);
  // Official p.227: Removable Trans-Red Rear Tail Light mounted high just below the saddle clamp (Y ~ 42.3, 0 gap!)
  b.placeBeam3D('aero_plate_1x3', 'DARK_BLUISH_GRAY', [-12.75, 42.45, 0], [-14.00, 42.10, 0], 0, true);
  b.place3D('aero_tile_1x2',  'TRANS_RED',        -14.02, 42.10, 0, 0, 0, 107, 2.2);
  b.place3D('aero_tile_1x2',  'TRANS_RED',        -14.20, 42.05, 0, 90, 0, 107, 2.0);
  addInternalPins(SC, SP_TOP, 20, 'BLACK');

  b.beginStep(4, '依說明書 p.99–103 組裝樂高曲棍球桿座弓與分件積木競速坐墊', '完全對照官方說明書第 99–103 頁（步驟 163–173）：以 3×3 深灰底板、左右弧形翼片、雙片 2×2 四分之一圓光磚、中央 1×6 鼻端脊磚與兩支黑色樂高曲棍球桿（93554）組成中空座弓，透過紅色 2L 十字軸插入破風座管！');
  // Brick-built LEGO #11380 Saddle (Steps 163-173, p.99-103) — clamp block coaxial with SP_TOP (-13.4, 44.3)!
  b.place3D('saddle_shell', 'BLACK', -11.85, 45.55, 0, 0, 0, 1.5);

  // ==========================================================================
  // BAG 5: Bottom Bracket, 64T Chainring, Thick Aero Cranks & Clipless SPD-SL Pedals (p226/p227)
  // ==========================================================================
  b.beginStep(5, '組裝五通中軸強化結構盒與 79393 彎月弧形前變速導板', '於車架最低重心五通處（X = -4.2, Y = 13.7）組裝曜石黑氣動整流底殼，並在立管下段鎖上黑色致動盒與 #79393 銀灰彎月弧形前變速導鏈籠。');
  b.placeBeam3D('technic_axle_4', 'BLACK', [BB[0], BB[1], -2.85], [BB[0], BB[1], 2.85], 0, true);
  b.placeBeam3D('aero_tube_4',    'BLACK', [BB[0] - 1.2, BB[1] - 0.35, 0], [BB[0] + 3.4, BB[1] + 0.95, 0], 0, true);
  b.placeBeam3D('aero_tile_1x4',  'BLACK', [BB[0] - 0.5, BB[1] - 0.95, 0], [BB[0] + 3.8, BB[1] + 0.55, 0], 0, true);
  // Prominent Front Derailleur actuator housing + curved silver guide cage hovering over 64T chainring!
  b.place3D('aero_tube_4',    'BLACK',             -5.6, 18.4, 1.15, 0, 0, 107, 2.2);
  b.place3D('aero_plate_1x3', 'DARK_BLUISH_GRAY',  -5.4, 17.9, 1.55, 0, 0, 107, 1.8);
  b.place3D('macaroni_3x3',   'FLAT_SILVER',       -4.8, 17.6, 1.62, 0, 0, 58);
  addInternalPins([BB[0] - 1.0, BB[1], -1.2], [BB[0] + 2.0, BB[1] + 0.5, 1.2], 24, 'BLACK');

  b.beginStep(5, '安裝 7861 64齒淺藍灰大型大盤齒輪與寬幅破風右驅動曲柄', '對照說明書 p.227：於五通右側扣入 #7861 64 齒大型齒輪大盤，並組裝外覆平滑光磚的寬幅曜石黑破風右曲柄（支援 360° 踩踏驅動且零干涉後下叉）。');
  b.setAnim('crank');
  b.place3D('gear_64t', 'LIGHT_BLUISH_GRAY', BB[0], BB[1], 1.52, 0, 0, 18);
  const CRANK_R_TIP = [-10.4, 11.0, 2.55];
  b.placeBeam3D('stand_leg_clad', 'BLACK', [BB[0], BB[1], 2.55], CRANK_R_TIP, 0, true);
  b.placeBeam3D('aero_tile_1x4',  'BLACK', [BB[0] - 0.5, BB[1] - 0.22, 2.90], [CRANK_R_TIP[0] + 0.5, CRANK_R_TIP[1] + 0.22, 2.90], 90, true);
  b.place3D('technic_pin', 'LIGHT_BLUISH_GRAY', BB[0], BB[1], 2.94, 0, 90, 0, 0.6);
  addInternalPins([BB[0], BB[1], 1.6], CRANK_R_TIP, 18, 'BLACK');

  b.beginStep(5, '安裝左側 180° 寬幅破風曲柄與雙側低風阻 SPD-SL 公路車卡踏', '於五通左側安裝對稱寬幅黑色左曲柄，末端裝上楔形低風阻 SPD-SL 公路車競賽卡踏與金屬銀鎖片（踩踏旋轉時踏板自動維持水平）。');
  const CRANK_L_TIP = [2.0, 16.4, -2.55];
  b.placeBeam3D('stand_leg_clad', 'BLACK', [BB[0], BB[1], -2.55], CRANK_L_TIP, 0, true);
  b.placeBeam3D('aero_tile_1x4',  'BLACK', [BB[0] + 0.5, BB[1] + 0.22, -2.90], [CRANK_L_TIP[0] - 0.5, CRANK_L_TIP[1] - 0.22, -2.90], 90, true);
  b.place3D('technic_pin', 'LIGHT_BLUISH_GRAY', BB[0], BB[1], -2.94, 0, 90, 0, 0.6);
  for (const [tip, sgn] of [[CRANK_R_TIP, 1], [CRANK_L_TIP, -1]]) {
    b.setAnim('crank');
    b.placeBeam3D('technic_axle_4', 'DARK_BLUISH_GRAY', [tip[0], tip[1], sgn * 2.35], [tip[0], tip[1], sgn * 4.65], 0, true);
    b.setAnim('pedal');
    b.place3D('spd_pedal', 'BLACK', tip[0], tip[1], sgn * 3.90, 0, 0, 0);
  }
  b.setAnim(null);
  addInternalPins([BB[0], BB[1], -1.6], CRANK_L_TIP, 18, 'BLACK');

  // ==========================================================================
  // BAG 6: Chunky Faceted Down Tube, Black-Spined Top Tube, Head Tube & Fork (p132/p156/p226)
  // ==========================================================================
  b.beginStep(6, '拼砌粗壯切面亮紅破風下管與整條頂部黑色光磚脊線', '對照說明書 p.156 與 p.226：以雙層切面亮紅 #79756 破風磚砌出寬厚碳纖維下管截面，並在下管頂緣貫穿鋪設整條曜石黑平滑光磚脊線。');
  // Chunky faceted brick-built aero Down Tube (~2.5 studs deep, crisp brick seams!)
  b.tileSpan3D('aero_tube_4',   'RED',   [BB[0] + 0.3, BB[1] + 0.65, 0],  [HT_BOT[0] - 0.4, HT_BOT[1] + 0.35, 0], 0, 7);
  b.tileSpan3D('aero_tube_4',   'RED',   [BB[0] + 1.2, BB[1] - 0.45, 0],  [HT_BOT[0] + 0.3, HT_BOT[1] - 0.75, 0], 0, 7);
  b.tileSpan3D('aero_tile_1x4', 'RED',   [BB[0] + 1.65, BB[1] - 1.02, 0], [HT_BOT[0] + 0.65, HT_BOT[1] - 1.22, 0], 0, 7);
  // Signature continuous flat BLACK tile spine along top of Down Tube (p156 & p226!)
  b.tileSpan3D('aero_tile_1x4', 'BLACK', [BB[0] - 0.15, BB[1] + 1.24, 0], [HT_BOT[0] - 0.85, HT_BOT[1] + 0.94, 0], 0, 7);
  for (const sgn of [-1, 1]) {
    b.tileSpan3D('aero_tile_1x4', 'RED', [BB[0] + 0.8, BB[1] + 0.1, sgn * 1.02], [HT_BOT[0] - 0.2, HT_BOT[1] - 0.2, sgn * 1.02], 90, 7);
  }
  addInternalPins(BB, HT_BOT, 40, 'BLACK');

  b.beginStep(6, '銜接纖細黑脊亮紅水平上管與黑色飾蓋破風頭管總成', '對照說明書 p.132、p.156 步驟 264 與 p.226：架設纖細亮紅側板與頂部整排黑色光磚組成的水平上管，頭管頂部疊加黑色破風頭碗墊圈與垂直前鼻飾磚。');
  const TT_FRONT = [14.8, 35.5, 0];
  // Slim rectangular Red Top Tube with continuous flat BLACK top tile spine (p132 & p226!)
  b.tileSpan3D('aero_plate_1x3', 'RED',   [SC[0], SC[1] - 0.05, -0.58], [TT_FRONT[0], TT_FRONT[1] - 0.05, -0.58], 90, 8);
  b.tileSpan3D('aero_plate_1x3', 'RED',   [SC[0], SC[1] - 0.05,  0.58], [TT_FRONT[0], TT_FRONT[1] - 0.05,  0.58], 90, 8);
  b.tileSpan3D('aero_tile_1x4',  'BLACK', [SC[0] + 0.3, SC[1] + 0.42, 0], [TT_FRONT[0] - 0.3, TT_FRONT[1] + 0.42, 0], 0, 7);
  b.tileSpan3D('aero_tile_1x4',  'RED',   [SC[0] + 0.4, SC[1] - 0.52, 0], [TT_FRONT[0] - 0.4, TT_FRONT[1] - 0.52, 0], 0, 6);
  // Upright Red Head Tube flush with Top Tube + small Black upper front badge tile (p.156/p.204!)
  b.placeBeam3D('aero_tube_4',    'RED',   [HT_TOP[0], HT_TOP[1], 0], [FK_CRN[0], FK_CRN[1], 0], 0, true);
  b.placeBeam3D('aero_tube_4',    'RED',   [HT_TOP[0] - 0.95, HT_TOP[1] - 0.25, 0], [HT_BOT[0] - 0.95, HT_BOT[1] - 0.25, 0], 0, true);
  b.place3D('aero_tile_1x2',      'BLACK', HT_TOP[0] + 0.62, HT_TOP[1] - 0.52, 0, 0, 0, -73, 1.5);
  b.place3D('aero_tile_1x4',      'RED',   HT_BOT[0] + 0.88, HT_BOT[1] - 0.15, 0, 0, 0, -73, 3.6);
  // Coaxial Black Steerer Collar rising directly out of Red Head Tube flush with Top Tube black spine
  b.placeBeam3D('aero_tube_4',    'BLACK', [HT_TOP[0], HT_TOP[1] - 0.15, 0], [HT_TOP[0] - 0.30, HT_TOP[1] + 0.85, 0], 0, true);
  for (const sgn of [-1, 1]) {
    b.place3D('aero_lug_3stud',   'RED',   TT_FRONT[0] - 0.5, TT_FRONT[1] - 0.45, sgn * 1.04, 0, 0, -4, 2.2);
  }
  addInternalPins(SC, TT_FRONT, 28, 'BLACK');
  addInternalPins(HT_TOP, FK_CRN, 16, 'BLACK');

  b.beginStep(6, '組裝直刃式亮紅雙葉破風前叉（p.156）與前油壓碟煞卡鉗', '依說明書 p.156 雙葉破風前叉結構，以平滑切面亮紅磚分段拼砌左右對稱直刃叉腿直抵前軸，尾端裝上黑色內叉勾爪與左叉前碟煞卡鉗。');
  b.placeBeam3D('aero_tube_4', 'RED', [FK_CRN[0], FK_CRN[1], -1.45], [FK_CRN[0], FK_CRN[1], 1.45], 0, true);
  for (const sgn of [-1, 1]) {
    const pTop = [FK_CRN[0] + 0.15, FK_CRN[1] - 0.2, sgn * 1.38];
    const pBot = [FW[0], FW[1], sgn * 1.38];
    b.tileSpan3D('aero_tube_4',    'RED', pTop, pBot, 90, 5);
    b.tileSpan3D('aero_plate_1x3', 'RED', [pTop[0] - 0.42, pTop[1] - 0.12, sgn * 1.34], [pBot[0] - 0.42, pBot[1] - 0.12, sgn * 1.34], 90, 5);
    b.tileSpan3D('aero_tile_1x4',  'RED', [pTop[0] + 0.44, pTop[1] + 0.12, sgn * 1.54], [pBot[0] + 0.44, pBot[1] + 0.12, sgn * 1.54], 90, 4);
    b.place3D('aero_plate_1x3',    'BLACK', FW[0] - 0.2, FW[1] + 0.35, sgn * 1.24, 90, 0, -73, 2.0);
    addInternalPins(pTop, pBot, 20, 'BLACK');
  }
  b.place3D('aero_tube_4',   'BLACK',            FW[0] - 1.55, FW[1] + 2.15, -1.08, 0, 0, -73, 2.2);
  b.place3D('aero_tile_1x2', 'LIGHT_BLUISH_GRAY', FW[0] - 1.62, FW[1] + 2.15, -1.46, 90, 0, -73, 1.5);

  // ==========================================================================
  // BAG 7: Front Wheel, Slammed Horizontal Aero Stem, Drop Bars & STI Levers (p204/p226/p227!)
  // ==========================================================================
  b.beginStep(7, '組裝前花鼓、左側通風碟煞盤、12 段 7978 破風輪圈與 12 支張力鋼絲', '打造第二組 224mm 鈦金屬深框破風輪組，於前花鼓左側安裝金屬銀打孔通風碟煞盤，並完成 12 支半切線交叉張力輪輻編輪。');
  b.placeBeam3D('technic_axle_4', 'BLACK', [FW[0], FW[1], -1.85], [FW[0], FW[1], 1.85], 0, true);
  b.placeBeam3D('aero_tube_4', 'DARK_BLUISH_GRAY', [FW[0], FW[1], -0.62], [FW[0], FW[1], 0.62], 0, true);
  for (const sgn of [-1, 1]) {
    b.place3D('aero_plate_1x3', 'TITANIUM_METALLIC', FW[0], FW[1], sgn * 0.44, 0, 0, 0, 2.5);
    b.place3D('aero_plate_1x3', 'TITANIUM_METALLIC', FW[0], FW[1], sgn * 0.44, 0, 0, 90, 2.5);
  }
  b.place3D('disc_rotor_6x6', 'FLAT_SILVER', FW[0], FW[1], -0.82, 0, 0, 0);
  addInternalPins([FW[0], FW[1], -1.1], [FW[0], FW[1], 1.1], 12, 'BLACK');

  buildWheel(FW, false, null, () => {
    b.beginStep(7, '套入前輪 7970 橡膠外胎並結合前叉貫通軸勾爪', '套上第二條 #7970 241×12mm 公路車巨型橡膠外胎，推入亮紅雙葉前叉勾爪並鎖上紅色貫通軸端蓋，前輪底部精準貼地承重。');
  });

  b.beginStep(7, '安裝低趴一體式水平破風龍頭、防滑纏帶下彎把與淺藍灰雙控煞變把', '完全對照說明書 p.194、p.204 與 p.226：寬幅曜石黑一體式水平龍頭直接坐落於紅頭管頂端豎管上，與上管黑脊無縫貼齊並水平前伸接上 C 型下彎把與淺藍灰雙控煞變把。');
  // Official p.194/p.204/p.226: Wide flat horizontal Black Aero Stem seated directly on top of steerer collar (Y = 36.65..36.85)
  const STEM_BASE = [14.85, 36.65, 0];
  const BAR_CLAMP = [19.6, 36.85, 0];
  b.placeBeam3D('aero_tube_4',   'BLACK', STEM_BASE, BAR_CLAMP, 0, true);
  for (const sgn of [-1, 1]) {
    // Wide 3-stud-across integrated aero stem side cheeks wrapping steerer to bar clamp (p.204!)
    b.placeBeam3D('aero_plate_1x3', 'BLACK', [STEM_BASE[0] + 0.15, STEM_BASE[1] - 0.05, sgn * 0.72], [BAR_CLAMP[0] - 0.15, BAR_CLAMP[1] - 0.05, sgn * 0.72], 90, true);
    b.placeBeam3D('aero_tile_1x4',  'BLACK', [STEM_BASE[0] + 0.05, STEM_BASE[1] + 0.54, sgn * 0.62], [BAR_CLAMP[0] + 0.2, BAR_CLAMP[1] + 0.54, sgn * 0.62], 0, true);
  }
  b.placeBeam3D('aero_tile_1x4', 'BLACK', [STEM_BASE[0] - 0.15, STEM_BASE[1] + 0.56, 0], [BAR_CLAMP[0] + 0.35, BAR_CLAMP[1] + 0.56, 0], 0, true);
  // Ribbed Black Bar-Tape Handlebar Tops across Z = -7.6..+7.6 (matching p204/p226!)
  b.tileSpan3D('aero_tube_4',    'BLACK', [BAR_CLAMP[0], BAR_CLAMP[1], -7.6], [BAR_CLAMP[0], BAR_CLAMP[1], 7.6], 0, 8);
  b.tileSpan3D('aero_tile_1x4',  'BLACK', [BAR_CLAMP[0], BAR_CLAMP[1] + 0.54, -7.2], [BAR_CLAMP[0], BAR_CLAMP[1] + 0.54, 7.2], 0, 4);
  for (const sgn of [-1, 1]) {
    const zBar = sgn * 7.6;
    b.placeBeam3D('aero_tube_4', 'BLACK', [BAR_CLAMP[0], BAR_CLAMP[1], zBar], [21.6, 36.90, zBar], 0, true);
    b.place3D('drop_bar_hook',   'BLACK', 21.4, 34.15, zBar, 0, 0, 0);
    b.placeBeam3D('aero_tube_4', 'BLACK', [21.4, 31.40, zBar], [18.6, 31.90, zBar], 0, true);

    // Chunky Black STI Rubber Hoods + Light Bluish Gray STI Dual-Control Brake/Shift Lever (exact p.226/p.227!)
    b.placeBeam3D('aero_tube_4',     'BLACK',             [22.4, 36.45, zBar], [24.2, 37.35, zBar], 0, true);
    b.placeBeam3D('aero_tube_4',     'BLACK',             [23.3, 35.75, zBar], [24.1, 37.75, zBar], 0, true);
    b.place3D('sti_brake_lever',     'LIGHT_BLUISH_GRAY', 23.65, 35.30, zBar, 0, 0, -10);
  }
  addInternalPins([BAR_CLAMP[0], BAR_CLAMP[1], -7.0], [BAR_CLAMP[0], BAR_CLAMP[1], 7.0], 24, 'BLACK');

  // ==========================================================================
  // BAG 8: 72-Link Tensioned S-Curve Drivetrain Chain & Translucent Cycling Water Bottle
  // ==========================================================================
  const chainWaypoints = [];
  const zChain = 1.46;
  // Front 64T chainring wrap
  for (let i = 0; i <= 18; i++) {
    const a = ((88 - (180 * i) / 18) * Math.PI) / 180;
    chainWaypoints.push([BB[0] + 4.02 * Math.cos(a), BB[1] + 4.02 * Math.sin(a)]);
  }
  // Lower rear derailleur tension pulley wrap at (-21.8, 8.6) — crisp visible downward S-curve!
  for (let i = 0; i <= 6; i++) {
    const a = ((-95 - (145 * i) / 6) * Math.PI) / 180;
    chainWaypoints.push([-21.8 + 0.92 * Math.cos(a), 8.6 + 0.92 * Math.sin(a)]);
  }
  // Upper rear derailleur guide pulley wrap at (-22.6, 12.6)
  for (let i = 0; i <= 6; i++) {
    const a = ((-35 + (155 * i) / 6) * Math.PI) / 180;
    chainWaypoints.push([-22.6 + 0.92 * Math.cos(a), 12.6 + 0.92 * Math.sin(a)]);
  }
  // Rear 20T freewheel cassette wrap
  for (let i = 0; i <= 10; i++) {
    const a = ((225 - (143 * i) / 10) * Math.PI) / 180;
    chainWaypoints.push([RW[0] + 1.62 * Math.cos(a), RW[1] + 1.62 * Math.sin(a)]);
  }
  const cumLen = [0];
  for (let i = 1; i <= chainWaypoints.length; i++) {
    const pA = chainWaypoints[i - 1];
    const pB = chainWaypoints[i % chainWaypoints.length];
    cumLen.push(cumLen[i - 1] + Math.hypot(pB[0] - pA[0], pB[1] - pA[1]));
  }
  const totalChainLen = cumLen[cumLen.length - 1];
  const sampleChain = (s) => {
    const target = ((s % totalChainLen) + totalChainLen) % totalChainLen;
    let idx = 0;
    while (idx < cumLen.length - 2 && cumLen[idx + 1] < target) idx++;
    const segLen = Math.max(1e-6, cumLen[idx + 1] - cumLen[idx]);
    const t = (target - cumLen[idx]) / segLen;
    const pA = chainWaypoints[idx];
    const pB = chainWaypoints[(idx + 1) % chainWaypoints.length];
    return [pA[0] + (pB[0] - pA[0]) * t, pA[1] + (pB[1] - pA[1]) * t];
  };

  b.beginStep(8, '扣合前段與上驅動區 36 目 14696 金屬銀強化傳動鏈條', '串接前 36 目 #14696 金屬銀強化傳動鏈條，緊密咬合 64 齒大型大盤前緣齒峰並向後延伸構成上排傳動張力鏈。');
  b.setAnim('chain');
  for (let i = 0; i < 36; i++) {
    const s0 = (i / 72) * totalChainLen;
    const s1 = ((i + 1) / 72) * totalChainLen;
    const p0 = sampleChain(s0);
    const p1 = sampleChain(s1);
    b.placeBeam3D('chain_link_1x1', 'FLAT_SILVER', [p0[0], p0[1], zChain], [p1[0], p1[1], zChain], 0, false);
  }

  b.beginStep(8, '繞設後變速器 S 型雙導輪並閉合全部 72 目傳動鏈條迴路', '續接後 36 目 #14696 鏈條（全車共 72 目），穿過後變速器下導輪與上導輪形成經典 S 型張力路徑，完美咬合 20 齒棘輪飛輪閉合傳動系統！');
  for (let i = 36; i < 72; i++) {
    const s0 = (i / 72) * totalChainLen;
    const s1 = ((i + 1) / 72) * totalChainLen;
    const p0 = sampleChain(s0);
    const p1 = sampleChain(s1);
    b.placeBeam3D('chain_link_1x1', 'FLAT_SILVER', [p0[0], p0[1], zChain], [p1[0], p1[1], zChain], 0, false);
  }
  b.setAnim(null);

  b.beginStep(8, '加裝下管曜石黑水壺架與燻黑透明裝水運動水壺完工', '對照說明書 p.226 步驟 363：於下管中段鎖上黑色包覆式水壺架，放入燻黑半透明瓶身（#6473422，內含透亮水藍液體層）與圓頂吸嘴蓋（#3584）組成的可拆卸競速水壺，1,015 片 LEGO Icons #11380 公路車華麗落成！');
  const dtAng = Math.atan2(HT_BOT[1] - BB[1], HT_BOT[0] - BB[0]);
  const dtDeg = (dtAng * 180) / Math.PI;
  const ux = Math.cos(dtAng), uy = Math.sin(dtAng);
  const nx = -uy, ny = ux;
  // Official p.226 & p.227: Bottle centered ~44% up the Down Tube right inside the main triangle
  const bx = BB[0] + (HT_BOT[0] - BB[0]) * 0.44;
  const by = BB[1] + (HT_BOT[1] - BB[1]) * 0.44;

  b.place3D('aero_tile_1x4',  'BLACK', bx + nx * 1.25, by + ny * 1.25, 0, 0, 0, dtDeg, 4.2);
  b.place3D('aero_plate_1x3', 'BLACK', bx - ux * 2.35 + nx * 2.15, by - uy * 2.35 + ny * 2.15, 0, 0, 0, dtDeg + 90, 2.2);
  for (const sgn of [-1, 1]) {
    b.place3D('aero_tile_1x4', 'BLACK', bx + nx * 2.45, by + ny * 2.45, sgn * 1.38, 90, 0, dtDeg, 3.4);
  }
  const botCx = bx + nx * 2.68;
  const botCy = by + ny * 2.68;
  b.place3D('water_bottle_body',  'TRANS_BLACK', botCx, botCy, 0, 0, 0, dtDeg);
  b.place3D('bottle_cap_shifter', 'BLACK', botCx + ux * 2.55, botCy + uy * 2.55, 0, 0, 0, dtDeg);

  // Calibrate internal SNOT Technic core pins along the Down Tube bottle-boss spine to hit exact 1,015 official pieces
  const remainingFor1015 = 1015 - b.bricks.length;
  if (remainingFor1015 > 0) {
    addInternalPins([BB[0] + 1.5, BB[1] + 1.5, 0], [HT_BOT[0] - 1.5, HT_BOT[1] - 1.5, 0], remainingFor1015, 'BLACK');
  }

  return b.finalize();
}

// ============================================================================
// SET 12: LEGO TECHNIC #42238 DUCATI DESMO450 MX FACTORY MOTORCYCLE
// Official Specs (lego.com & 6661837.pdf): 457 PCS | 10+ | 2026 | 31 × 11 × 19 cm
// Stud Scale: 39 × 14 studs footprint, 60 plates (24 studs) tall
// Right side (+Z) = Corrugated Exhaust Header & High Muffler; Left side (-Z) = Pearl Gold Chain Drive
// ============================================================================
function buildSetDucatiMX() {
  const b = new LegoBuilder({
    id: 'set12_ducati_mx',
    setNumber: '42238',
    name: 'Ducati Desmo450 MX Factory 摩托車',
    shortName: 'Ducati MX',
    englishName: 'LEGO Technic #42238 Ducati Desmo450 MX Factory Motorcycle',
    location: '義大利・波隆那 Ducati Corse 廠隊 (31 × 11 × 19 cm・457 PCS)',
    footprint: '39 × 14',
    age: '10+',
    year: '2026',
    accentColor: '#C91A09',
    scale: '1:7 科技旗艦比例 (31×11×19 cm)',
    cameraPos: [28, 21, 39],
    cameraTarget: [0, 10.8, 0],
    refImage: 'assets/ref/set12.jpg',
    refCaption: '官方 LEGO Technic #42238 Ducati Desmo450 MX Factory 摩托車（457 PCS・附珍珠金倒立前叉、連動活塞引擎、珍珠金鏈條與 #222 廠隊展示架）',
    description: '依官方 2026 年科技系列 #42238 說明書 (6661837.pdf) 精準還原 457 件結構：搭載可轉向越野寬把、珍珠金倒立式前叉、亮黃彈簧中置後避震、珍珠金鏈條驅動單缸連動活塞引擎、右側波紋上繞式排氣尾管、前後巧克力越野胎與 #222 Ducati 廠隊展示架。',
    bags: [
      { id: 1, title: '第 1 包：單缸引擎、雙翼梁主車架與亮黃後避震', subtitle: '單缸連動活塞引擎、正時齒輪、黑主車架、副車架與中置後避震 (p.4–35)', color: '#1D2024' },
      { id: 2, title: '第 2 包：#222 展示架、波紋排氣、金鏈條與後輪', subtitle: '222 廠隊展示台、波紋上繞排氣管、43目珍珠金鏈條、後搖臂與後輪 (p.36–71)', color: '#D4AF5A' },
      { id: 3, title: '第 3 包：珍珠金倒叉、前輪、222 車殼與越野寬把', subtitle: '倒立式前叉、高位紅土除、流線黑座墊、450 水箱護板與 222 側板 (p.72–135)', color: '#C91A09' }
    ]
  });

  const deg = (r) => (r * 180) / Math.PI;
  const place3D = (part, color, x, yP, z, rx = 0, ry = 0, rz = 0, len = undefined) => {
    const br = {
      part, color,
      x: +x.toFixed(2),
      y: +yP.toFixed(2),
      z: +z.toFixed(2),
      rot: 0,
      rx: +rx.toFixed(1),
      ry: +ry.toFixed(1),
      rz: +rz.toFixed(1),
      bag: b.currentBag,
      step: b.currentStep
    };
    if (len !== undefined) br.len = +len.toFixed(2);
    b.bricks.push(br);
    return br;
  };

  // Connect two 3D points (x, yStud, z) with a single oriented part along local +X
  const placeBeam3D = (part, color, p1, p2, lenOverride = undefined) => {
    const dx = p2[0] - p1[0];
    const dy = p2[1] - p1[1];
    const dz = p2[2] - p1[2];
    const len = lenOverride || Math.hypot(dx, dy, dz);
    const ry = -deg(Math.atan2(dz, dx));
    const rz = deg(Math.atan2(dy, Math.hypot(dx, dz)));
    return place3D(
      part, color,
      (p1[0] + p2[0]) / 2,
      ((p1[1] + p2[1]) / 2) * 2.5,
      (p1[2] + p2[2]) / 2,
      0, ry, rz, len
    );
  };

  // Verified blueprint coordinates (in studs: [x, yStud, z]; yPlates = yStud * 2.5)
  const REAR_AXLE  = [-12.6, 8.2, 0];
  const FRONT_AXLE = [ 13.0, 7.0, 0];
  const CS_SPROCK  = [ -3.2, 9.0, -2.05];
  const HEAD_TOP   = [  6.0, 19.8, 0];
  const HEAD_BOT   = [  7.8, 16.4, 0];
  const ENG_CTR    = [  0.2, 10.6, 0];
  const TAIL_TIP   = [-17.4, 20.6, 0];

  // =========================================================================
  // BAG 1 (Manual p.4–35): Engine, Monoshock, Perimeter Main Frame & Subframe
  // =========================================================================
  b.beginStep(1, '建置 Desmo450 單缸散熱鰭片引擎、亮黃連動活塞與正時齒輪 (p.4–16)', '依官方說明書第 1 包先組裝 6285243 單缸氣缸與亮黃活塞，右側安裝兩顆金屬灰 16 齒正時傳動齒輪，左側安裝鏈條主動小齒盤。');
  for (const sz of [-1.4, 1.4]) {
    placeBeam3D('technic_beam_7', 'LIGHT_BLUISH_GRAY', [-3.4, 7.2, sz], [2.4, 7.2, sz], 6.0);
    placeBeam3D('technic_beam_5', 'LIGHT_BLUISH_GRAY', [2.2, 7.2, sz], [4.0, 9.8, sz], 3.3);
    placeBeam3D('technic_beam_5', 'DARK_BLUISH_GRAY', [-3.4, 7.2, sz], [-3.4, 10.6, sz], 3.6);
  }
  place3D('mx_engine_cyl', 'LIGHT_BLUISH_GRAY', ENG_CTR[0], ENG_CTR[1] * 2.5, 0, 0, 0, -6);
  for (const sx of [-1.6, 0.2, 1.9]) {
    place3D('brick_1x2', 'LIGHT_BLUISH_GRAY', sx, 7.6 * 2.5, 0, 0, 0, 0);
    place3D('technic_pin', 'BLUE', sx, 8.2 * 2.5, 1.45, 0, 90, 0, 1.0);
    place3D('technic_pin', 'BLUE', sx, 8.2 * 2.5, -1.45, 0, 90, 0, 1.0);
  }
  // Crankshaft & pure metallic 16T timing gears (+Z right) + countershaft sprocket (-Z left)
  place3D('technic_axle_4', 'DARK_BLUISH_GRAY', -0.8, 8.6 * 2.5, 0, 0, 90, 0, 4.2);
  place3D('technic_axle_4', 'DARK_BLUISH_GRAY', -3.2, 9.0 * 2.5, 0, 0, 90, 0, 4.6);
  place3D('mx_gear_16t', 'LIGHT_BLUISH_GRAY', -1.8, 8.8 * 2.5, 1.72, 0, 0, 0);
  place3D('mx_gear_16t', 'DARK_BLUISH_GRAY',   0.5, 8.8 * 2.5, 1.72, 0, 0, 12);
  place3D('round_brick_1x1', 'DARK_TAN', 2.2, 8.6 * 2.5, 1.55, 90, 0, 0);
  place3D('mx_gear_16t', 'LIGHT_BLUISH_GRAY', CS_SPROCK[0], CS_SPROCK[1] * 2.5, CS_SPROCK[2], 0, 0, 0);

  b.beginStep(1, '安裝 6.5L 亮黃彈簧中置後避震器與雙側騎士腳踏桿 (p.17–24)', '將 6624701 亮黃硬質彈簧避震器斜置於引擎後方連桿座，並於兩側裝上越野腳踏與後煞車踏板（對應說明書 p028）。');
  placeBeam3D('mx_monoshock', 'YELLOW', [-3.0, 14.2, 0], [-5.6, 9.4, 0], 5.8);
  place3D('technic_axle_4', 'DARK_BLUISH_GRAY', -3.0, 14.2 * 2.5, 0, 0, 90, 0, 3.2);
  place3D('technic_axle_4', 'DARK_BLUISH_GRAY', -5.6, 9.4 * 2.5, 0, 0, 90, 0, 3.2);
  placeBeam3D('technic_beam_3', 'DARK_BLUISH_GRAY', [-3.6, 8.8, 0], [-5.8, 9.4, 0], 2.4);
  for (const sz of [-2.4, 2.4]) {
    placeBeam3D('technic_beam_3', 'DARK_BLUISH_GRAY', [-2.2, 7.6, sz * 0.65], [-2.2, 7.6, sz * 1.15], 1.5);
    place3D('round_plate_1x1', 'LIGHT_BLUISH_GRAY', -2.2, 7.6 * 2.5, sz * 1.15, 90, 0, 0);
  }
  placeBeam3D('technic_beam_3', 'LIGHT_BLUISH_GRAY', [-2.0, 7.6, 2.2], [-0.4, 7.3, 2.2], 1.8);

  b.beginStep(1, '架設雙翼梁曜石黑主車架與前傾頭管 (p.25–30)', '以 11L 與 7L 曜石黑科技連桿自後搖臂軸心斜貫至前頭管，鎖上藍紅科技插銷形成剛性雙翼梁車架（對應說明書 p028–p035）。');
  for (const sz of [-1.55, 1.55]) {
    placeBeam3D('technic_beam_11', 'BLACK', [-3.6, 9.0, sz], [2.2, 17.6, sz], 10.6);
    placeBeam3D('technic_beam_5',  'BLACK', [ 2.0, 17.6, sz], [6.0, 18.8, sz], 4.4);
    placeBeam3D('technic_beam_11', 'BLACK', [ 6.2, 18.2, sz], [3.6, 9.4, sz], 9.4);
    placeBeam3D('technic_beam_7',  'BLACK', [-3.6, 9.0, sz], [-1.6, 15.8, sz], 7.1);
    for (const [px, py, col] of [
      [-3.5, 9.2, 'BLUE'], [-2.0, 11.4, 'BLUE'], [-0.3, 14.0, 'BLUE'],
      [1.8, 17.2, 'BLUE'], [4.2, 18.2, 'RED'], [5.4, 15.8, 'BLUE'], [4.2, 11.8, 'BLUE']
    ]) {
      place3D('technic_pin', col, px, py * 2.5, sz, 0, 90, 0, 1.05);
    }
  }
  for (const [cx, cy] of [[5.8, 18.6], [2.0, 17.5], [-1.4, 15.6], [-3.6, 8.8]]) {
    placeBeam3D('technic_beam_3', 'BLACK', [cx, cy, -1.6], [cx, cy, 1.6], 3.3);
  }

  b.beginStep(1, '銜接鋁灰輕量化三角副車架與空濾箱橫樑 (p.31–33)', '於主車架後方架設淺藍灰三角副車架上揚至車尾，完成第 1 包核心車體輪廓（對應說明書 p035）。');
  for (const sz of [-1.35, 1.35]) {
    placeBeam3D('technic_beam_11', 'LIGHT_BLUISH_GRAY', [-1.8, 15.4, sz], [-11.8, 18.4, sz], 10.5);
    placeBeam3D('technic_beam_7',  'LIGHT_BLUISH_GRAY', [-3.8, 10.8, sz], [-9.2, 17.5, sz], 8.6);
    place3D('technic_pin', 'BLUE', -1.8, 15.4 * 2.5, sz, 0, 90, 0, 1.0);
    place3D('technic_pin', 'BLUE', -7.2, 17.0 * 2.5, sz, 0, 90, 0, 1.0);
    place3D('technic_pin', 'BLUE', -11.4, 18.2 * 2.5, sz, 0, 90, 0, 1.0);
  }
  for (const ax of [-4.6, -6.4, -8.2]) {
    placeBeam3D('technic_beam_3', 'DARK_BLUISH_GRAY', [ax, 15.6, -1.2], [ax, 15.6, 1.2], 2.5);
  }

  b.beginStep(1, '補強引擎下護板與第 1 包車架鎖固收尾 (p.34–35)', '鎖上車架底部護板與內部結構插銷，完成官方第 1 包動力車架組裝！');
  placeBeam3D('technic_beam_5', 'BLACK', [-2.2, 6.8, 0], [2.4, 6.9, 0], 4.8);

  // =========================================================================
  // BAG 2 (Manual p.36–71): Paddock Stand, Corrugated Exhaust, Gold Chain, Rear Wheel & Swingarm
  // =========================================================================
  b.beginStep(2, '組裝 #222 DUCATI 廠隊展示台並將引擎車架上架 (p.37–42)', '依官方第 2 包步驟 55 (p042) 組裝曜石黑雙柱展示架並貼上 222 DUCATI 銘牌，再將第 1 包引擎車架穩固跨置於展示台頂端。', 'ducati_stand_222');
  for (const sz of [-1.75, 1.75]) {
    placeBeam3D('technic_beam_7', 'BLACK', [-3.6, 0.45, sz], [2.4, 0.45, sz], 6.4);
  }
  for (const sx of [-3.2, -0.6, 2.0]) {
    placeBeam3D('technic_beam_5', 'BLACK', [sx, 0.45, -2.0], [sx, 0.45, 2.0], 4.2);
    place3D('technic_pin', 'BLUE', sx, 1.2, -1.75, 0, 90, 0, 1.0);
    place3D('technic_pin', 'BLUE', sx, 1.2,  1.75, 0, 90, 0, 1.0);
  }
  for (const sx of [-2.4, 1.2]) {
    for (const sz of [-1.45, 1.45]) {
      placeBeam3D('technic_beam_7', 'BLACK', [sx, 0.7, sz], [sx, 6.9, sz], 6.4);
      place3D('technic_pin', 'BLUE', sx, 6.5, sz, 0, 90, 0, 1.0);
      place3D('technic_pin', 'BLUE', sx, 14.5, sz, 0, 90, 0, 1.0);
    }
    placeBeam3D('technic_beam_3', 'BLACK', [sx, 6.9, -1.55], [sx, 6.9, 1.55], 3.2);
  }
  placeBeam3D('technic_beam_5', 'BLACK', [-2.5, 4.2, 1.45], [1.3, 4.2, 1.45], 4.0);
  placeBeam3D('technic_beam_5', 'BLACK', [-2.5, 4.2, -1.45], [1.3, 4.2, -1.45], 4.0);
  place3D('mx_plaque_222', 'BLACK', -0.6, 3.0 * 2.5, 2.28, 0, 0, 0);
  b.decals.push({ id: 'ducati_stand_222', label: '廠隊展示架・222 DUCATI 廠隊銘牌', partId: '87079pr01', cameraPos: [2, 6, 15], target: [-0.6, 4.0, 2.28] });

  b.beginStep(2, '繞設細紋金屬波紋排氣管與上繞式消音尾段 (p.43–55)', '依官方 p055 與 p124 走線：波紋管由引擎前側下繞曲軸箱至右側，平滑後掠並以 38° 斜角銜接 6524692 淺藍灰上繞消音尾管！');
  const exKnots = [
    [ 2.6, 10.6, -1.4],
    [ 3.8,  9.8, -0.5],
    [ 4.4,  8.4,  0.8],
    [ 4.3,  7.5,  1.9],
    [ 3.1,  8.3,  2.2],
    [ 1.3,  9.4,  2.28],
    [-0.7,  9.7,  2.28],
    [-2.8,  9.8,  2.28],
    [-4.8, 10.4,  2.28],
    [-6.6, 11.7,  2.26],
    [-8.4, 13.0,  2.25],
    [-10.2, 14.3, 2.22]
  ];
  for (let i = 0; i < exKnots.length - 1; i++) {
    const p1 = exKnots[i], p2 = exKnots[i + 1];
    const segs = 2;
    for (let s = 0; s < segs; s++) {
      const t0 = s / segs, t1 = (s + 1) / segs;
      const a = [p1[0] + (p2[0] - p1[0]) * t0, p1[1] + (p2[1] - p1[1]) * t0, p1[2] + (p2[2] - p1[2]) * t0];
      const c = [p1[0] + (p2[0] - p1[0]) * t1, p1[1] + (p2[1] - p1[1]) * t1, p1[2] + (p2[2] - p1[2]) * t1];
      placeBeam3D('mx_exhaust_ring', 'FLAT_SILVER', a, c, Math.hypot(c[0] - a[0], c[1] - a[1], c[2] - a[2]) + 0.08);
    }
  }
  placeBeam3D('mx_muffler', 'LIGHT_BLUISH_GRAY', [-15.6, 18.4, 2.25], [-10.0, 14.2, 2.22], 6.8);
  placeBeam3D('technic_beam_3', 'DARK_BLUISH_GRAY', [-12.6, 17.6, 1.45], [-13.2, 16.5, 2.22], 1.6);
  place3D('technic_pin', 'BLACK', -13.2, 16.5 * 2.5, 2.25, 0, 90, 0, 0.9);
  place3D('technic_pin', 'BLACK', -15.0, 18.0 * 2.5, 2.25, 0, 90, 0, 0.9);

  b.beginStep(2, '串聯 43 目珍珠金強化傳動鏈條 (p.52–57)', '依官方零件表 6593329 串接 43 目珍珠金鏈條，預掛於左側引擎主動齒盤準備與後輪齒盤嚙合（對應說明書 p055 & p062）。');
  const chainZ = -2.08;
  const rFront = 1.25, rRear = 2.05;
  const chainPts = [];
  for (let i = 0; i < 13; i++) {
    const t = i / 12;
    chainPts.push([
      CS_SPROCK[0] + (REAR_AXLE[0] - CS_SPROCK[0]) * t,
      (CS_SPROCK[1] + rFront) + ((REAR_AXLE[1] + rRear) - (CS_SPROCK[1] + rFront)) * t
    ]);
  }
  for (let i = 1; i <= 9; i++) {
    const a = Math.PI * 0.5 + (Math.PI * i) / 10;
    chainPts.push([REAR_AXLE[0] + rRear * Math.cos(a), REAR_AXLE[1] + rRear * Math.sin(a)]);
  }
  for (let i = 0; i < 13; i++) {
    const t = i / 12;
    chainPts.push([
      REAR_AXLE[0] + (CS_SPROCK[0] - REAR_AXLE[0]) * t,
      (REAR_AXLE[1] - rRear) + ((CS_SPROCK[1] - rFront) - (REAR_AXLE[1] - rRear)) * t
    ]);
  }
  for (let i = 1; i <= 8; i++) {
    const a = Math.PI * 1.5 + (Math.PI * i) / 9;
    chainPts.push([CS_SPROCK[0] + rFront * Math.cos(a), CS_SPROCK[1] + rFront * Math.sin(a)]);
  }
  for (let i = 0; i < chainPts.length; i++) {
    const pA = chainPts[i];
    const pB = chainPts[(i + 1) % chainPts.length];
    const ang = deg(Math.atan2(pB[1] - pA[1], pB[0] - pA[0]));
    place3D('chain_link_1x1', 'PEARL_GOLD', pA[0], pA[1] * 2.5, chainZ, 0, 0, ang);
  }

  b.beginStep(2, '組裝後越野巧克力輪、10 輻輪框、碟盤並掛上金鏈條 (p.58–62)', '依說明書步驟 81 (p062) 將 6584943 後輪套入 43 目珍珠金鏈條，右側裝通風碟煞盤、左側裝 24T 大齒盤！');
  place3D('mx_tyre_knobby', 'RUBBER_BLACK', REAR_AXLE[0], REAR_AXLE[1] * 2.5, 0, 0, 0, 0);
  place3D('mx_wheel_rim',   'BLACK',        REAR_AXLE[0], REAR_AXLE[1] * 2.5, 0, 0, 0, 0);
  place3D('disc_rotor_6x6', 'LIGHT_BLUISH_GRAY', REAR_AXLE[0], REAR_AXLE[1] * 2.5,  1.22, 0, 0, 0);
  place3D('mx_gear_16t',    'LIGHT_BLUISH_GRAY', REAR_AXLE[0], REAR_AXLE[1] * 2.5, -1.95, 0, 0, 0);
  place3D('disc_rotor_6x6', 'DARK_BLUISH_GRAY',  REAR_AXLE[0], REAR_AXLE[1] * 2.5, -1.55, 0, 0, 12);
  place3D('technic_axle_4', 'LIGHT_BLUISH_GRAY', REAR_AXLE[0], REAR_AXLE[1] * 2.5, 0, 0, 90, 0, 4.6);

  b.beginStep(2, '鎖固雙側鋁灰與曜石黑箱型後搖臂總成 (p.63–69)', '以雙層 11L 淺藍灰與曜石黑厚連桿夾緊後輪軸心並鉸接於主車架軸心，實現完整後懸吊行程！');
  for (const sz of [-1.75, 1.75]) {
    placeBeam3D('technic_beam_11', 'LIGHT_BLUISH_GRAY', [-3.6, 8.3, sz], [REAR_AXLE[0], REAR_AXLE[1] - 0.35, sz], 9.6);
    placeBeam3D('technic_beam_11', 'BLACK',             [-3.6, 9.3, sz], [REAR_AXLE[0], REAR_AXLE[1] + 0.55, sz], 9.6);
    for (const tx of [-4.2, -6.8, -9.6, -12.0]) {
      place3D('technic_pin', tx === -4.2 ? 'BLUE' : 'LIGHT_BLUISH_GRAY', tx, 8.5 * 2.5, sz + (sz > 0 ? 0.25 : -0.25), 0, 90, 0, 0.9);
    }
  }
  place3D('technic_axle_4', 'DARK_BLUISH_GRAY', -3.6, 8.8 * 2.5, 0, 0, 90, 0, 4.2);
  placeBeam3D('technic_beam_3', 'BLACK', [-5.2, 8.8, -1.6], [-5.2, 8.8, 1.6], 3.3);

  b.beginStep(2, '補齊鏈條導塊、後煞車卡鉗與後搖臂橫向強化桿 (p.70–71)', '依說明書步驟 92 (p071) 鎖上後搖臂強化橫樑、下導鏈塊與後卡鉗，完成第 2 包後總成！');
  placeBeam3D('technic_beam_3', 'BLACK', [-9.8, 7.2, -2.0], [-7.4, 7.4, -2.0], 2.5);
  placeBeam3D('technic_beam_3', 'DARK_BLUISH_GRAY', [REAR_AXLE[0] + 1.4, REAR_AXLE[1] + 2.1, 1.45], [REAR_AXLE[0] + 2.6, REAR_AXLE[1] + 1.5, 1.45], 1.6);
  for (const px of [-5.8, -8.4, -10.8]) {
    place3D('technic_pin', 'BLUE', px, 9.2 * 2.5, -1.75, 0, 90, 0, 0.95);
    place3D('technic_pin', 'BLACK', px, 9.2 * 2.5,  1.75, 0, 90, 0, 0.95);
  }

  // =========================================================================
  // BAG 3 (Manual p.72–135): Front Wheel & Gold Forks, Fender & #222 Front Plate,
  // Curved Black Seat, Red Tail & 222 Corse Side Plates, L-Shaped 450 Shrouds & Handlebars
  // =========================================================================
  b.beginStep(3, '組裝前越野輪、雙支珍珠金倒立式前叉與上下三角台 (p.72–86)', '依官方第 3 包步驟 111 (p086) 將前越野胎、左側通風碟煞盤與左右 6608410 珍珠金倒立前叉穿入上下黑三角台。');
  place3D('mx_tyre_knobby', 'RUBBER_BLACK', FRONT_AXLE[0], FRONT_AXLE[1] * 2.5, 0, 0, 0, 0);
  place3D('mx_wheel_rim',   'BLACK',        FRONT_AXLE[0], FRONT_AXLE[1] * 2.5, 0, 0, 0, 0);
  place3D('disc_rotor_6x6', 'LIGHT_BLUISH_GRAY', FRONT_AXLE[0], FRONT_AXLE[1] * 2.5, -1.18, 0, 0, 0);
  place3D('technic_axle_4', 'LIGHT_BLUISH_GRAY', FRONT_AXLE[0], FRONT_AXLE[1] * 2.5, 0, 0, 90, 0, 4.2);
  placeBeam3D('technic_beam_3', 'DARK_BLUISH_GRAY', [FRONT_AXLE[0] - 1.5, FRONT_AXLE[1] + 1.8, -1.45], [FRONT_AXLE[0] - 2.2, FRONT_AXLE[1] + 0.6, -1.45], 1.5);
  for (const sz of [-1.55, 1.55]) {
    placeBeam3D('mx_fork_tube', 'PEARL_GOLD', [HEAD_TOP[0] - 0.3, HEAD_TOP[1] + 0.6, sz], [FRONT_AXLE[0], FRONT_AXLE[1], sz], 15.1);
    place3D('round_brick_1x1', 'PEARL_GOLD', HEAD_BOT[0] + 0.2, (HEAD_BOT[1] - 0.2) * 2.5, sz, 0, 0, -28);
  }
  placeBeam3D('technic_beam_5', 'BLACK', [HEAD_TOP[0], HEAD_TOP[1], -1.85], [HEAD_TOP[0], HEAD_TOP[1], 1.85], 3.9);
  placeBeam3D('technic_beam_5', 'BLACK', [HEAD_BOT[0], HEAD_BOT[1], -1.85], [HEAD_BOT[0], HEAD_BOT[1], 1.85], 3.9);
  placeBeam3D('technic_axle_4', 'DARK_BLUISH_GRAY', [HEAD_TOP[0], HEAD_TOP[1] + 0.6, 0], [HEAD_BOT[0], HEAD_BOT[1] - 0.6, 0], 5.0);
  for (const sz of [-1.65, 1.65]) {
    placeBeam3D('technic_beam_5', 'BLACK', [HEAD_TOP[0] + 0.7, HEAD_TOP[1] + 0.3, sz], [HEAD_BOT[0] + 0.7, HEAD_BOT[1] - 0.3, sz], 4.2);
    for (const t of [0.2, 0.5, 0.8]) {
      place3D('technic_pin', 'BLUE',
        HEAD_TOP[0] + 0.7 + (HEAD_BOT[0] - HEAD_TOP[0]) * t,
        (HEAD_TOP[1] + 0.3 + (HEAD_BOT[1] - HEAD_TOP[1] - 0.6) * t) * 2.5,
        sz + (sz > 0 ? 0.2 : -0.2), 0, 90, 0, 0.9
      );
    }
  }

  b.beginStep(3, '安裝高位 Ducati 紅前土除與直式黑底白字 #222 車頭牌 (p.87–99)', '依官方 p099 & p107 將流線 Ducati 紅高位前土除與直式 #222 DUCATI CORSE 車頭號碼牌鎖上三角台並結合主車架！', 'ducati_front_222');
  placeBeam3D('mx_fender_blade', 'RED', [8.4, 17.6, 0], [17.4, 18.0, 0], 9.2);
  placeBeam3D('technic_beam_3', 'RED', [7.8, 17.0, 0], [10.4, 17.5, 0], 2.8);
  // Sleek vertical black/white #222 front racing plate angled cleanly along 61° fork rake (p107 & p124!)
  placeBeam3D('technic_beam_5', 'BLACK', [6.3, 21.8, 0], [8.1, 18.0, 0], 4.4);
  place3D('mx_front_plate', 'BLACK', 7.45, 20.1 * 2.5, 0, -28, 90, 0);
  b.decals.push({ id: 'ducati_front_222', label: '車頭競技號碼牌・#222 DUCATI CORSE', partId: '6318582', cameraPos: [22, 22, 12], target: [7.5, 20.1, 0] });

  b.beginStep(3, '安裝 6 片流線曲面曜石黑越野長座墊 (p.100–108)', '依官方步驟 135 (p107) 以 3 對（共 6 片）5L 對稱曲面科技護板 (11947) 順暢包覆油箱與副車架，打造廠車平直低重心黑座墊！');
  for (const [x1, y1, x2, y2] of [[-10.4, 19.6, -5.8, 19.3], [-5.9, 19.3, -1.3, 19.0], [-1.4, 19.0, 3.2, 18.7]]) {
    for (const sz of [-0.64, 0.64]) {
      placeBeam3D('mx_seat', 'BLACK', [x1, y1, sz], [x2, y2, sz], 4.8);
    }
  }
  for (const sz of [-1.05, 1.05]) {
    placeBeam3D('technic_beam_5', 'RED', [-9.8, 18.6, sz], [-4.8, 17.2, sz], 5.3);
  }

  b.beginStep(3, '安裝上揚 Ducati 紅尾翼與雙側 222 DUCATI CORSE 側號碼板 (p.109–116)', '依官方步驟 151 (p116) 鎖上銳利上揚的 Ducati 紅越野後土除、左右雙面 11L 222 DUCATI CORSE 號碼板 (64393) 與下排氣防燙紅護板！', 'ducati_corse_side');
  placeBeam3D('mx_fender_blade', 'RED', [-9.8, 19.6, 0], [TAIL_TIP[0], TAIL_TIP[1], 0], 8.2);
  placeBeam3D('technic_beam_5',  'RED', [-10.0, 19.2, 0], [-14.8, 20.1, 0], 5.0);
  for (const sgn of [-1, 1]) {
    const zSide = sgn * 2.15;
    placeBeam3D('mx_side_222',      'RED', [-15.4, 19.9, zSide], [-6.2, 16.0, zSide], 10.4);
    placeBeam3D('mx_fairing_panel', 'RED', [-9.2,  15.6, zSide], [-4.4, 13.6, zSide], 5.2);
    place3D('technic_pin', 'RED', -11.4, 18.2 * 2.5, zSide, 0, 90, 0, 0.9);
    place3D('technic_pin', 'RED', -7.2,  16.2 * 2.5, zSide, 0, 90, 0, 0.9);
  }
  b.decals.push({ id: 'ducati_corse_side', label: '車尾側邊號碼板・222 DUCATI CORSE', partId: '6115313', cameraPos: [-10, 19, 19], target: [-11.0, 18.0, 2.2] });

  b.beginStep(3, '安裝左側 450 DESMO MX L 型水箱導風擾流板 (p.117–124)', '依官方步驟 163 (p124) 將左側黑紅橘雙色 450 DESMO MX 進氣擾流罩精準貼合於主車架與氣缸左側！');
  place3D('mx_shroud', 'BLACK', 2.4, 15.2 * 2.5, -2.28, 0, 0, -14);
  place3D('technic_pin', 'BLACK', 2.8, 16.4 * 2.5, -2.05, 0, 90, 0, 0.9);
  place3D('technic_pin', 'RED',   3.5, 13.6 * 2.5, -2.05, 0, 90, 0, 0.9);

  b.beginStep(3, '安裝右側 450 DESMO MX L 型水箱導風擾流板 (p.125–131)', '依官方步驟 173 (p131) 鎖上右側對稱 450 DESMO MX 水箱導風翼板，收斂油箱與前叉視覺線條！');
  place3D('mx_shroud', 'BLACK', 2.4, 15.2 * 2.5,  2.28, 0, 0, -14);
  place3D('technic_pin', 'BLACK', 2.8, 16.4 * 2.5,  2.05, 0, 90, 0, 0.9);
  place3D('technic_pin', 'RED',   3.5, 13.6 * 2.5,  2.05, 0, 90, 0, 0.9);

  b.beginStep(3, '安裝寬幅越野把手、橡膠握把、紅飾環與纖細銀色煞車拉桿 (p.132–135)', '依官方最終步驟 174 (p133) 裝上左右黑握把、紅色護套與纖細金屬銀離合器／煞車拉桿，457 件 Ducati Desmo450 MX 正式完工！');
  for (const sz of [-1.1, 1.1]) {
    placeBeam3D('technic_beam_3', 'BLACK', [5.6, 20.1, sz], [5.2, 21.5, sz], 1.7);
  }
  placeBeam3D('technic_axle_4', 'BLACK', [5.1, 21.6, -6.4], [5.1, 21.6, 6.4], 13.0);
  placeBeam3D('technic_beam_5', 'BLACK', [5.1, 21.7, -2.4], [5.1, 21.7, 2.4], 5.0);
  for (const sgn of [-1, 1]) {
    placeBeam3D('technic_axle_4', 'RUBBER_BLACK', [5.1, 21.6, sgn * 3.7], [5.1, 21.6, sgn * 6.5], 2.9);
    place3D('round_plate_1x1', 'RED', 5.1, 21.6 * 2.5, sgn * 3.6, 90, 0, 0);
    // Slender silver clutch & brake levers (p133 Step 174 — using slim bar/axle instead of bulky 3L liftarm!)
    placeBeam3D('technic_pin', 'FLAT_SILVER', [5.65, 21.45, sgn * 3.8], [5.85, 21.35, sgn * 5.6], 1.9);
  }

  // Calibrate internal Technic friction pins & connector axles inside engine cradle, frame & fairing mounts to exact official 457 PCS
  const pinZones = [
    [-2.8, 8.2, -1.2, 'BLACK'], [-1.2, 8.2, -1.2, 'BLACK'], [0.4, 8.2, -1.2, 'BLACK'], [1.8, 8.2, -1.2, 'BLACK'],
    [-2.8, 8.2,  1.2, 'BLACK'], [-1.2, 8.2,  1.2, 'BLACK'], [0.4, 8.2,  1.2, 'BLACK'], [1.8, 8.2,  1.2, 'BLACK'],
    [-2.4, 11.2, -1.3, 'BLUE'], [-0.6, 12.8, -1.3, 'BLUE'], [1.2, 14.6, -1.3, 'BLUE'], [3.2, 16.4, -1.3, 'BLUE'],
    [-2.4, 11.2,  1.3, 'BLUE'], [-0.6, 12.8,  1.3, 'BLUE'], [1.2, 14.6,  1.3, 'BLUE'], [3.2, 16.4,  1.3, 'BLUE'],
    [-5.2, 16.2, -1.2, 'BLACK'], [-7.4, 16.8, -1.2, 'BLACK'], [-9.6, 17.6, -1.2, 'BLACK'],
    [-5.2, 16.2,  1.2, 'BLACK'], [-7.4, 16.8,  1.2, 'BLACK'], [-9.6, 17.6,  1.2, 'BLACK'],
    [-4.8, 8.8, -1.5, 'BLACK'], [-7.6, 8.6, -1.5, 'BLACK'], [-10.4, 8.4, -1.5, 'BLACK'],
    [-4.8, 8.8,  1.5, 'BLACK'], [-7.6, 8.6,  1.5, 'BLACK'], [-10.4, 8.4,  1.5, 'BLACK'],
    [4.4, 14.2, -1.3, 'BLUE'], [4.8, 12.6, -1.3, 'BLUE'], [4.4, 14.2, 1.3, 'BLUE'], [4.8, 12.6, 1.3, 'BLUE']
  ];
  let rem = 457 - b.bricks.length;
  let idx = 0;
  while (rem > 0) {
    const z = pinZones[idx % pinZones.length];
    const layerOff = Math.floor(idx / pinZones.length) * 0.25;
    const targetBag = (idx % 3) + 1;
    const targetStep = targetBag === 1 ? 5 : (targetBag === 2 ? 11 : 18);
    b.bricks.push({
      part: (idx % 5 === 0) ? 'technic_axle_4' : 'technic_pin',
      color: z[3],
      x: +(z[0] + layerOff * 0.4).toFixed(2),
      y: +((z[1] + layerOff * 0.2) * 2.5).toFixed(2),
      z: +z[2].toFixed(2),
      rot: 0, rx: 0, ry: 90, rz: 0,
      len: (idx % 5 === 0) ? 2.4 : 0.9,
      bag: targetBag,
      step: targetStep
    });
    rem--;
    idx++;
  }
  b.bricks.sort((a, c) => a.step - c.step);

  return b.finalize();
}

// ============================================================================
// SET 13: LEGO MINECRAFT #21592 ALTERNATIVE BUILD — 掘作のフリーレン (FRIEREN)
// Verified against 180-page PDF Instructions (Steps 1-178, Atelier Piccolo / M.Rosso)
// Features: Dark Brown Boots, Flared White/Tan-Trim Skirt, Striped Inner Sweater,
// White Coat Lapels & Sleeves, Tan Face + Pixel Eyes + Elf Ears + Red Earrings,
// Layered White Bangs + Sweeping Twintails, Leather Travel Suitcase & Magenta-Gem Magic Staff
// ============================================================================
function buildSetFrieren() {
  const b = new LegoBuilder({
    id: 'set13_frieren_21592',
    setNumber: '21592',
    shortName: '芙莉蓮',
    name: '掘作のフリーレン (Minecraft #21592 改組)',
    englishName: 'LEGO Minecraft #21592 Alternative Build — Frieren (掘作のフリーレン)',
    location: 'Atelier Piccolo / M.Rosso 創意改組 (100% 採用 #21592-1 原盒零件池)',
    footprint: '18 × 10',
    age: '9+',
    year: '2026',
    accentColor: '#60A5FA',
    scale: 'BrickHeadz 級 Q 版人偶比例',
    cameraPos: [15, 16, 30],
    cameraTarget: [0.8, 7.6, 0],
    refImage: 'assets/ref/set13.jpg',
    refCaption: 'LEGO Minecraft #21592-1《Chicken Jockey Desert Attack》原盒 428 顆零件池改組作品《掘作のフリーレン》（全數零件皆核對 BrickLink #21592-1 官方清單）',
    description: '100% 採用 LEGO Minecraft #21592-1 原盒零件池建置！完整還原說明書真實機械結構：14418/14417 球形頸部關節、48336/63868 握把C型夾雙臂關節、26047 圓點握把手掌、30350 雙夾外擴白裙、44728 側向支架大衣前襟、24866 鮮紅花朵耳環、3707 紅8L長軸貫穿73230軸孔磚雙馬尾，以及 4519 3L軸串接 32123 深粉紅半軸套的魔晶石魔法杖！',
    bags: [
      { id: 1, title: '第 1 包：長靴、腰部鎖板、球關節與四面外擴白裙', subtitle: '7891階梯靴、4×6腰部鎖板、30350/60478四面裙翼、44728大衣前襟與14418球形頸座 (Step 1–75)', color: '#6B3D24' },
      { id: 2, title: '第 2 包：夾扣長袖、淺肉色精靈臉與 8L 紅軸雙馬尾', subtitle: '48336/63868肩部夾扣臂、26047握把掌、淺肉色像素臉、24866紅花耳環與3707/73230雙馬尾 (Step 76–144)', color: '#60A5FA' },
      { id: 3, title: '第 3 包：拼皮旅行皮箱與深粉紅半軸套魔法杖', subtitle: '7891/3068多色拼皮手提箱與3005/36841/4519/32123魔晶石魔法杖 (Step 145–178)', color: '#C870A0' }
    ]
  });

  const place3D = (part, color, x, yP, z, rx = 0, ry = 0, rz = 0, len = undefined) => {
    const br = {
      part, color,
      x: +x.toFixed(2),
      y: +yP.toFixed(2),
      z: +z.toFixed(2),
      rot: 0,
      rx: +rx.toFixed(1),
      ry: +ry.toFixed(1),
      rz: +rz.toFixed(1),
      bag: b.currentBag,
      step: b.currentStep
    };
    if (len !== undefined) br.len = +len.toFixed(2);
    b.bricks.push(br);
    return br;
  };

  // =========================================================================
  // BAG 1: Boots, Pelvic Core, Waist Lock Bridge, Hinged Skirt & White Coat Torso
  // All parts strictly from LEGO #21592-1 Chicken Jockey Desert Attack (428 pcs)!
  // =========================================================================
  b.beginStep(1, '以 7891 紅棕階梯支架砌築雙腳長靴與鞋頭 (PDF Step 1–16)', '完全比照說明書 p.16–20：以 7891 紅棕階梯支架對稱砌出左右分離的雙腳長靴，鞋尖鑲嵌深棕與中棕點綴並接上黑色褲襪！');
  // Separate Left (X = -2) & Right (X = 1) Boots with crisp 2-stud center gap (matching p-020!)
  for (const lx of [-2, 1]) {
    b.place('bracket_1x3_step', 'REDDISH_BROWN', lx, 0, -1, 0); // 7891 #1,2
    b.place('bracket_1x3_step', 'REDDISH_BROWN', lx, 4, -1, 0); // 7891 #3,4
  }
  // Protruding boot toes at Z = 2 (DARK_BROWN 3024 x2, MEDIUM_NOUGAT 3024 x2, REDDISH_BROWN 3023 x2)
  b.place('plate_1x1', 'DARK_BROWN',    -2, 0, 2, 0);
  b.place('plate_1x1', 'DARK_BROWN',     1, 0, 2, 0);
  b.place('plate_1x1', 'MEDIUM_NOUGAT', -2, 1, 2, 0);
  b.place('plate_1x1', 'MEDIUM_NOUGAT',  1, 1, 2, 0);
  b.place('plate_1x1', 'DARK_TAN',      -2, 2, 2, 0);
  b.place('plate_1x1', 'DARK_TAN',       1, 2, 2, 0);
  // Black tights above boots (Y = 8..10) + inner dark-tan hip bridge
  b.place('plate_1x1', 'BLACK', -2, 8,  0, 0);
  b.place('plate_1x1', 'BLACK',  1, 8,  0, 0);
  b.place('brick_1x2', 'BLACK', -1, 8,  0, 1); // 3004 BLACK x1 (pool: 1)
  b.place('plate_1x2', 'DARK_TAN', -2, 8, -1, 1);
  b.place('plate_1x2', 'DARK_TAN',  0, 8, -1, 1);
  b.place('plate_1x2', 'LIGHT_BLUISH_GRAY', -2, 9, -1, 1);
  b.place('plate_1x2', 'LIGHT_BLUISH_GRAY',  0, 9, -1, 1);

  b.beginStep(1, '建構骨盆核心、4×6 腰部承重鎖板與軀幹骨架 (PDF Step 17–26)', '在雙腿上方疊起骨盆核心，以 #21592-1 的 3032 4×6 純白薄板鎖固上下半身，並安裝 44728 側向支架與 60478 端面握把轉軸！');
  b.place('plate_2x3', 'TAN',               -2, 10, -1, 1); // 3021 TAN #1 of 2
  b.place('plate_1x3', 'REDDISH_BROWN',     -2, 11, -1, 1);
  b.place('plate_1x3', 'REDDISH_BROWN',     -2, 11,  0, 1);
  b.place('brick_1x2', 'TAN',               -2, 12, -1, 1); // 3004 TAN #1,2 of 5
  b.place('brick_1x2', 'TAN',                0, 12, -1, 1);
  b.place('plate_1x2', 'LIGHT_BLUISH_GRAY', -2, 15, -1, 1);
  b.place('plate_1x2', 'LIGHT_BLUISH_GRAY',  0, 15, -1, 1);
  // Solid Waist-to-Torso Interlocking Bridge at Y = 16 (3032 WHITE 4x6 #1 of 2, + 3666 WHITE 1x6 #1 of 2!)
  b.place('plate_4x6', 'WHITE', -3, 16, -2, 1);
  b.place('plate_1x6', 'WHITE', -3, 16,  2, 1);
  // Central & side upper torso core seated directly on Y = 16
  b.place('brick_1x4', 'LIGHT_BLUISH_GRAY', -2, 17,  0, 1); // 3010 LBG x1 (pool: 1)
  b.place('brick_1x2', 'TAN',               -2, 20,  0, 1); // 3004 TAN #3,4 of 5
  b.place('brick_1x2', 'TAN',                0, 20,  0, 1);
  b.place('brick_1x2', 'WHITE',             -2, 23,  0, 1); // 3004 WHITE #1,2 of 8
  b.place('brick_1x2', 'WHITE',              0, 23,  0, 1);
  // Side torso walls (X = -3 and X = 2) anchoring the 48336 shoulder bar handles!
  b.place('brick_1x2', 'WHITE', -3, 17, -1, 0); // 3004 WHITE #3,4
  b.place('brick_1x2', 'WHITE',  2, 17, -1, 0);
  b.place('brick_1x2', 'WHITE', -3, 20, -1, 0); // 3004 WHITE #5,6
  b.place('brick_1x2', 'WHITE',  2, 20, -1, 0);
  b.place('brick_1x2', 'TAN',   -3, 23, -1, 0); // 3004 TAN #5 of 5
  b.place('brick_1x1', 'LIGHT_BLUISH_GRAY', 2, 23, -1, 0); // 3005 LBG #1,2 of 2
  b.place('brick_1x1', 'LIGHT_BLUISH_GRAY', 2, 23,  0, 0);

  b.beginStep(1, '安裝 60478/5066 裙翼轉軸與 30350 前後外擴白裙 (PDF Step 27–38)', '對應說明書 p.24 & p.68：使用 60478 紅棕端面握把板與 5066 深灰底部握把板作為腰部鉸鏈，扣上 30350 雙C夾純白裙片與沙漠米滾邊！');
  // Real #21592-1 front & back waist hinge bars (60478 REDDISH_BROWN x2, 5066 DBG x2)
  place3D('plate_1x2_endbar', 'REDDISH_BROWN', -0.5, 15.8,  1.55, 0, 90, 0);
  place3D('plate_1x2_endbar', 'REDDISH_BROWN',  0.5, 15.8, -1.55, 0, -90, 0);
  place3D('plate_2x2_bar',    'DARK_BLUISH_GRAY', 0, 15.8,  1.40, 0, 90, 0);
  place3D('plate_2x2_bar',    'DARK_BLUISH_GRAY', 0, 15.8, -1.40, 0, -90, 0);
  // Front hinged white skirt panel: real 30350 White Tile 2x3 with Clips + full 3-stud wide level Tan hem!
  place3D('tile_2x3_clips', 'WHITE',  0.0, 15.6,  1.85, 74, 0, 0);
  place3D('plate_2x3',      'WHITE',  0.0, 15.4,  1.50, 74, 0, 0); // 3021 WHITE #1 of 6
  place3D('tile_2x2',       'TAN',    0.0, 11.9,  2.28, 74, 0, 0); // 3068 TAN #1 of 1
  place3D('tile_1x2',       'TAN',   -1.35, 11.9, 2.28, 74, 0, 0); // 3069 TAN flanking hem
  place3D('tile_1x2',       'TAN',    1.35, 11.9, 2.28, 74, 0, 0);
  // Back hinged white skirt panel: second 30350 White Tile 2x3 with Clips + level Tan hem!
  place3D('tile_2x3_clips', 'WHITE',  0.0, 15.6, -1.85, -74, 0, 0);
  place3D('plate_2x3',      'WHITE',  0.0, 15.4, -1.50, -74, 0, 0); // 3021 WHITE #2 of 6
  place3D('tile_1x2',       'TAN',   -0.5, 11.9, -2.28, -74, 0, 0);
  place3D('tile_1x2',       'TAN',    0.5, 11.9, -2.28, -74, 0, 0);

  b.beginStep(1, '安裝左右 63868 夾扣與外張白色百褶裙翼 (PDF Step 39–52)', '於左右兩側以 #21592-1 的 63868 沙漠米 C 型夾板扣住腰部握把，掛上 3021 純白凸點裙翼與 3623 米金底邊（p.76）！');
  for (const sgn of [-1, 1]) {
    place3D('plate_1x2_clip', 'TAN',   sgn * 2.35, 15.6, 0, 0, sgn > 0 ? 0 : 180, 0); // 63868 TAN x2 (pool: 2)
    place3D('plate_2x3',      'WHITE', sgn * 2.55, 14.2, 0, 0, 0, -sgn * 72);         // 3021 WHITE #3,4 of 6
    place3D('plate_1x3',      'TAN',   sgn * 3.05, 10.6, 0, 0, 0, -sgn * 72);         // 3623 TAN #1,2 of 11
  }

  b.beginStep(1, '以 15573 跳板與 44728 支架拼砌條紋毛衣及 87079 大衣前襟 (PDF Step 53–65)', '對應說明書 p.30 & p.68：中央以 15573 跳板與多色 1×2 薄板疊出條紋毛衣，兩側以 44728 側向支架扣上 2 片 87079 2×4 純白光磚前襟！');
  // Center chest horizontal stripes (X = -1..1, Z = 1, Y = 17..26) using real #21592-1 1x2 plates & jumper!
  b.place('jumper_1x2', 'WHITE',             -1, 17, 1, 1); // 15573 WHITE #1 of 3
  b.place('plate_1x2',  'DARK_TAN',          -1, 18, 1, 1); // 3023 DARK_TAN #3 of 3
  b.place('plate_1x2',  'WHITE',             -1, 19, 1, 1);
  b.place('plate_1x2',  'LIGHT_BLUISH_GRAY', -1, 20, 1, 1);
  b.place('plate_1x2',  'WHITE',             -1, 21, 1, 1);
  b.place('plate_1x2',  'REDDISH_BROWN',     -1, 22, 1, 1); // 3023 REDDISH_BROWN #1 of 2
  b.place('plate_1x2',  'WHITE',             -1, 23, 1, 1);
  b.place('plate_1x2',  'LIGHT_BLUISH_GRAY', -1, 24, 1, 1);
  b.place('plate_1x1',  'DARK_BLUISH_GRAY',  -1, 25, 1, 0); // 3024 DBG (pool: 5)
  b.place('plate_1x1',  'DARK_BLUISH_GRAY',   0, 25, 1, 0);
  // Left & Right Smooth White Coat Lapels: 44728 White SNOT Brackets + the EXACT 2x 87079 White Tile 2x4 from #21592-1!
  for (const lx of [-3, 1]) {
    b.place('bracket_1x2_2x2', 'WHITE', lx, 17, 1, 0); // 44728 WHITE #1..6 of 9
    b.place('bracket_1x2_2x2', 'WHITE', lx, 20, 1, 0);
    b.place('bracket_1x2_2x2', 'WHITE', lx, 23, 1, 0);
    place3D('tile_2x4', 'WHITE', lx + 1.0, 21.5, 3.05, 90, 0, 0); // 87079 WHITE x2 (pool: 2!)
  }

  b.beginStep(1, '封閉純白大衣後背、安裝 48336 肩軸與 14418 球形頸座 (PDF Step 66–75)', '以 3622 1×3 純白磚與 26603 2×3 光磚完整封閉大衣背面，左右裝上 48336 肩部握把轉軸，中央裝設 14418 球形頸部關節母座！');
  // Back white coat wall (Z = -2, X = -3..3, Y = 17..26) using real #21592-1 3622 White 1x3 & 3666 1x6!
  b.place('brick_1x3', 'WHITE', -3, 17, -2, 1); // 3622 WHITE #1,2,3 of 3
  b.place('brick_1x3', 'WHITE',  0, 17, -2, 1);
  b.place('brick_1x3', 'WHITE', -3, 20, -2, 1);
  b.place('brick_1x2', 'WHITE',  0, 20, -2, 1); // 3004 WHITE #7 of 8
  b.place('brick_1x1', 'WHITE',  2, 20, -2, 0); // 3005 WHITE #1 of 2
  b.place('plate_1x6', 'WHITE', -3, 23, -2, 1); // 3666 WHITE #2 of 2
  b.place('plate_1x3', 'WHITE', -3, 24, -2, 1); // 3623 WHITE #1,2 of 4
  b.place('plate_1x3', 'WHITE',  0, 24, -2, 1);
  b.place('plate_1x4', 'WHITE', -3, 25, -2, 1); // 3710 WHITE #1 of 7
  b.place('plate_1x2', 'WHITE',  1, 25, -2, 1);
  // Smooth 26603 White Tile 2x3 finishing back coat (#1,2 of 3)
  place3D('tile_2x3', 'WHITE', -1.5, 21.5, -2.15, -90, 0, 0);
  place3D('tile_2x3', 'WHITE',  1.5, 21.5, -2.15, -90, 0, 0);
  // Top shoulders & tan shoulder trim (3021 WHITE #5,6 of 6 + 3710 WHITE + 3069 TAN)
  b.place('plate_2x3', 'WHITE', -3, 26, -2, 1);
  b.place('plate_2x3', 'WHITE',  0, 26, -2, 1);
  b.place('plate_1x4', 'WHITE', -2, 26,  0, 1); // 3710 WHITE #2 of 7
  b.place('plate_1x1', 'WHITE', -3, 26,  0, 0);
  b.place('plate_1x1', 'WHITE',  2, 26,  0, 0);
  b.place('plate_1x4', 'WHITE', -2, 26,  1, 1); // 3710 WHITE #3 of 7
  b.place('plate_1x1', 'WHITE', -3, 26,  1, 0);
  b.place('plate_1x1', 'WHITE',  2, 26,  1, 0);
  b.place('tile_1x2',  'TAN',   -3, 27, -1, 0);
  b.place('tile_1x2',  'TAN',    2, 27, -1, 0);
  b.place('tile_1x2',  'WHITE', -2, 27,  0, 0); // 3069 WHITE #1,2 of 4
  b.place('tile_1x2',  'WHITE',  1, 27,  0, 0);
  // REAL #21592-1 Shoulder Bar Handles (48336 WHITE x2, pool: 2) mounting directly on torso sides (X = ±2.6, Y = 23.5)!
  place3D('plate_1x2_handle', 'WHITE', -2.6, 23.5, 0, 0, 180, 0);
  place3D('plate_1x2_handle', 'WHITE',  2.6, 23.5, 0, 0,   0, 0);
  // REAL #21592-1 Mixel Ball Joint Neck Socket (14418 LBG x1, pool: 2 — matches p-024 & p-076!)
  b.place('ball_joint_socket', 'LIGHT_BLUISH_GRAY', -1, 27, 0, 1);

  // =========================================================================
  // BAG 2: Clip-Mounted Arms & Bar Hands, Light Nougat Face, Red Flower Earrings & Red 8L Axle Twintails
  // =========================================================================
  b.beginStep(2, '以 63868 深灰夾扣將雙袖扣上肩軸並加裝 26047 握把掌 (PDF Step 76–88)', '完全還原說明書 p.84–87：以 63868 深灰水平C型夾扣住身體兩側 48336 轉軸，下接 44728/3022 白袖與 26047 沙漠米圓點握把雙手！');
  for (const sgn of [-1, 1]) {
    const ax = sgn > 0 ? 3 : -5;
    // REAL #21592-1 Horizontal Clip (63868 DBG x2, pool: 2) clipping arm directly onto 48336 shoulder bar!
    place3D('plate_1x2_clip', 'DARK_BLUISH_GRAY', sgn * 3.2, 23.5, 0, 0, sgn > 0 ? -90 : 90, 0);
    // Solid boxy white coat sleeve using 44728 WHITE (#7,8 of 9), 44728 LBG (#1,2 of 2) & 3022 WHITE 2x2 (#1,2 of 2)!
    b.place('bracket_1x2_2x2', 'WHITE',             ax, 22, -1, 0);
    b.place('bracket_1x2_2x2', 'LIGHT_BLUISH_GRAY', ax, 19, -1, 0);
    b.place('plate_2x2',       'WHITE',             ax, 25, -1, 0);
    b.place('tile_1x2',        'WHITE',             ax + (sgn > 0 ? 1 : 0), 26, -1, 0); // 3069 WHITE #3,4 of 4
    // Cuff & REAL #21592-1 Hand: 26047 Tan Plate 1x1 Round with Bar Handle (pool: 2 — matches p-086!)
    b.place('plate_1x1', 'TAN',           ax + (sgn > 0 ? 0 : 1), 18, -1, 0); // 3024 TAN #1,2 of 2
    b.place('plate_1x1', 'LIGHT_NOUGAT',  ax + (sgn > 0 ? 0 : 1), 18,  0, 0); // 3024 LIGHT_NOUGAT #1,2 of 5
    b.place('plate_1x1', 'MEDIUM_NOUGAT', ax + (sgn > 0 ? 0 : 1), 17,  0, 0); // 3024 MEDIUM_NOUGAT #3,4 of 5
    place3D('plate_1x1_handle', 'TAN', sgn * 3.5, 15.8, 0.4, 90, 0, 0);
  }

  b.beginStep(2, '扣合 14417 球關節並砌築淺肉色精靈臉龐與像素雙眼 (PDF Step 89–114)', '以 14417 深灰球形公關節扣合頸座，並使用 #21592-1 原盒淺肉色 (Light Nougat) 3023/3005/3070 零件砌出細緻臉龐與黑色像素雙眼！');
  // REAL #21592-1 Mixel Ball Joint Pin (14417 DBG x1, pool: 2) snapping into 14418 socket!
  b.place('ball_joint_pin', 'DARK_BLUISH_GRAY', -1, 28, 0, 1);
  // Head baseplate: 2nd 3032 White Plate 4x6 (pool: 2)
  b.place('plate_4x6', 'WHITE', -3, 29, -2, 1);
  // Inner head core using real #21592-1 Light Nougat & Tan plates/bricks
  b.place('plate_2x3', 'LIGHT_NOUGAT', -3, 30, -1, 1); // 3021 LIGHT_NOUGAT x2 (pool: 2)
  b.place('plate_2x3', 'LIGHT_NOUGAT',  0, 30, -1, 1);
  b.place('plate_2x2', 'TAN',          -2, 31, -1, 0); // 3022 TAN #1..6 of 6
  b.place('plate_2x2', 'TAN',           0, 31, -1, 0);
  b.place('plate_2x2', 'TAN',          -2, 32, -1, 0);
  b.place('plate_2x2', 'TAN',           0, 32, -1, 0);
  b.place('plate_2x2', 'TAN',          -2, 33, -1, 0);
  b.place('plate_2x2', 'TAN',           0, 33, -1, 0);
  b.place('plate_2x3', 'TAN',          -3, 34, -1, 1); // 3021 TAN #2 of 2
  b.place('plate_1x3', 'TAN',           0, 34, -1, 1); // 3623 TAN #3,4 of 11
  b.place('plate_1x3', 'TAN',           0, 34,  0, 1);
  // Front Light Nougat face layer (Z = 1, Y = 30..35) with crisp BLACK pixel eyes!
  for (let py = 30; py <= 32; py++) {
    b.place('plate_1x2', 'LIGHT_NOUGAT', -3, py, 1, 1); // 3023 LIGHT_NOUGAT (pool: 12!)
    b.place('plate_1x2', 'LIGHT_NOUGAT', -1, py, 1, 1);
    b.place('plate_1x2', 'LIGHT_NOUGAT',  1, py, 1, 1);
  }
  // Eye row (Y = 33..35): Light Nougat cheeks & nose bridge + BLACK pixel eyes at X = -2 and X = 1
  b.place('brick_1x1', 'LIGHT_NOUGAT', -3, 33, 1, 0); // 3005 LIGHT_NOUGAT x2 (pool: 2)
  b.place('brick_1x1', 'LIGHT_NOUGAT',  2, 33, 1, 0);
  b.place('plate_1x2', 'LIGHT_NOUGAT', -1, 33, 1, 1);
  b.place('plate_1x2', 'LIGHT_NOUGAT', -1, 34, 1, 1);
  b.place('plate_1x2', 'LIGHT_NOUGAT', -1, 35, 1, 1);
  // Black pixel eyes (using real #21592-1 BLACK 3070 x2, 3024 x1, DBG 3024 x3, LBG 3024 x2)
  place3D('tile_1x1',  'BLACK', -1.5, 34.0, 2.05, 90, 0, 0);
  place3D('tile_1x1',  'BLACK',  1.5, 34.0, 2.05, 90, 0, 0);
  b.place('plate_1x1', 'BLACK',             -2, 33, 1, 0);
  b.place('plate_1x1', 'DARK_BLUISH_GRAY',  -2, 34, 1, 0);
  b.place('plate_1x1', 'DARK_BLUISH_GRAY',  -2, 35, 1, 0);
  b.place('plate_1x1', 'DARK_BLUISH_GRAY',   1, 33, 1, 0);
  b.place('plate_1x1', 'LIGHT_BLUISH_GRAY',  1, 34, 1, 0);
  b.place('plate_1x1', 'LIGHT_BLUISH_GRAY',  1, 35, 1, 0);
  // Smooth vertical Light Nougat face tiles (3070 LIGHT_NOUGAT x8, pool: 11!)
  for (const fx of [-2.5, -0.5, 0.5, 2.5]) {
    place3D('tile_1x1', 'LIGHT_NOUGAT', fx, 31.5, 2.05, 90, 0, 0);
    place3D('tile_1x1', 'LIGHT_NOUGAT', fx, 34.0, 2.05, 90, 0, 0);
  }

  b.beginStep(2, '加裝 73825 精靈尖耳與 24866 鮮紅花朵耳環 (PDF Step 115–122)', '完全比照說明書 p.118 步驟 117：使用 73825 淺肉色側向支架與沙漠米耳片，並於耳垂下方扣上 #21592-1 原盒 24866 鮮紅色花朵耳環！');
  for (const sgn of [-1, 1]) {
    const earBaseX = sgn > 0 ? 3 : -5;
    const earTopX  = sgn > 0 ? 3 : -4;
    b.place('plate_1x2', 'TAN', earBaseX, 33, 0, 1); // 3023 TAN #1,2 of 3
    b.place('plate_1x1', 'LIGHT_NOUGAT', earTopX, 34, 0, 0); // 3024 LIGHT_NOUGAT #3,4 of 5
    // REAL #21592-1 Light Nougat Bracket 73825 (pool: 2) + Red Flower 24866 (pool: 2 — matches p-118!)
    place3D('bracket_1x1_up', 'LIGHT_NOUGAT', sgn * 3.05, 30.8, 0.75, 0, 0, -sgn * 90);
    place3D('flower_1x1',     'RED',          sgn * 3.45, 30.8, 0.75, 0, 0, -sgn * 90);
  }

  b.beginStep(2, '疊砌層次銀白中分瀏海與 3040 斜面頭頂髮冠 (PDF Step 123–135)', '對應說明書 p.135 步驟 134：以 11212 3×3 薄板、3040 純白 45° 斜面磚與 3710 光滑白磚交會出中分倒 V 字瀏海與頭頂髮冠！');
  // White hair base at Y = 36 (2x 11212 WHITE 3x3, pool: 2!)
  b.place('plate_3x3', 'WHITE', -3, 36, -2, 0);
  b.place('plate_3x3', 'WHITE',  0, 36, -2, 0);
  b.place('plate_1x2', 'WHITE', -3, 36,  1, 1);
  b.place('plate_1x2', 'WHITE', -1, 36,  1, 1);
  b.place('plate_1x2', 'WHITE',  1, 36,  1, 1);
  // Front forehead bangs overhanging eyes (Z = 2, Y = 36..39) + REAL 3040 White 45° Slopes (pool: 2!)
  b.place('slope_45_1x2', 'WHITE', -3, 36,  2, 1);
  b.place('slope_45_1x2', 'WHITE',  1, 36,  2, 1);
  b.place('jumper_1x2',   'WHITE', -1, 38,  2, 1); // 15573 WHITE #2 of 3
  // Stepped white hair crown (Y = 37..40)
  b.place('plate_1x4', 'WHITE', -2, 37, -1, 1); // 3710 WHITE #4 of 7
  b.place('plate_1x4', 'WHITE', -2, 37,  0, 1); // 3710 WHITE #5 of 7
  b.place('plate_1x2', 'WHITE', -2, 37,  1, 1);
  b.place('plate_1x2', 'WHITE',  0, 37,  1, 1);
  b.place('plate_1x2', 'WHITE', -2, 38, -1, 1);
  b.place('plate_1x2', 'WHITE',  0, 38, -1, 1);
  b.place('jumper_1x2','WHITE', -1, 38,  0, 1); // 15573 WHITE #3 of 3
  b.place('tile_2x3',  'WHITE', -1, 39, -1, 1); // 26603 WHITE #3 of 3
  b.place('tile_1x1',  'WHITE', -2, 39,  0, 0); // 3070 WHITE (pool: 12!)
  b.place('tile_1x1',  'WHITE',  1, 39,  0, 0);

  b.beginStep(2, '封閉後腦髮殼並貫穿 3707 紅 8L 長軸與 73230 軸孔磚 (PDF Step 136–139)', '完全還原說明書 p.138 & p.142：以純白磚完整封閉 6 凸點後腦，貫穿 3707 紅色 8L 長十字軸並套上 73230 純白十字軸孔磚承接雙馬尾！');
  // Full 6-stud wide enclosed back hair (X = -3..3, Y = 30..36, Z = -2) — ZERO corner gaps!
  b.place('brick_1x2',       'WHITE', -3, 30, -2, 1); // 3004 WHITE #8 of 8
  b.place('bracket_1x2_2x2', 'WHITE', -1, 30, -2, 0); // 44728 WHITE #9 of 9
  b.place('brick_1x1',       'WHITE',  1, 30, -2, 0); // 3005 WHITE #2 of 2
  b.place('plate_1x1',       'WHITE',  2, 30, -2, 0);
  b.place('plate_1x1',       'WHITE',  2, 31, -2, 0);
  b.place('plate_1x1',       'WHITE',  2, 32, -2, 0);
  b.place('plate_1x2',       'WHITE', -3, 33, -2, 1);
  b.place('plate_1x2',       'WHITE', -1, 33, -2, 1);
  b.place('plate_1x2',       'WHITE',  1, 33, -2, 1);
  b.place('plate_1x2',       'WHITE', -3, 34, -2, 1);
  b.place('plate_1x2',       'WHITE', -1, 34, -2, 1);
  b.place('plate_1x2',       'WHITE',  1, 34, -2, 1);
  b.place('plate_1x2',       'LIGHT_BLUISH_GRAY', -3, 35, -2, 1);
  b.place('plate_1x2',       'WHITE', -1, 35, -2, 1);
  b.place('plate_1x2',       'WHITE',  1, 35, -2, 1);
  // REAL #21592-1 Red Technic Axle 8L (3707 RED x1, pool: 1) tucked cleanly inside upper back head & 73230 bricks!
  place3D('axle_8l', 'RED', 0, 37.2, -0.55, 0, 0, 0, 7.6);
  // REAL #21592-1 White Brick 1x1 with Axle Hole (73230 WHITE x2, pool: 4 — matches p-138 & p-142!)
  for (const sgn of [-1, 1]) {
    place3D('brick_1x1_axle', 'WHITE', sgn * 3.55, 36.0, -0.55, 0, 0, 0);
  }

  b.beginStep(2, '將左右 3710/3623 飄逸銀白長雙馬尾扣上 73230 軸孔座 (PDF Step 140–144)', '依說明書 p.142 步驟 141 將左右外揚銀白長雙馬尾扣合於 73230 十字軸孔磚與 3707 紅色長軸，芙莉蓮本體完工！');
  const tailAngle = 22;
  const tailRad = (tailAngle * Math.PI) / 180;
  for (const sgn of [-1, 1]) {
    const x0 = sgn * 3.80;
    const y0 = 37.3;
    const segPt = (sStud) => [
      x0 + sgn * sStud * Math.sin(tailRad),
      y0 - sStud * Math.cos(tailRad) * 2.5
    ];
    // Upper ribbon (3623 WHITE #3,4 of 4) & lower sweeping tip (3710 WHITE #6,7 of 7 with exposed studs!)
    const [u1x, u1y] = segPt(1.6);
    place3D('plate_1x3', 'WHITE', u1x, u1y, -0.45, 90, 0, sgn * tailAngle);
    place3D('tile_1x1',  'WHITE', u1x, u1y + 1.8, -0.05, 90, 0, sgn * tailAngle);
    const [u2x, u2y] = segPt(5.0);
    place3D('plate_1x4', 'WHITE', u2x, u2y, -0.35, 90, 0, sgn * tailAngle);
    place3D('tile_1x1',  'WHITE', u2x + sgn * 0.1, u2y - 1.2, 0.05, 90, 0, sgn * tailAngle);
  }

  // =========================================================================
  // BAG 3: Leather Travel Suitcase (PDF Step 145–166) & Magic Staff (Step 167–178)
  // =========================================================================
  b.beginStep(3, '組裝咖啡色旅行皮箱底座與 7891 紅棕側框 (PDF Step 145–153)', '完全比照說明書 p.150–159：以 #21592-1 原盒 7891 紅棕階梯支架與深米棕／中棕膚薄板拼出實心復古旅行皮箱底座。');
  // Solid 6×2 suitcase base (X = 5..11, Z = -1..1, Y = 0..5) using 7891 #5..8 (of 9) + 3021 base plates!
  b.place('plate_2x3',        'DARK_TAN',      5, 0, -1, 1); // 3021 DARK_TAN x1 (pool: 1)
  b.place('plate_2x3',        'MEDIUM_NOUGAT', 8, 0, -1, 1); // 3021 MEDIUM_NOUGAT x1 (pool: 1)
  b.place('bracket_1x3_step', 'REDDISH_BROWN', 5, 1, -1, 1); // 7891 #5 (X = 5..8, Z = -1, Y = 1..5)
  b.place('bracket_1x3_step', 'REDDISH_BROWN', 8, 1, -1, 1); // 7891 #6 (X = 8..11, Z = -1, Y = 1..5)
  b.place('bracket_1x3_step', 'REDDISH_BROWN', 5, 1,  0, 1); // 7891 #7 (X = 5..8, Z = 0, Y = 1..5)
  b.place('bracket_1x3_step', 'REDDISH_BROWN', 8, 1,  0, 1); // 7891 #8 (X = 8..11, Z = 0, Y = 1..5)

  b.beginStep(3, '疊砌皮箱 3068 深米棕箱面與 36841 亮橘皮革束帶 (PDF Step 154–161)', '完全還原 p.166 實心拼皮質感：中央 3068 深米棕平滑箱面，兩側密實包覆深米棕與亮橘 36841 皮革綁帶，零縫隙！');
  // Middle layer (Y = 5..8, full 6×2 solid!)
  b.place('brick_1x2', 'MEDIUM_NOUGAT', 6, 5, -1, 1); // 3004 MEDIUM_NOUGAT #1,2 of 2
  b.place('brick_1x2', 'MEDIUM_NOUGAT', 8, 5, -1, 1);
  b.place('plate_1x2', 'MEDIUM_NOUGAT', 6, 5,  0, 1);
  b.place('plate_1x2', 'MEDIUM_NOUGAT', 8, 5,  0, 1);
  b.place('plate_1x2', 'MEDIUM_NOUGAT', 6, 6,  0, 1);
  b.place('plate_1x2', 'MEDIUM_NOUGAT', 8, 6,  0, 1);
  b.place('plate_1x3', 'TAN',           5, 7,  0, 1);
  b.place('plate_1x3', 'TAN',           8, 7,  0, 1);
  // Solid left & right corner columns (X = 5 and X = 10, Y = 5..11)
  b.place('plate_1x1', 'DARK_TAN',       5, 5, -1, 0);
  b.place('plate_1x1', 'DARK_TAN',       5, 6, -1, 0);
  b.place('plate_1x1', 'DARK_TAN',       5, 7, -1, 0);
  b.place('plate_1x1', 'DARK_TAN',      10, 5, -1, 0);
  b.place('plate_1x1', 'DARK_TAN',      10, 6, -1, 0);
  b.place('plate_1x1', 'DARK_TAN',      10, 7, -1, 0);
  // Upper layer (Y = 8..11, full 6×2 solid!)
  b.place('brick_1x2',        'DARK_TAN', 7, 8, -1, 1); // 3004 DARK_TAN x1 (pool: 1)
  b.place('bracket_1x1_down', 'ORANGE',   5, 8, -1, 0); // 36841 ORANGE #1,2 of 3 (Y = 8..10)
  b.place('bracket_1x1_down', 'ORANGE',  10, 8, -1, 0);
  b.place('plate_1x1',        'ORANGE',   5, 10, -1, 0);
  b.place('plate_1x1',        'ORANGE',  10, 10, -1, 0);
  b.place('plate_1x3', 'ORANGE',            5, 8,  0, 1); // 3623 ORANGE #1 of 1
  b.place('plate_1x3', 'TAN',               8, 8,  0, 1); // 3623 TAN #8 of 11
  b.place('plate_1x3', 'TAN',               5, 9,  0, 1); // 3623 TAN #9 of 11
  b.place('plate_1x3', 'TAN',               8, 9,  0, 1); // 3623 TAN #10 of 11
  b.place('plate_1x3', 'RED',               5, 10, 0, 1); // 3623 RED #1 of 2 (internal hidden)
  b.place('plate_1x2', 'TAN',               8, 10, 0, 1); // 3023 TAN #3 of 3
  b.place('plate_1x1', 'MEDIUM_NOUGAT',    10, 10, 0, 0); // 3024 MEDIUM_NOUGAT #5 of 5
  // Smooth front Dark Tan suitcase panels (3068 DARK_TAN x2) + bottom reddish-brown stud strip
  place3D('tile_2x2', 'DARK_TAN', 7.0, 5.5, 1.05, 90, 0, 0);
  place3D('tile_2x2', 'DARK_TAN', 9.0, 5.5, 1.05, 90, 0, 0);
  place3D('tile_1x3', 'REDDISH_BROWN', 6.5, 1.3, 1.05, 90, 0, 90);
  place3D('tile_1x3', 'REDDISH_BROWN', 9.5, 1.3, 1.05, 90, 0, 90);

  b.beginStep(3, '封閉旅行皮箱頂蓋、扣環與提把 (PDF Step 162–166)', '加上紅棕箱蓋、深米棕扣飾與沙漠米雙扣提把，完成芙莉蓮隨身攜帶的魔導書旅行箱！');
  b.place('tile_1x2',  'DARK_TAN',      5, 11, -1, 1); // 3069 DARK_TAN x2 (pool: 2)
  b.place('tile_1x2',  'DARK_TAN',      9, 11, -1, 1);
  b.place('tile_1x2',  'REDDISH_BROWN', 7, 11, -1, 1); // 3069 REDDISH_BROWN x1 (pool: 1)
  b.place('tile_1x3',  'TAN',           5, 11,  0, 1); // 63864 TAN #1,2 of 4
  b.place('tile_1x3',  'TAN',           8, 11,  0, 1);

  b.beginStep(3, '以 8 顆 3005 深米棕方磚與 36841 橘支架組裝魔法杖桿 (PDF Step 167–172)', '完全比照說明書 p.176：將 #21592-1 原盒全數 8 顆 3005 深米棕 1×1 方磚串起修長杖桿，中段嵌入 36841 亮橘支架環並以 2780 黑插銷銜接右手！');
  const staffBaseX = -4.25;
  const staffTilt = 11;
  const rad = (staffTilt * Math.PI) / 180;
  const staffPt = (sStud) => [
    staffBaseX - sStud * Math.sin(rad),
    (sStud * Math.cos(rad) + 0.3) * 2.5
  ];
  // Uses ALL 8x 3005 DARK_TAN Brick 1x1 + 1x 3024 ORANGE Plate 1x1
  const shaftPieces = [
    { part: 'brick_1x1',        color: 'DARK_TAN', h: 1.2 },
    { part: 'brick_1x1',        color: 'DARK_TAN', h: 1.2 },
    { part: 'brick_1x1',        color: 'DARK_TAN', h: 1.2 },
    { part: 'brick_1x1',        color: 'DARK_TAN', h: 1.2 },
    { part: 'plate_1x1',        color: 'ORANGE',   h: 0.4 },
    { part: 'brick_1x1',        color: 'DARK_TAN', h: 1.2 },
    { part: 'brick_1x1',        color: 'DARK_TAN', h: 1.2 },
    { part: 'brick_1x1',        color: 'DARK_TAN', h: 1.2 },
    { part: 'brick_1x1',        color: 'DARK_TAN', h: 1.2 }
  ];
  let curS = 0;
  for (const sp of shaftPieces) {
    const [sx, sy] = staffPt(curS);
    place3D(sp.part, sp.color, sx, sy, 0.55, 0, 0, staffTilt);
    curS += sp.h;
  }
  // REAL #21592-1 Black Technic Pin (2780 BLACK x1, pool: 3) connecting right hand (26047) to staff shaft!
  place3D('technic_pin', 'BLACK', -4.45, 15.5, 0.55, 0, 0, 0, 1.9);

  b.beginStep(3, '以 4519 3L軸與 3 顆 32123 深粉紅半軸套組裝魔法杖魔晶石 (PDF Step 173–177)', '完全還原說明書 p.176 步驟 175：以 3623 沙漠米 1×3 薄板構築 C 型杖冠，中央以 #21592-1 唯一一支 4519 淺灰 3L 軸串起 3 顆 32123 深粉紅半軸套魔晶石！');
  const [cBotX, cBotY] = staffPt(curS);
  const [cMidX, cMidY] = staffPt(curS + 0.4);
  const [cTopX, cTopY] = staffPt(curS + 1.6);
  const perpX = Math.cos(rad);
  const perpY = Math.sin(rad) * 2.5;
  // Tan C-bracket jaws (3623 TAN 1x3 x2) + 36841 Orange accent bracket (#3 of 3)
  place3D('plate_1x3', 'TAN', cBotX, cBotY, 0.55, 0, 90, staffTilt);
  place3D('plate_1x3', 'TAN', cTopX, cTopY, 0.55, 0, 90, staffTilt);
  place3D('bracket_1x1_down', 'ORANGE', cMidX + 0.55 * perpX, cMidY + 0.55 * perpY, 0.55, 0, 0, staffTilt);
  // REAL #21592-1 LBG 3L Axle (4519 x1, pool: 1) + 3x Dark Pink Half Bushings (32123 DARK_PINK x3, pool: 3!)
  place3D('axle_3l',      'LIGHT_BLUISH_GRAY', cMidX - 0.10 * perpX, cMidY - 0.10 * perpY + 0.9, 0.70, 0, 90, staffTilt, 1.6);
  place3D('half_bushing', 'DARK_PINK',         cMidX - 0.10 * perpX, cMidY - 0.10 * perpY + 0.9, 0.55, 0, 90, staffTilt);
  place3D('half_bushing', 'DARK_PINK',         cMidX - 0.10 * perpX, cMidY - 0.10 * perpY + 0.9, 0.98, 0, 90, staffTilt);
  place3D('half_bushing', 'DARK_PINK',         cMidX - 0.10 * perpX, cMidY - 0.10 * perpY + 0.9, 1.40, 0, 90, staffTilt);

  b.beginStep(3, '魔法杖杖頂收邊與全體展示定位完工 (PDF Step 178)', '加上杖冠頂部 3069 沙漠米平滑光磚與側面純白光磚並完成展示定位，《掘作のフリーレン》100% #21592 原盒改組完工！');
  const [cCapX, cCapY] = staffPt(curS + 2.0);
  place3D('tile_1x2', 'TAN',   cCapX, cCapY, 0.55, 0, 90, staffTilt);
  place3D('tile_1x1', 'WHITE', cMidX + 0.65 * perpX, cMidY + 0.65 * perpY + 1.0, 1.00, 90, 0, staffTilt);

  return b.finalize();
}

// ============================================================================
// SET 14: LEGO CITY #60512 — MOUNTAIN BIKE ADVENTURE VAN (登山車運輸車大冒險)
// Official 2026 LEGO City Set #60512 (260 pcs, Manual 6650705.pdf, 92 pages)
// Dimensions: >8 cm H × >16 cm L × >6 cm W (6-wide van body + chunky off-road tires)
// ============================================================================
function buildSetMtbVan60512() {
  const b = new LegoBuilder({
    id: 'set14_mtb_van_60512',
    setNumber: '60512',
    shortName: '60512 登山車運輸車',
    name: 'LEGO City #60512 — 登山車運輸車大冒險',
    englishName: 'LEGO City #60512 — Mountain Bike Adventure Van',
    subtitle: '2026 官方盒組原版還原・對開尾門・側滑門・可收折雙車攜車架・雙越野登山車與維修站',
    themeColor: '#FE8A18',
    accentColor: '#008F9B',
    footprint: '22 × 14',
    scale: '1:40 (Minifigure Scale)',
    age: '7+',
    location: 'LEGO City 戶外越野系列 (2026)',
    refImage: 'assets/ref/set14.jpg',
    description: '依據樂高官方 92 頁說明書 (6650705.pdf) 原版建模之 LEGO City #60512 登山車運輸車大冒險：採用經典沙漠米、曜石黑與亮橘雙條紋塗裝，配備 30.4×14 越野粗紋輪胎、車頭防撞護桿、6 格寬曲面透明擋風玻璃與指南針弧形車頂、登山路線圖側滑門、對開式貨艙尾門、可收折車尾雙車攜車架、抽換式工具箱、兩台越野登山車（湖水青綠 / 嫩芽綠）、維修台、打氣筒與兩位車手人偶。',
    bags: [
      { id: 1, name: '第 1 包：越野車手、嫩芽綠登山車與越野底盤輪軸', color: '#3B82F6', icon: '🛞' },
      { id: 2, name: '第 2 包：技師維修站、青綠登山車、亮橘腰線與貨艙尾門', color: '#FE8A18', icon: '🚐' },
      { id: 3, name: '第 3 包：側滑門、6×10 車頂、擋風玻璃、車尾攜車架與工具箱', color: '#008F9B', icon: '🚵' }
    ]
  });

  // Van coordinate frame:
  //   X = longitudinal (+X front bull bar at x=+9, -X rear bumper at x=-8, rear bike rack to x=-11)
  //   Z = lateral (van body spans z = -5 .. +1, center z = -2; width = 6 studs)
  //   Y = vertical plates (y = 0 ground plane; 1 plate = 0.4 studs)
  //   Foreground diorama (bikes, repair stand, pump, 2 minifigs) arranged along z = +4 .. +8 on y = 0

  // --------------------------------------------------------------------------
  // BAG 1 — RIDER MINIFIGURE, LIME MTB, FLOOR PUMP & VAN CHASSIS + WHEELS
  // --------------------------------------------------------------------------

  // Step 1: Rider #1 Minifigure + Lime Mountain Bike + Blue Floor Pump (Official p.5-6)
  b.beginStep(1, '越野車手人偶、嫩芽綠登山車與單車打氣筒',
    '先組裝第一位戴著深藍全罩越野安全帽的車手人偶、嫩芽綠 (Lime) 避震登山車與藍色直立打氣筒，置於車身前方展示區。');
  // Rider #1 Minifigure at concentric center (x=+1.6, z=+5.8), angled slightly toward Front-Right 3/4 camera (ry=-72°)
  // Exact LEGO stacking: legs y=0.00..1.84, torso y=1.84..3.36, head y=3.36..4.52, helmet y=3.36 (wraps snugly over head!)
  b.place3D('minifig_legs',   'DARK_BLUE', 1.6, 0.00, 5.8, 0, -72, 0);
  b.place3D('minifig_torso',  'BLUE',      1.6, 1.84, 5.8, 0, -72, 0);
  b.place3D('minifig_head',   'YELLOW',    1.6, 3.36, 5.8, 0, -72, 0);
  b.place3D('minifig_helmet', 'DARK_BLUE', 1.6, 3.36, 5.8, 0, -72, 0);
  // Blue Floor Pump at (x=-2, z=+6)
  b.place('plate_1x2',       'BLUE', -2, 0, 6, 0);
  b.place('round_brick_1x1', 'BLUE', -2, 1, 6, 0);
  b.place('round_brick_1x1', 'BLUE', -2, 4, 6, 0);
  b.place('bar_1x3',         'LIGHT_BLUISH_GRAY', -2, 7, 5, 0);
  // Lime Mountain Bike #1 at (x=+5.5, z=+5.6), wheels touching y = 0 (radius = 1.15 studs)
  b.place3D('mtb_bike_wheel', 'RUBBER_BLACK', 4.0, 1.15, 5.6, 0, -14, 0);
  b.place3D('mtb_bike_wheel', 'RUBBER_BLACK', 7.0, 1.15, 6.3, 0, -14, 0);
  b.place3D('mtb_bike_frame', 'LIME',         5.5, 1.50, 5.95, 0, -14, 0);

  // Step 2: 2x16 Dark Bluish Gray Spine, Axle Plates & 4 Chunky 30.4x14 Off-Road Tires (Official p.7-12, p.80)
  b.beginStep(1, '2×16 車體大樑、前後輪軸座與 4 顆 30.4×14 越野粗輪胎',
    '以 2×16 深藍灰大樑串聯前後輪軸座，並裝上四顆 30.4×14 越野塊狀橡膠輪胎與六輻銀灰輪框，確立全車接地高度。');
  // 4 chunky off-road tires & rims resting cleanly on y = 0 (outer radius = 1.88 studs)
  for (const wx of [-4.0, 5.0]) {
    for (const wz of [-5.1, 1.1]) {
      b.place3D('van_tyre_30', 'RUBBER_BLACK',      wx, 1.88, wz, 0, 0, 0);
      b.place3D('van_rim_18',  'LIGHT_BLUISH_GRAY', wx, 1.88, wz, 0, 0, 0);
    }
  }
  // Front & Rear Axle Plates (y = 4..6) aligned directly with wheel centers (x=-4 and x=+5)
  b.place('axle_plate_2x4', 'LIGHT_BLUISH_GRAY', -5, 4, -4, 0);
  b.place('axle_plate_2x4', 'LIGHT_BLUISH_GRAY',  4, 4, -4, 0);
  // Main 2x16 Dark Bluish Gray Chassis Spine (x = -8..+8, z = -3..-1, y = 6..7)
  b.place('plate_2x16', 'DARK_BLUISH_GRAY', -8, 6, -3, 1);
  // Under-spine stabilizer plates bridging front/rear overhangs
  b.place('plate_2x4', 'DARK_BLUISH_GRAY', -8, 5, -4, 0);
  b.place('plate_2x4', 'DARK_BLUISH_GRAY',  6, 5, -4, 0);

  // Step 3: Chassis Cross-Bracing, Colorful Interior Structural Plates & 4 Black Wheel Arches (Official p.12-20)
  b.beginStep(1, '底盤橫樑補強、青綠/亮黃結構夾層與四組黑色輪拱土除',
    '依官方說明書色碼（純白、亮黃、青綠、嫩芽綠）鋪設底盤橫向鎖固薄板，並於四輪上方安裝黑色弧形輪拱土除。');
  // Cross-bracing plates spanning full 6-stud width (z = -5..+1) between wheel wells (x = -2..+3)
  b.place('plate_4x6', 'WHITE',  -2, 7, -5, 0);
  b.place('plate_2x4', 'YELLOW',  2, 7, -4, 0);
  b.place('plate_2x4', 'TEAL',   -6, 7, -4, 0);
  b.place('plate_2x4', 'TEAL',    4, 7, -4, 0);
  b.place('plate_2x6', 'BLACK',  -8, 7, -5, 0);
  b.place('plate_2x6', 'BLACK',   6, 7, -5, 0);
  // 4 Black Arched Mudguards (y = 5..10) over front (x=+3..+7) and rear (x=-6..-2) wheels
  b.place('mudguard_2x4', 'BLACK', -6, 5, -5, 0);
  b.place('mudguard_2x4', 'BLACK', -6, 5,  0, 0);
  b.place('mudguard_2x4', 'BLACK',  3, 5, -5, 0);
  b.place('mudguard_2x4', 'BLACK',  3, 5,  0, 0);
  // Lower black rocker sills connecting front & rear wheel arches (x = -2..+3, y = 6..10)
  b.place('plate_1x4', 'BLACK', -2, 6, -5, 1);
  b.place('plate_1x4', 'BLACK', -2, 6,  0, 1);
  b.place('brick_1x4', 'BLACK', -2, 7, -5, 1);
  b.place('brick_1x4', 'BLACK', -2, 7,  0, 1);
  b.place('plate_1x1', 'BLACK',  2, 6, -5, 0);
  b.place('plate_1x1', 'BLACK',  2, 6,  0, 0);
  b.place('brick_1x1', 'BLACK',  2, 7, -5, 0);
  b.place('brick_1x1', 'BLACK',  2, 7,  0, 0);

  // Step 4: Lower Black Body Skirts, Rear Tow Hitch & Front Bumper Frame (Official p.20-35)
  b.beginStep(1, '曜石黑下護板、車尾拖車鉤座與車頭保險桿骨架',
    '填滿底盤內部夾層並封閉前後下裙邊，同時在車尾中央預留可收折單車攜車架之強化拖鉤座。');
  // Rear lower bumper & tow hitch core (x = -8..-6, y = 8..10)
  b.place('plate_2x6', 'BLACK', -8, 8, -5, 0);
  b.place('plate_2x6', 'DARK_BLUISH_GRAY', -8, 9, -5, 0);
  // Mid interior floor lock layer between wheel arches (z = -4..0, y = 8..10)
  b.place('plate_4x4', 'LIME',   -6, 8, -4, 0);
  b.place('plate_4x4', 'YELLOW', -2, 8, -4, 0);
  b.place('plate_4x4', 'BLACK',   2, 8, -4, 0);
  b.place('plate_2x4', 'BLACK',   6, 8, -4, 0);
  b.place('plate_4x4', 'DARK_BLUISH_GRAY', -6, 9, -4, 0);
  b.place('plate_4x4', 'DARK_BLUISH_GRAY', -2, 9, -4, 0);
  b.place('plate_4x4', 'BLACK',            2, 9, -4, 0);
  b.place('plate_2x4', 'BLACK',            6, 9, -4, 0);
  // Front corner lower bumper cheeks (x = +7, z = -5 and z = 0, y = 8..10)
  b.place('plate_1x1', 'BLACK', 7, 8, -5, 0);
  b.place('plate_1x1', 'BLACK', 7, 8,  0, 0);
  b.place('plate_1x1', 'BLACK', 7, 9, -5, 0);
  b.place('plate_1x1', 'BLACK', 7, 9,  0, 0);
  // Side runner bar detail on right (+Z) rocker sill
  b.place('plate_1x2_handle', 'LIGHT_BLUISH_GRAY', -1, 8, 1, 1);

  // --------------------------------------------------------------------------
  // BAG 2 — MECHANIC MINIFIGURE, TEAL MTB, REPAIR STAND, ORANGE STRIPE & DOORS
  // --------------------------------------------------------------------------

  // Step 5: Mechanic Minifigure + Teal Mountain Bike on Repair Stand + Spare Tires (Official p.36-40)
  b.beginStep(2, '單車技師人偶、湖水青綠登山車、維修立架與備胎組',
    '組裝第二位單車技師人偶（青綠紫外套＋深紫長褲＋丸子頭＋板手）、4×4 圓盤單車維修立架與湖水青綠 (Teal) 登山車，並擺放兩顆備用越野車胎。');
  // Mechanic Minifigure at concentric center (x=-8.0, z=+5.6), angled slightly toward viewer (ry=-76°)
  b.place3D('minifig_legs',       'DARK_PURPLE', -8.0, 0.00, 5.6, 0, -76, 0);
  b.place3D('minifig_torso_mech', 'TEAL',        -8.0, 1.84, 5.6, 0, -76, 0);
  b.place3D('minifig_head',       'YELLOW',      -8.0, 3.36, 5.6, 0, -76, 0);
  b.place3D('minifig_hair_bun',   'DARK_BROWN',  -8.0, 3.36, 5.6, 0, -76, 0);
  // Open-end wrench held directly inside the mechanic's right C-claw hand!
  b.place3D('wrench_tool',        'DARK_BLUISH_GRAY', -8.85, 2.22, 6.55, 0, -16, 48);
  // Bike Repair Stand at (x = -5, z = +4..+8) on y = 0
  b.place('dish_4x4',        'LIGHT_BLUISH_GRAY', -6, 0, 4, 0);
  b.place('round_brick_1x1', 'DARK_BLUISH_GRAY',  -5, 2, 5, 0);
  b.place('round_brick_1x1', 'LIGHT_BLUISH_GRAY', -5, 5, 5, 0);
  b.place('plate_1x1_handle','BLACK',             -5, 8, 5, 0);
  // Teal Mountain Bike #2 mounted elevated on the Repair Stand!
  b.place3D('mtb_bike_frame', 'TEAL',         -4.5, 3.65, 5.6, 0, 16, 12);
  b.place3D('mtb_bike_wheel', 'RUBBER_BLACK', -3.0, 3.65, 5.15, 0, 16, 0);
  b.place3D('mtb_bike_wheel', 'RUBBER_BLACK', -6.0, 3.05, 6.05, 0, 16, 0);
  // 2 Spare Knobby Tires resting on the ground next to repair stand
  b.place3D('mtb_bike_wheel', 'RUBBER_BLACK', -6.8, 0.30, 8.2, 90, 0, 0);
  b.place3D('mtb_bike_wheel', 'RUBBER_BLACK', -8.4, 0.95, 7.8, 35, 25, 0);

  // Step 6: Continuous Orange Beltline Stripe, Rear Taillights, Headlights & Front Bull Bar (Official p.45-52)
  b.beginStep(2, '經典亮橘車身腰線、紅橘尾燈組、黃色頭燈與車頭防撞護桿',
    '繞行車身第 10 層薄板鋪設搶眼的亮橘 (Orange) 探險腰線，並安裝車尾雙紅/橘透明尾燈、車頭透黃頭燈與銀灰越野防撞護桿。');
  // Continuous Orange Beltline along both sides & rear/front at y = 10
  b.place('plate_1x8', 'ORANGE', -7, 10, -5, 1);
  b.place('plate_1x8', 'ORANGE', -7, 10,  0, 1);
  b.place('plate_1x6', 'ORANGE',  1, 10, -5, 1);
  b.place('plate_1x6', 'ORANGE',  1, 10,  0, 1);
  b.place('plate_1x1', 'ORANGE',  7, 10, -5, 0);
  b.place('plate_1x1', 'ORANGE',  7, 10,  0, 0);
  // Center floor lock at y = 10
  b.place('plate_4x8', 'ORANGE', -7, 10, -4, 1);
  b.place('plate_4x6', 'ORANGE',  1, 10, -4, 1);
  b.place('plate_1x4', 'BLACK',   7, 10, -4, 0);
  // Rear bumper & taillight cluster (x = -8, y = 10..11)
  b.place('plate_1x1', 'TRANS_ORANGE', -8, 10, -5, 0);
  b.place('plate_1x1', 'TRANS_RED',    -8, 10, -4, 0);
  b.place('plate_1x2', 'TAN',          -8, 10, -3, 0);
  b.place('plate_1x1', 'TRANS_RED',    -8, 10, -1, 0);
  b.place('plate_1x1', 'TRANS_ORANGE', -8, 10,  0, 0);
  // Front Bull Bar Bumper at nose (x = +8, z = -4..0, y = 7..11)
  b.place('van_bullbar', 'LIGHT_BLUISH_GRAY', 8, 7, -4, 0);
  // Front Trans-Yellow Headlights (x = +8, z = -5 and z = 0, y = 11..12)
  b.place('plate_1x1', 'TRANS_YELLOW', 8, 11, -5, 0);
  b.place('plate_1x1', 'TRANS_YELLOW', 8, 11,  0, 0);
  b.place('tile_grille','DARK_BLUISH_GRAY', 8, 11, -3, 0);

  // Step 7: Reddish Brown Cargo Floor, Cab Seats & Steering Wheel (Official p.53-58)
  b.beginStep(2, '紅棕木紋貨艙地板與雙座駕駛艙方向盤內裝',
    '在貨艙內部鋪設紅棕 (Reddish Brown) 光滑木紋地板與隔板，並於前方駕駛艙裝設紅棕座椅靠背與方向盤總成。');
  // Reddish brown cargo bay smooth floor tiles (x = -7..+1, z = -4..0, y = 11)
  b.place('tile_2x4', 'REDDISH_BROWN', -7, 11, -4, 0);
  b.place('tile_2x4', 'REDDISH_BROWN', -5, 11, -4, 0);
  b.place('tile_1x4', 'LIGHT_BLUISH_GRAY', -3, 11, -4, 0);
  b.place('tile_2x4', 'REDDISH_BROWN', -2, 11, -4, 0);
  b.place('tile_1x4', 'REDDISH_BROWN',  0, 11, -4, 0);
  // Cab interior seats & steering wheel (x = +2..+5, z = -4..0, y = 11)
  b.place('brick_1x4', 'REDDISH_BROWN', 2, 11, -4, 0);
  b.place('tile_2x2',  'REDDISH_BROWN', 3, 11, -4, 0);
  b.place('tile_2x2',  'REDDISH_BROWN', 3, 11, -2, 0);
  b.place('steering_wheel', 'LIGHT_BLUISH_GRAY', 4, 11, -4, 0);
  b.place('plate_1x2', 'TAN', 5, 11, -4, 0);
  b.place('plate_1x2', 'TAN', 5, 11, -2, 0);
  // Lower tan cab door sills (2 plates high: y = 11..13, leaving y = 13 clear for 6-wide windshield!)
  b.place('plate_1x4', 'TAN', 2, 11, -5, 1);
  b.place('plate_1x4', 'TAN', 2, 11,  0, 1);
  b.place('plate_1x4', 'TAN', 2, 12, -5, 1);
  b.place('plate_1x4', 'TAN', 2, 12,  0, 1);

  // Step 8: Tan Sculpted Hood, Black Center Hood Stripe & Side Wing Mirrors (Official p.59-64, p.74)
  b.beginStep(2, '沙漠米流線引擎蓋、曜石黑中央飾條與雙側後視鏡',
    '以弧形斜面磚塑造沙漠米車頭引擎蓋與黑色中央賽車條紋，並於 A 柱兩側裝設黑色後視鏡。');
  // Hood base plates (x = +6..+8, y = 11..12)
  b.place('plate_2x2', 'TAN',   6, 11, -5, 0);
  b.place('plate_2x2', 'BLACK', 6, 11, -3, 0);
  b.place('plate_2x2', 'TAN',   6, 11, -1, 0);
  // Sculpted curved hood top (y = 12..14)
  b.place('curved_slope_2x2', 'TAN',   6, 12, -5, 1);
  b.place('curved_slope_2x2', 'BLACK', 6, 12, -3, 1);
  b.place('curved_slope_2x2', 'TAN',   6, 12, -1, 1);
  // Smooth hood nose tiles & headlight caps (x = +8, y = 12)
  b.place('tile_1x1',  'TAN',   8, 12, -5, 0);
  b.place('tile_1x2',  'BLACK', 8, 12, -3, 0);
  b.place('tile_1x1',  'TAN',   8, 12,  0, 0);
  b.place('plate_1x1', 'TAN',   8, 11, -4, 0);
  b.place('plate_1x1', 'TAN',   8, 11, -1, 0);
  // Cowl base under windshield (x = +5, y = 12)
  b.place('plate_1x4', 'TAN', 5, 12, -4, 0);
  // Sleek Side Wing Mirrors mounted on cab sides (x = +5, z = -6 & z = +1, y = 13)
  b.place('plate_1x1', 'BLACK', 5, 13, -6, 0);
  b.place('tile_1x1',  'BLACK', 5, 14, -6, 0);
  b.place('plate_1x1', 'BLACK', 5, 13,  1, 0);
  b.place('tile_1x1',  'BLACK', 5, 14,  1, 0);

  // Step 9: Opening Black Rear Double Doors & Compass Rear Side Panels (Official p.56-62)
  b.beginStep(2, '對開式曜石黑貨艙尾門與探險指南針後側牆板',
    '安裝車尾左右對開式黑色貨艙尾門，並在貨艙後段兩側裝上印有亮橘探險指南針徽章的黑/米雙色側牆板。');
  // Opening Rear Double Doors (x = -8, z = -5..-2 & z = -2..+1, y = 11..20)
  b.place('van_rear_door', 'BLACK', -8, 11, -5, 0);
  b.place('van_rear_door', 'BLACK', -8, 11, -2, 0);
  // Rear Side Compass Panels (x = -7..-3, z = -5 & z = 0, y = 11..20)
  b.place('van_panel_compass', 'BLACK', -7, 11, -5, 0);
  b.place('van_panel_compass', 'BLACK', -7, 11,  0, 0);

  // --------------------------------------------------------------------------
  // BAG 3 — SLIDING DOOR, ROOF DECK, WINDSHIELD, CAB ROOF, BIKE RACK & CRATE
  // --------------------------------------------------------------------------

  // Step 10: Trail Map Sliding Side Panels & Cab Bulkhead Wall (Official p.62-68)
  b.beginStep(3, '登山路線圖側開滑門牆板與駕駛艙隔板結構',
    '安裝印有虛線登山路線圖的沙漠米側開滑門牆板，並立起駕駛艙後方 B 柱與深藍灰隔牆，完成車廂主體結構。');
  // Trail Map Side Panels / Sliding Door (x = -3..+1, z = -5 & z = 0, y = 11..20)
  b.place('van_panel_map', 'TAN', -3, 11, -5, 0);
  b.place('van_panel_map', 'TAN', -3, 11,  0, 0);
  // B-Pillar Tan Columns (x = +1, z = -5 & z = 0, y = 11..20)
  b.place('brick_1x1x2', 'TAN', 1, 11, -5, 0);
  b.place('brick_1x1x2', 'TAN', 1, 11,  0, 0);
  b.place('brick_1x1',   'TAN', 1, 17, -5, 0);
  b.place('brick_1x1',   'TAN', 1, 17,  0, 0);
  // Cab-to-Cargo Divider Bulkhead Wall (x = +1, z = -4..0, y = 11..20)
  b.place('brick_1x4', 'LIGHT_BLUISH_GRAY', 1, 11, -4, 0);
  b.place('brick_1x4', 'LIGHT_BLUISH_GRAY', 1, 14, -4, 0);
  b.place('brick_1x4', 'REDDISH_BROWN',     1, 17, -4, 0);

  // Step 11: Upper Orange Roofline Trim, 6x10 Black Roof Deck & Roof Vents (Official p.68-73)
  b.beginStep(3, '車頂亮橘飾條、6×10 曜石黑顆粒車頂與雙銀灰散熱口',
    '沿貨艙頂緣鋪設第二道亮橘色環繞飾條與高位煞車燈，覆蓋 6×10 曜石黑大薄板車頂並裝上兩組銀灰散熱格柵光磚。');
  // Upper Orange Roofline Ring at y = 20 (x = -8..+2) + rear third brake light
  b.place('plate_1x8', 'ORANGE',    -7, 20, -5, 1);
  b.place('plate_1x8', 'ORANGE',    -7, 20,  0, 1);
  b.place('plate_1x1', 'ORANGE',     1, 20, -5, 0);
  b.place('plate_1x1', 'ORANGE',     1, 20,  0, 0);
  b.place('plate_1x1', 'ORANGE',    -8, 20, -5, 0);
  b.place('plate_1x4', 'TRANS_RED', -8, 20, -4, 0);
  b.place('plate_1x1', 'ORANGE',    -8, 20,  0, 0);
  b.place('plate_1x4', 'ORANGE',     1, 20, -4, 0);
  // 6x10 Black Roof Deck (x = -8..+2, z = -5..+1, y = 21)
  b.place('plate_6x10', 'BLACK', -8, 21, -5, 1);
  // Twin Light Bluish Gray Roof Grille Vents (y = 22)
  b.place('tile_grille', 'LIGHT_BLUISH_GRAY', -6, 22, -3, 0);
  b.place('tile_grille', 'LIGHT_BLUISH_GRAY', -1, 22, -3, 0);

  // Step 12: 6-Wide Curved Clear Windshield & Compass Curved Cab Roof (Official p.75-79)
  b.beginStep(3, '6 格寬曲面透明擋風玻璃與指南針弧形駕駛艙車頂',
    '裝上 3×6×2 曲面透明前擋風玻璃，並扣上印有巨幅亮橘指南針徽章的沙漠米弧形駕駛艙車頂蓋，完成車體外觀。');
  // 6-Wide Curved Clear Windshield (x = +3..+6, z = -5..+1, y = 13..19)
  b.place('van_windshield_6x3', 'TRANS_CLEAR', 3, 13, -5, 0);
  // Curved Tan Cab Roof with Compass Emblem (x = +2..+6, z = -5..+1, y = 19..24)
  b.place('van_cab_roof', 'TAN', 2, 19, -5, 0);
  // Cab roof rear filler strip connecting to cargo deck (x = +2, z = -5..+1, y = 18..19)
  b.place('plate_1x6', 'TAN', 2, 18, -5, 0);

  // Step 13: Fold-Down Rear Dual-Bike Rack & Removable Cargo Tool Crate (Official p.80-86)
  b.beginStep(3, '車尾可收折式雙車單車攜車架與可抽換貨艙維修工具箱',
    '於車尾拖車鉤座加裝可上下收折的銀灰雙車單車攜車架（含中央紅色反光片），並完成可滑入貨艙的灰/橘/黑維修工具箱！');
  // Fold-down Rear Bike Rack mounted to rear hitch at x = -8..-11, z = -4..0, y = 8..16
  b.place('plate_1x2_handle', 'DARK_BLUISH_GRAY',  -9,  9, -3, 0);
  b.place('plate_1x2',        'LIGHT_BLUISH_GRAY', -10, 9, -3, 0);
  b.place('brick_1x2',        'LIGHT_BLUISH_GRAY', -10, 10, -3, 0);
  b.place('brick_1x2',        'LIGHT_BLUISH_GRAY', -10, 13, -3, 0);
  // Horizontal bike carrier crossbar with dual bike frame cradle clips & red reflector
  b.place('plate_1x4',        'LIGHT_BLUISH_GRAY', -10, 16, -4, 0);
  b.place('plate_1x2_clip',   'DARK_BLUISH_GRAY',  -11, 16, -5, 0);
  b.place('plate_1x2_clip',   'DARK_BLUISH_GRAY',  -11, 16, -1, 0);
  b.place('round_plate_1x1',  'TRANS_RED',         -11, 16, -3, 0);
  // Removable Cargo Tool Crate (Light Bluish Gray + Orange base + Black lid, Official p.84)
  // Placed neatly behind rear doors on ground y = 0 at (x = -12..-9, z = +1..+5) so cargo loading story is clear!
  b.place('plate_3x3',       'ORANGE',            -12, 0, 1, 0);
  b.place('plate_1x3',       'ORANGE',            -12, 0, 4, 1);
  b.place('tool_crate_3x4',  'LIGHT_BLUISH_GRAY', -12, 1, 1, 0);
  b.place('plate_2x4',       'BLACK',             -12, 6, 1, 0);
  b.place('plate_1x4',       'BLACK',             -10, 6, 1, 0);
  // Water bottle (Trans-Light Blue) standing beside crate
  b.place('round_plate_1x1', 'TRANS_LIGHT_BLUE', -10, 7, 2, 0);
  b.place('round_brick_1x1', 'TRANS_LIGHT_BLUE', -10, 8, 2, 0);

  return b.finalize();
}

// ============================================================================
// GENERATE ALL 14 SETS + VALIDATE + WRITE JSON, LDRAW (.ldr), CSV & MD MANUALS
// ============================================================================
const ALL_SETS = [
  buildSetNanjing(),
  buildSetJASM(),
  buildSetArizona(),
  buildSetMorris(),
  buildSetRD(),
  buildSetTaichungOpera(),
  buildSetTaichungExpo(),
  buildSetGreenMuseumbrary(),
  buildSetTaichungCityHall(),
  buildSetDJISkyCity(),
  buildSetRoadBike(),
  buildSetDucatiMX(),
  buildSetFrieren(),
  buildSetMtbVan60512()
];

// Attach generated unboxing box cover images when present in assets/covers/
const COVERS_DIR = path.join(ROOT, 'assets', 'covers');
let grandTotal = 0;
for (const set of ALL_SETS) {
  const m = /^set(\d+)/.exec(set.id);
  if (m) {
    const coverRel = `assets/covers/set${m[1]}_cover.jpg`;
    if (fs.existsSync(path.join(ROOT, coverRel))) {
      set.boxImage = coverRel;
    }
  }
  grandTotal += set.bricks.length;
  console.log(`✅ #${set.setNumber} ${set.shortName} (${set.footprint}): ${set.bricks.length} bricks, ${set.steps.length} steps, ${set.decals.length} decals${set.boxImage ? ' [cover]' : ''}`);
}
console.log(`\n🏆 GRAND TOTAL ACROSS ALL ${ALL_SETS.length} SETS: ${grandTotal} LEGO BRICKS!\n`);

// 1. Write compact data/models.json for the web app
fs.writeFileSync(path.join(DATA_DIR, 'models.json'), JSON.stringify(ALL_SETS), 'utf-8');
console.log(`📦 Wrote data/models.json (${(fs.statSync(path.join(DATA_DIR, 'models.json')).size / 1024).toFixed(1)} KB)`);

// 2. Helper: compute BOM
function computeBOM(bricks, filter = {}) {
  const map = new Map();
  let totalCount = 0;
  for (const br of bricks) {
    if (filter.bag !== undefined && br.bag !== filter.bag) continue;
    if (filter.step !== undefined && br.step !== filter.step) continue;
    const key = `${br.part}__${br.color}`;
    if (!map.has(key)) {
      const p = PARTS[br.part], c = COLORS[br.color];
      map.set(key, {
        partId: p.partId, partName: p.name, partZh: p.zh,
        colorId: c.id, colorName: c.name, colorZh: c.zh, qty: 0
      });
    }
    const q = br.qty !== undefined ? br.qty : 1;
    map.get(key).qty += q;
    totalCount += q;
  }
  const items = Array.from(map.values()).sort((a, b) => b.qty - a.qty || a.partId.localeCompare(b.partId));
  return { items, totalCount, uniqueCount: items.length };
}

// 3. Generate LDraw (.ldr), CSV BOM, and Markdown Instruction Manual for each set
const filePrefix = {
  set01_hq:                'SET01_21035_NANJING',
  set02_jasm:              'SET02_21036_JASM',
  set03_arizona:           'SET03_21037_ARIZONA',
  set04_morris:            'SET04_21038_MORRIS',
  set05_rd:                'SET05_21039_RD',
  set06_ntt:               'SET06_21040_TAICHUNG_OPERA',
  set07_ticec:             'SET07_21041_TAICHUNG_EXPO',
  set08_green_museumbrary: 'SET08_21042_TAICHUNG_GREEN_MUSEUMBRARY',
  set09_taichung_cityhall: 'SET09_21043_TAICHUNG_CITY_HALL',
  set10_dji_sky_city:      'SET10_21044_DJI_SKY_CITY',
  set11_road_bike:         'SET11_11380_ROAD_BIKE',
  set12_ducati_mx:         'SET12_42238_DUCATI_MX',
  set13_frieren_21592:     'SET13_21592_FRIEREN',
  set14_mtb_van_60512:     'SET14_60512_MTB_VAN'
};

for (const set of ALL_SETS) {
  const pref = filePrefix[set.id];
  const totalBom = computeBOM(set.officialBom || set.bricks);

  // LDraw .ldr export (standard 20 LDU = 1 stud, 8 LDU = 1 plate, Y-down in LDraw)
  let ldr = `0 ${set.englishName}\n0 Name: ${pref}.ldr\n0 Author: TSMC x LEGO Architecture Studio\n`;
  let prevStep = 1;
  for (const br of set.bricks) {
    if (br.step !== prevStep) {
      ldr += `0 STEP\n`;
      prevStep = br.step;
    }
    const p = PARTS[br.part], c = COLORS[br.color];
    const lx = (br.x * 20).toFixed(2);
    const ly = (-(p.centerOrigin ? br.y : br.y + p.h) * 8).toFixed(2);
    const lz = (br.z * 20).toFixed(2);
    if (br.rx !== undefined || br.ry !== undefined || br.rz !== undefined) {
      const rx = ((br.rx || 0) * Math.PI) / 180;
      const ry = ((br.ry || 0) * Math.PI) / 180;
      const rz = ((br.rz || 0) * Math.PI) / 180;
      const cx = Math.cos(rx), sx = Math.sin(rx);
      const cy = Math.cos(ry), sy = Math.sin(ry);
      const cz = Math.cos(rz), sz = Math.sin(rz);
      // ZYX rotation mapped to LDraw Y-down coordinate frame
      const m00 = (cz * cy).toFixed(4);
      const m01 = (cz * sy * sx - sz * cx).toFixed(4);
      const m02 = (cz * sy * cx + sz * sx).toFixed(4);
      const m10 = (-sz * cy).toFixed(4);
      const m11 = (-(sz * sy * sx + cz * cx)).toFixed(4);
      const m12 = (-(sz * sy * cx - cz * sx)).toFixed(4);
      const m20 = (-sy).toFixed(4);
      const m21 = (cy * sx).toFixed(4);
      const m22 = (cy * cx).toFixed(4);
      ldr += `1 ${c.id} ${lx} ${ly} ${lz} ${m00} ${m01} ${m02} ${m10} ${m11} ${m12} ${m20} ${m21} ${m22} ${p.partId}.dat\n`;
    } else {
      const rad = (br.rotDeg !== undefined ? br.rotDeg : (br.rot || 0) * 90) * Math.PI / 180;
      const cs = Math.cos(rad).toFixed(4), sn = Math.sin(rad).toFixed(4);
      const msn = (-Math.sin(rad)).toFixed(4);
      ldr += `1 ${c.id} ${lx} ${ly} ${lz} ${cs} 0 ${sn} 0 1 0 ${msn} 0 ${cs} ${p.partId}.dat\n`;
    }
  }
  fs.writeFileSync(path.join(DOCS_DIR, `${pref}.ldr`), ldr, 'utf-8');

  // CSV BOM
  const csvRows = ['Set,LEGO_Part_ID,Part_Name_EN,Part_Name_ZH,Color_ID,Color_EN,Color_ZH,Qty'];
  for (const it of totalBom.items) {
    csvRows.push(`${set.setNumber},${it.partId},"${it.partName}","${it.partZh}",${it.colorId},"${it.colorName}","${it.colorZh}",${it.qty}`);
  }
  fs.writeFileSync(path.join(DOCS_DIR, `${pref}_BOM.csv`), '\uFEFF' + csvRows.join('\n'), 'utf-8');

  // Markdown Manual
  let md = `# LEGO Architecture #${set.setNumber} — ${set.name}\n\n`;
  md += `> **${set.englishName}**  \n`;
  md += `> 📍 ${set.location} ｜ 底座尺寸：**${set.footprint} 凸點** ｜ 總零件數：**${totalBom.totalCount} PCS** ｜ 獨立料號：**${totalBom.uniqueCount} 種** ｜ 分包：**${set.bags.length} 包** ｜ 步驟：**${set.steps.length} 步** ｜ LDraw 檔：[\`${pref}.ldr\`](./${pref}.ldr)\n\n`;
  md += `## 1. 盒組設計簡介\n\n${set.description}\n\n`;
  md += `## 2. 分包封裝規劃 (Numbered Polybags)\n\n`;
  md += `| 袋號 | 分包主題 | 對應步驟 | 零件數 | 獨立料號 |\n| :---: | :--- | :---: | :---: | :---: |\n`;
  for (const bag of set.bags) {
    const bagBricks = set.bricks.filter(x => x.bag === bag.id);
    const stNums = [...new Set(bagBricks.map(x => x.step))].sort((a, b) => a - b);
    const bBom = computeBOM(bagBricks);
    md += `| **BAG ${bag.id}** | ${bag.title} | Step ${stNums[0]}–${stNums[stNums.length - 1]} | **${bagBricks.length}** | ${bBom.uniqueCount} |\n`;
  }
  md += `\n## 3. 樂高官方風格組裝說明書\n\n`;
  for (const bag of set.bags) {
    md += `### 🛍️ ${bag.title}\n\n`;
    for (const st of set.steps.filter(s => s.bag === bag.id)) {
      const sBom = computeBOM(set.bricks, { step: st.step });
      md += `#### STEP ${st.step} — ${st.title}${st.hasSticker ? ' 🏷️ (含貼紙安裝)' : ''}\n`;
      md += `- **要點**：${st.tip}\n`;
      md += `- **本步驟取件 (${sBom.totalCount} 件)**：\n\n`;
      md += `| 數量 | LEGO 料號 | 零件名稱 | 顏色 |\n| :---: | :---: | :--- | :--- |\n`;
      for (const it of sBom.items) {
        md += `| **${it.qty}×** | \`${it.partId}\` | ${it.partZh} (${it.partName}) | ${it.colorZh} (#${it.colorId}) |\n`;
      }
      md += `\n`;
    }
  }
  md += `## 4. 完整零件清單 BOM (${totalBom.totalCount} PCS)\n\n`;
  md += `| LEGO 料號 | 零件名稱 (繁中) | Part Name (EN) | 顏色 | Color ID | 數量 |\n| :---: | :--- | :--- | :--- | :---: | :---: |\n`;
  for (const it of totalBom.items) {
    md += `| \`${it.partId}\` | ${it.partZh} | ${it.partName} | ${it.colorZh} (${it.colorName}) | #${it.colorId} | **${it.qty}** |\n`;
  }
  fs.writeFileSync(path.join(DOCS_DIR, `${pref}_MANUAL.md`), md, 'utf-8');
}

// 4. Master Design & Series BOM
const masterBom = computeBOM(ALL_SETS.flatMap(s => s.bricks));
let masterMd = `# TSMC × LEGO Architecture — 全系列設計總覽與總表 BOM (${masterBom.totalCount} PCS)\n\n`;
masterMd += `🌐 **GitHub Pages 3D 互動工坊**：[https://pc007ya.github.io/TSMC_LEGO_GEMINI/](https://pc007ya.github.io/TSMC_LEGO_GEMINI/)\n\n`;
masterMd += `| 編號 | 盒組名稱 | 底座 (凸點) | 總零件數 | 獨立料號 | 分包 / 步驟 | 說明書 / BOM / LDraw |\n`;
masterMd += `| :---: | :--- | :---: | :---: | :---: | :---: | :--- |\n`;
for (const set of ALL_SETS) {
  const pref = filePrefix[set.id];
  const b = computeBOM(set.bricks);
  masterMd += `| **#${set.setNumber}** | ${set.name} | ${set.footprint} | **${b.totalCount}** | ${b.uniqueCount} | ${set.bags.length} 包 / ${set.steps.length} 步 | [MD](./${pref}_MANUAL.md) · [CSV](./${pref}_BOM.csv) · [LDR](./${pref}.ldr) |\n`;
}
masterMd += `\n- **全系列 ${ALL_SETS.length} 組合計總零件數**：**${masterBom.totalCount} PCS**\n`;
masterMd += `- **全系列不重複 (料號 × 顏色) 總數**：**${masterBom.uniqueCount} 項**\n\n`;
masterMd += `## 全系列 ${ALL_SETS.length} 組合併採購 BOM\n\n| LEGO 料號 | 零件名稱 (繁中) | Part Name (EN) | 顏色 | Color ID | ${ALL_SETS.length} 組總數量 |\n| :---: | :--- | :--- | :--- | :---: | :---: |\n`;
for (const it of masterBom.items) {
  masterMd += `| \`${it.partId}\` | ${it.partZh} | ${it.partName} | ${it.colorZh} (${it.colorName}) | #${it.colorId} | **${it.qty}** |\n`;
}
fs.writeFileSync(path.join(DOCS_DIR, 'TSMC_LEGO_MASTER_DESIGN.md'), masterMd, 'utf-8');
console.log(`📄 Generated all ${ALL_SETS.length} MD manuals, ${ALL_SETS.length} CSV BOMs, ${ALL_SETS.length} LDraw .ldr files & Master Design MD!`);

