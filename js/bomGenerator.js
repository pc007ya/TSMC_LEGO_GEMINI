import { PARTS, COLORS } from './legoCatalog.js';

/**
 * Dynamically computes 100% accurate BOM (Bill of Materials) directly from
 * a LEGO set's brick array. Supports filtering by bag or by step.
 */
export function computeBOM(bricks, filter = {}) {
  const map = new Map();
  let totalCount = 0;

  for (const b of bricks) {
    if (filter.bag !== undefined && b.bag !== filter.bag) continue;
    if (filter.step !== undefined && b.step !== filter.step) continue;

    const key = `${b.part}__${b.color}`;
    if (!map.has(key)) {
      const partDef = PARTS[b.part];
      const colorDef = COLORS[b.color];
      if (!partDef || !colorDef) {
        console.warn('Unknown part or color in BOM:', b);
        continue;
      }
      map.set(key, {
        key,
        partKey: b.part,
        partId: partDef.partId,
        partName: partDef.name,
        partZh: partDef.zh,
        shape: partDef.shape,
        w: partDef.w,
        d: partDef.d,
        h: partDef.h,
        print: partDef.print || null,
        colorKey: b.color,
        colorId: colorDef.id,
        colorName: colorDef.name,
        colorZh: colorDef.zh,
        hex: colorDef.hex,
        transparent: !!colorDef.transparent,
        qty: 0
      });
    }
    const q = b.qty !== undefined ? b.qty : 1;
    map.get(key).qty += q;
    totalCount += q;
  }

  const items = Array.from(map.values()).sort((a, b) => {
    if (b.qty !== a.qty) return b.qty - a.qty;
    return a.partId.localeCompare(b.partId);
  });

  return {
    items,
    totalCount,
    uniqueCount: items.length
  };
}

/**
 * Computes bag-level summaries (piece counts, step ranges) for a set.
 * When setData.officialBom is provided, bag piece counts and BOM items reflect
 * the 100% official LEGO polybag inventory while steps remain synced to 3D build steps.
 */
export function computeBagSummaries(setData) {
  const bomSource = setData.officialBom || setData.bricks;
  return setData.bags.map(bagMeta => {
    const bagBricks = setData.bricks.filter(b => b.bag === bagMeta.id);
    const stepNums = [...new Set(bagBricks.map(b => b.step))].sort((a, b) => a - b);
    const bagBomEntries = bomSource.filter(b => b.bag === bagMeta.id);
    const bom = computeBOM(bagBomEntries);
    return {
      ...bagMeta,
      pieceCount: bom.totalCount,
      uniqueParts: bom.uniqueCount,
      steps: stepNums,
      bom
    };
  });
}

/**
 * Generates an inline SVG miniature icon of a LEGO brick in its exact color
 * (just like real LEGO instruction manual callout boxes).
 */
export function renderPartSVG(item) {
  const fill = item.hex;
  const stroke = item.colorKey === 'WHITE' ? '#C4C9D0' : 'rgba(0,0,0,0.28)';
  const opacity = item.transparent ? '0.78' : '1';

  if (item.shape === 'round' || item.shape === 'round_plate' || item.shape === 'round_tile' || item.shape === 'dish' || item.shape === 'cone') {
    const isTall = item.h >= 3;
    return `
      <svg viewBox="0 0 44 44" class="part-svg" aria-hidden="true">
        <ellipse cx="22" cy="${isTall ? 31 : 27}" rx="12" ry="6" fill="${fill}" stroke="${stroke}" stroke-width="1.3" opacity="${opacity}"/>
        ${isTall ? `<rect x="10" y="15" width="24" height="16" fill="${fill}" opacity="${opacity}"/>
        <line x1="10" y1="15" x2="10" y2="31" stroke="${stroke}" stroke-width="1.2"/>
        <line x1="34" y1="15" x2="34" y2="31" stroke="${stroke}" stroke-width="1.2"/>` : ''}
        <ellipse cx="22" cy="${isTall ? 15 : 22}" rx="12" ry="6" fill="${fill}" stroke="${stroke}" stroke-width="1.3" opacity="${opacity}"/>
        ${item.shape !== 'round_tile' && item.shape !== 'dish' ? `<ellipse cx="22" cy="${isTall ? 13 : 20}" rx="5" ry="2.6" fill="${fill}" stroke="${stroke}" stroke-width="1.1"/>` : ''}
        ${item.print ? `<circle cx="22" cy="22" r="4.5" fill="#C91A09"/>` : ''}
      </svg>`;
  }

  if (item.shape === 'plant' || item.shape === 'flower') {
    return `
      <svg viewBox="0 0 44 44" class="part-svg" aria-hidden="true">
        <rect x="20" y="20" width="4" height="14" rx="1.5" fill="${fill}" stroke="${stroke}" stroke-width="1"/>
        <circle cx="22" cy="17" r="6" fill="${fill}" stroke="${stroke}" stroke-width="1.2"/>
        <circle cx="16" cy="21" r="4.5" fill="${fill}" stroke="${stroke}" stroke-width="1.1"/>
        <circle cx="28" cy="21" r="4.5" fill="${fill}" stroke="${stroke}" stroke-width="1.1"/>
      </svg>`;
  }

  if (item.shape === 'bike_tyre' || item.shape === 'disc_rotor' || item.shape === 'gear_64t' || item.shape === 'gear_20t' || item.shape === 'stand_roller') {
    const innerR = item.shape === 'bike_tyre' ? 12 : (item.shape === 'gear_64t' ? 10 : 5);
    return `
      <svg viewBox="0 0 44 44" class="part-svg" aria-hidden="true">
        <circle cx="22" cy="22" r="16" fill="none" stroke="${fill}" stroke-width="${16 - innerR}" opacity="${opacity}"/>
        <circle cx="22" cy="22" r="16" fill="none" stroke="${stroke}" stroke-width="1.1"/>
        ${item.shape !== 'bike_tyre' ? `<line x1="8" y1="22" x2="36" y2="22" stroke="${fill}" stroke-width="2.4"/><line x1="22" y1="8" x2="22" y2="36" stroke="${fill}" stroke-width="2.4"/><circle cx="22" cy="22" r="3.2" fill="${fill}" stroke="${stroke}" stroke-width="1"/>` : ''}
      </svg>`;
  }

  if (item.shape === 'bike_rim_seg' || item.shape === 'macaroni_arc' || item.shape === 'drop_hook') {
    return `
      <svg viewBox="0 0 44 44" class="part-svg" aria-hidden="true">
        <path d="M 9,30 A 18,18 0 0,1 35,14" fill="none" stroke="${fill}" stroke-width="6" stroke-linecap="round"/>
        <path d="M 9,30 A 18,18 0 0,1 35,14" fill="none" stroke="${stroke}" stroke-width="1.2" stroke-linecap="round"/>
      </svg>`;
  }

  if (item.shape === 'chain_link') {
    return `
      <svg viewBox="0 0 44 44" class="part-svg" aria-hidden="true">
        <rect x="10" y="17" width="24" height="10" rx="5" fill="${fill}" stroke="${stroke}" stroke-width="1.3"/>
        <circle cx="16" cy="22" r="2.5" fill="#FFFFFF" stroke="${stroke}" stroke-width="0.9"/>
        <circle cx="28" cy="22" r="2.5" fill="#FFFFFF" stroke="${stroke}" stroke-width="0.9"/>
      </svg>`;
  }

  if (item.shape === 'water_bottle' || item.shape === 'bottle_cap') {
    return `
      <svg viewBox="0 0 44 44" class="part-svg" aria-hidden="true">
        <rect x="14" y="13" width="16" height="22" rx="4" fill="${fill}" stroke="${stroke}" stroke-width="1.3"/>
        <rect x="18" y="8" width="8" height="5" rx="2" fill="${fill}" stroke="${stroke}" stroke-width="1.1"/>
      </svg>`;
  }

  if (item.shape === 'sti_lever') {
    return `
      <svg viewBox="0 0 44 44" class="part-svg" aria-hidden="true">
        <path d="M 16,8 L 28,10 L 25,36 L 19,34 Z" fill="${fill}" stroke="${stroke}" stroke-width="1.3"/>
      </svg>`;
  }

  if (item.shape === 'saddle_shell') {
    return `
      <svg viewBox="0 0 44 44" class="part-svg" aria-hidden="true">
        <path d="M 6,21 Q 18,17 38,22 L 36,26 Q 19,22 8,25 Z" fill="${fill}" stroke="${stroke}" stroke-width="1.3"/>
      </svg>`;
  }

  if (item.shape === 'aero_lug_3stud') {
    return `
      <svg viewBox="0 0 44 44" class="part-svg" aria-hidden="true">
        <rect x="7" y="17" width="30" height="10" rx="5" fill="${fill}" stroke="${stroke}" stroke-width="1.3"/>
        <circle cx="13" cy="22" r="2.2" fill="none" stroke="${stroke}" stroke-width="1.1"/>
        <circle cx="22" cy="22" r="2.2" fill="none" stroke="${stroke}" stroke-width="1.1"/>
        <circle cx="31" cy="22" r="2.2" fill="none" stroke="${stroke}" stroke-width="1.1"/>
      </svg>`;
  }

  if (item.shape === 'mx_tyre' || item.shape === 'mx_rim') {
    return `
      <svg viewBox="0 0 44 44" class="part-svg" aria-hidden="true">
        <circle cx="22" cy="22" r="15" fill="none" stroke="${fill}" stroke-width="${item.shape === 'mx_tyre' ? '5.5' : '3.2'}" stroke-dasharray="${item.shape === 'mx_tyre' ? '3.4 1.6' : 'none'}"/>
        <circle cx="22" cy="22" r="12.5" fill="none" stroke="${stroke}" stroke-width="1.2"/>
        ${item.shape === 'mx_rim' ? '<circle cx="22" cy="22" r="4" fill="' + fill + '" stroke="' + stroke + '" stroke-width="1"/><line x1="22" y1="8" x2="22" y2="36" stroke="' + fill + '" stroke-width="1.6"/><line x1="8" y1="22" x2="36" y2="22" stroke="' + fill + '" stroke-width="1.6"/>' : ''}
      </svg>`;
  }

  if (item.shape === 'mx_shock') {
    return `
      <svg viewBox="0 0 44 44" class="part-svg" aria-hidden="true">
        <line x1="10" y1="34" x2="34" y2="10" stroke="#555C63" stroke-width="3.2" stroke-linecap="round"/>
        <path d="M13,26 L18,31 M16,23 L21,28 M19,20 L24,25 M22,17 L27,22 M25,14 L30,19" stroke="${fill}" stroke-width="2.6" stroke-linecap="round"/>
        <circle cx="10" cy="34" r="3" fill="#555C63"/>
        <circle cx="34" cy="10" r="3" fill="#555C63"/>
      </svg>`;
  }

  if (item.shape === 'mx_fork') {
    return `
      <svg viewBox="0 0 44 44" class="part-svg" aria-hidden="true">
        <line x1="12" y1="34" x2="22" y2="22" stroke="#BCC4CC" stroke-width="3.4" stroke-linecap="round"/>
        <line x1="21" y1="23" x2="33" y2="9" stroke="${fill}" stroke-width="5.2" stroke-linecap="round"/>
        <circle cx="11" cy="35" r="2.8" fill="#1D2024"/>
      </svg>`;
  }

  if (item.shape === 'mx_engine') {
    return `
      <svg viewBox="0 0 44 44" class="part-svg" aria-hidden="true">
        <rect x="13" y="13" width="18" height="22" rx="2" fill="${fill}" stroke="${stroke}" stroke-width="1.3"/>
        <line x1="11" y1="18" x2="33" y2="18" stroke="${stroke}" stroke-width="1.5"/>
        <line x1="11" y1="23" x2="33" y2="23" stroke="${stroke}" stroke-width="1.5"/>
        <line x1="11" y1="28" x2="33" y2="28" stroke="${stroke}" stroke-width="1.5"/>
        <rect x="15" y="8" width="14" height="5" rx="1" fill="#9A8B6C" stroke="${stroke}" stroke-width="1.1"/>
      </svg>`;
  }

  if (item.shape === 'mx_gear_16t') {
    return `
      <svg viewBox="0 0 44 44" class="part-svg" aria-hidden="true">
        <circle cx="22" cy="22" r="12" fill="${fill}" stroke="${stroke}" stroke-width="2.2" stroke-dasharray="3.2 1.8"/>
        <circle cx="22" cy="22" r="4" fill="#555C63" stroke="${stroke}" stroke-width="1"/>
      </svg>`;
  }

  if (item.shape === 'mx_front_plate') {
    return `
      <svg viewBox="0 0 44 44" class="part-svg" aria-hidden="true">
        <rect x="12" y="7" width="20" height="30" rx="2" fill="${fill}" stroke="${stroke}" stroke-width="1.3"/>
        <rect x="15" y="16" width="14" height="16" rx="1" fill="#F6F7F9"/>
      </svg>`;
  }

  if (item.shape === 'mx_muffler' || item.shape === 'mx_fender' || item.shape === 'mx_panel' || item.shape === 'mx_side_plate' || item.shape === 'mx_shroud' || item.shape === 'mx_seat') {
    return `
      <svg viewBox="0 0 44 44" class="part-svg" aria-hidden="true">
        <path d="M 7,26 Q 20,14 37,19 L 34,29 Q 19,26 9,31 Z" fill="${fill}" stroke="${stroke}" stroke-width="1.3"/>
        ${item.print ? '<rect x="13" y="21" width="12" height="5" rx="1" fill="#F6F7F9"/>' : ''}
      </svg>`;
  }

  if (item.shape === 'bar' || item.shape === 'bike_spoke' || item.shape === 'technic_pin' || item.shape === 'aero_beam' || item.shape === 'stand_leg_clad' || item.shape === 'mx_exhaust_seg') {
    const bh = (item.shape === 'aero_beam' || item.shape === 'stand_leg_clad') ? 9 : 5;
    return `
      <svg viewBox="0 0 44 44" class="part-svg" aria-hidden="true">
        <rect x="6" y="${22 - bh / 2}" width="32" height="${bh}" rx="${bh / 2}" fill="${fill}" stroke="${stroke}" stroke-width="1.3"/>
        <line x1="10" y1="21" x2="34" y2="21" stroke="rgba(255,255,255,0.40)" stroke-width="1.1"/>
      </svg>`;
  }

  // Isometric-ish brick / plate / tile / slope representation
  const isPlate = item.h <= 1;
  const isSlope = item.shape === 'slope' || item.shape === 'curved_slope';
  const boxH = isPlate ? 8 : (item.h >= 6 ? 20 : 14);
  const topY = 26 - boxH;
  const hasStuds = item.shape === 'brick' || item.shape === 'plate' || item.shape === 'fluted_pillar';

  return `
    <svg viewBox="0 0 44 44" class="part-svg" aria-hidden="true">
      ${isSlope ? `
        <polygon points="8,30 36,30 36,16 18,16" fill="${fill}" stroke="${stroke}" stroke-width="1.3" opacity="${opacity}"/>
      ` : `
        <rect x="7" y="${topY}" width="30" height="${boxH}" rx="1.8" fill="${fill}" stroke="${stroke}" stroke-width="1.3" opacity="${opacity}"/>
        <rect x="7" y="${topY}" width="30" height="3.2" rx="1" fill="rgba(255,255,255,0.22)"/>
      `}
      ${hasStuds ? `
        <rect x="11" y="${topY - 3.2}" width="6" height="3.2" rx="1" fill="${fill}" stroke="${stroke}" stroke-width="1"/>
        <rect x="27" y="${topY - 3.2}" width="6" height="3.2" rx="1" fill="${fill}" stroke="${stroke}" stroke-width="1"/>
      ` : ''}
      ${item.shape === 'grille' || item.shape === 'fluted_pillar' ? `
        <line x1="13" y1="${topY + 2}" x2="13" y2="${topY + boxH - 2}" stroke="${stroke}" stroke-width="1.4"/>
        <line x1="22" y1="${topY + 2}" x2="22" y2="${topY + boxH - 2}" stroke="${stroke}" stroke-width="1.4"/>
        <line x1="31" y1="${topY + 2}" x2="31" y2="${topY + boxH - 2}" stroke="${stroke}" stroke-width="1.4"/>
      ` : ''}
      ${item.print ? `<rect x="14" y="${topY + 2}" width="16" height="4" rx="1" fill="#C91A09"/>` : ''}
    </svg>`;
}

/**
 * Export BOM as CSV string for download.
 */
export function exportBOMToCSV(setData) {
  const bom = computeBOM(setData.bricks);
  const header = ['Set ID', 'LEGO Part ID', 'Part Name (EN)', '零件名稱 (繁中)', 'Color ID', 'Color (EN)', '顏色', 'Quantity'];
  const rows = bom.items.map(item => [
    setData.setNumber,
    item.partId,
    `"${item.partName}"`,
    `"${item.partZh}"`,
    item.colorId,
    `"${item.colorName}"`,
    `"${item.colorZh}"`,
    item.qty
  ]);
  return [header.join(','), ...rows.map(r => r.join(','))].join('\n');
}
