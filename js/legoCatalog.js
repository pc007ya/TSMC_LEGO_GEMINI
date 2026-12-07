/**
 * Official LEGO Color Palette & Standard Part Catalog (High-Detail Architecture Edition)
 * Scale: 1 stud = 1.0 unit (8.0mm), 1 plate = 0.4 units (3.2mm), 1 brick = 1.2 units (9.6mm)
 */

import { OFFICIAL_11380_PARTS } from './official11380Parts.js';

export const STUD = 1.0;
export const PLATE = 0.4;
export const BRICK = 1.2;

export const COLORS = {
  WHITE:             { id: '1',   name: 'White',             zh: '純白',       hex: '#F6F7F9', roughness: 0.22, metalness: 0.02 },
  LIGHT_BLUISH_GRAY: { id: '194', name: 'Light Bluish Gray', zh: '淺藍灰',     hex: '#A8AEB4', roughness: 0.26, metalness: 0.05 },
  DARK_BLUISH_GRAY:  { id: '199', name: 'Dark Bluish Gray',  zh: '深藍灰',     hex: '#555C63', roughness: 0.28, metalness: 0.06 },
  BLACK:             { id: '26',  name: 'Black',             zh: '曜石黑',     hex: '#1D2024', roughness: 0.24, metalness: 0.05 },
  DARK_BROWN:        { id: '308', name: 'Dark Brown',        zh: '深棕',       hex: '#352218', roughness: 0.32, metalness: 0.02 },
  REDDISH_BROWN:     { id: '192', name: 'Reddish Brown',     zh: '紅棕',       hex: '#6B3D24', roughness: 0.30, metalness: 0.02 },
  TAN:               { id: '5',   name: 'Tan',               zh: '沙漠米',     hex: '#DAC596', roughness: 0.28, metalness: 0.02 },
  DARK_TAN:          { id: '138', name: 'Dark Tan',          zh: '深米棕',     hex: '#9A8B6C', roughness: 0.30, metalness: 0.02 },
  SAND_BLUE:         { id: '135', name: 'Sand Blue',         zh: '沙藍色',     hex: '#5B7B95', roughness: 0.26, metalness: 0.08 },
  DARK_BLUE:         { id: '140', name: 'Dark Blue',         zh: '海軍深藍',   hex: '#1B3A63', roughness: 0.24, metalness: 0.04 },
  BLUE:              { id: '23',  name: 'Bright Blue',       zh: '寶藍',       hex: '#0055BF', roughness: 0.22, metalness: 0.04 },
  RED:               { id: '21',  name: 'Bright Red',        zh: '台積紅',     hex: '#C91A09', roughness: 0.22, metalness: 0.03 },
  DARK_RED:          { id: '320', name: 'Dark Red',          zh: '暗酒紅',     hex: '#720E0F', roughness: 0.24, metalness: 0.04 },
  BRIGHT_GREEN:      { id: '37',  name: 'Bright Green',      zh: '鮮綠',       hex: '#1D8F44', roughness: 0.26, metalness: 0.02 },
  DARK_GREEN:        { id: '141', name: 'Dark Green',        zh: '深松綠',     hex: '#184A32', roughness: 0.28, metalness: 0.02 },
  LIME:              { id: '119', name: 'Lime',              zh: '嫩芽綠',     hex: '#9FC33A', roughness: 0.24, metalness: 0.02 },
  FLAT_SILVER:       { id: '315', name: 'Flat Silver',       zh: '金屬銀',     hex: '#BCC4CC', roughness: 0.28, metalness: 0.24 },
  TITANIUM_METALLIC: { id: '87',  name: 'Titanium Metallic', zh: '鈦金屬深灰', hex: '#687079', roughness: 0.32, metalness: 0.22 },
  RUBBER_BLACK:      { id: '256', name: 'Rubber Black',      zh: '霧黑橡膠',   hex: '#1B1E22', roughness: 0.62, metalness: 0.03 },
  ORANGE:            { id: '25',  name: 'Orange',            zh: '亮橘',       hex: '#FE8A18', roughness: 0.24, metalness: 0.02 },
  YELLOW:            { id: '24',  name: 'Bright Yellow',     zh: '亮黃',       hex: '#F2CD37', roughness: 0.22, metalness: 0.03 },
  LIGHT_NOUGAT:      { id: '78',  name: 'Light Nougat',      zh: '淺肉色',     hex: '#F6D7B3', roughness: 0.28, metalness: 0.02 },
  MEDIUM_NOUGAT:     { id: '84',  name: 'Medium Nougat',     zh: '中棕膚',     hex: '#AA7D55', roughness: 0.30, metalness: 0.02 },
  DARK_PINK:         { id: '47',  name: 'Dark Pink',         zh: '深粉紅',     hex: '#C870A0', roughness: 0.22, metalness: 0.04 },
  MAGENTA:           { id: '124', name: 'Magenta',           zh: '魔法粉紫',   hex: '#C4458B', roughness: 0.22, metalness: 0.04 },
  PEARL_GOLD:        { id: '297', name: 'Pearl Gold',        zh: '珍珠金',     hex: '#D4AF5A', roughness: 0.26, metalness: 0.26 },
  TEAL:              { id: '3',   name: 'Dark Turquoise',    zh: '湖水青綠',   hex: '#008F9B', roughness: 0.24, metalness: 0.03 },
  DARK_PURPLE:       { id: '85',  name: 'Dark Purple',       zh: '深紫羅蘭',   hex: '#3F3691', roughness: 0.26, metalness: 0.03 },
  TRANS_YELLOW:      { id: '46',  name: 'Trans-Yellow',      zh: '透亮頭燈黃', hex: '#F5CD2F', roughness: 0.06, metalness: 0.08, transparent: true, opacity: 0.80 },
  TRANS_ORANGE:      { id: '57',  name: 'Trans-Orange',      zh: '透亮方向橘', hex: '#F08F1C', roughness: 0.06, metalness: 0.08, transparent: true, opacity: 0.82 },
  TRANS_RED:         { id: '36',  name: 'Trans-Red',         zh: '透亮尾燈紅', hex: '#E01A1A', roughness: 0.06, metalness: 0.08, transparent: true, opacity: 0.84 },
  TRANS_LIGHT_BLUE:  { id: '42',  name: 'Trans-Light Blue',  zh: '透亮水藍',   hex: '#3AC5ED', roughness: 0.06, metalness: 0.08, transparent: true, opacity: 0.68 },
  TRANS_MEDIUM_BLUE: { id: '43',  name: 'Trans-Medium Blue', zh: '透海藍',     hex: '#0D8ECF', roughness: 0.06, metalness: 0.08, transparent: true, opacity: 0.78 },
  TRANS_DARK_BLUE:   { id: '33',  name: 'Trans-Dark Blue',   zh: '透深寶藍',   hex: '#0952BD', roughness: 0.06, metalness: 0.10, transparent: true, opacity: 0.80 },
  TRANS_BLACK:       { id: '111', name: 'Trans-Black',       zh: '燻黑透玻',   hex: '#28323D', roughness: 0.07, metalness: 0.14, transparent: true, opacity: 0.76 },
  TRANS_CLEAR:       { id: '40',  name: 'Trans-Clear',       zh: '透明晶白',   hex: '#E6F4FA', roughness: 0.05, metalness: 0.05, transparent: true, opacity: 0.52 }
};

export const PARTS = {
  // Plates
  plate_16x16:   { partId: '91405', name: 'Plate 16 x 16',          zh: '16×16 基礎薄板',     w: 16, d: 16, h: 1, shape: 'plate', studs: true },
  plate_8x16:    { partId: '92438', name: 'Plate 8 x 16',           zh: '8×16 基礎薄板',      w: 8,  d: 16, h: 1, shape: 'plate', studs: true },
  plate_2x16:    { partId: '4282',  name: 'Plate 2 x 16',           zh: '2×16 長薄板',        w: 2,  d: 16, h: 1, shape: 'plate', studs: true },
  plate_2x12:    { partId: '2445',  name: 'Plate 2 x 12',           zh: '2×12 長薄板',        w: 2,  d: 12, h: 1, shape: 'plate', studs: true },
  plate_2x10:    { partId: '3832',  name: 'Plate 2 x 10',           zh: '2×10 長薄板',        w: 2,  d: 10, h: 1, shape: 'plate', studs: true },
  plate_6x12:    { partId: '3028',  name: 'Plate 6 x 12',           zh: '6×12 基礎薄板',      w: 6,  d: 12, h: 1, shape: 'plate', studs: true },
  plate_6x8:     { partId: '3036',  name: 'Plate 6 x 8',            zh: '6×8 薄板',           w: 6,  d: 8,  h: 1, shape: 'plate', studs: true },
  plate_4x8:     { partId: '3035',  name: 'Plate 4 x 8',            zh: '4×8 薄板',           w: 4,  d: 8,  h: 1, shape: 'plate', studs: true },
  plate_4x6:     { partId: '3032',  name: 'Plate 4 x 6',            zh: '4×6 薄板',           w: 4,  d: 6,  h: 1, shape: 'plate', studs: true },
  plate_4x4:     { partId: '3031',  name: 'Plate 4 x 4',            zh: '4×4 薄板',           w: 4,  d: 4,  h: 1, shape: 'plate', studs: true },
  plate_2x8:     { partId: '3034',  name: 'Plate 2 x 8',            zh: '2×8 長薄板',         w: 2,  d: 8,  h: 1, shape: 'plate', studs: true },
  plate_2x6:     { partId: '3795',  name: 'Plate 2 x 6',            zh: '2×6 薄板',           w: 2,  d: 6,  h: 1, shape: 'plate', studs: true },
  plate_2x4:     { partId: '3020',  name: 'Plate 2 x 4',            zh: '2×4 薄板',           w: 2,  d: 4,  h: 1, shape: 'plate', studs: true },
  plate_2x3:     { partId: '3021',  name: 'Plate 2 x 3',            zh: '2×3 薄板',           w: 2,  d: 3,  h: 1, shape: 'plate', studs: true },
  plate_2x2:     { partId: '3022',  name: 'Plate 2 x 2',            zh: '2×2 薄板',           w: 2,  d: 2,  h: 1, shape: 'plate', studs: true },
  plate_1x8:     { partId: '3460',  name: 'Plate 1 x 8',            zh: '1×8 細長薄板',       w: 1,  d: 8,  h: 1, shape: 'plate', studs: true },
  plate_1x6:     { partId: '3666',  name: 'Plate 1 x 6',            zh: '1×6 細長薄板',       w: 1,  d: 6,  h: 1, shape: 'plate', studs: true },
  plate_1x4:     { partId: '3710',  name: 'Plate 1 x 4',            zh: '1×4 薄板',           w: 1,  d: 4,  h: 1, shape: 'plate', studs: true },
  plate_1x3:     { partId: '3623',  name: 'Plate 1 x 3',            zh: '1×3 薄板',           w: 1,  d: 3,  h: 1, shape: 'plate', studs: true },
  plate_1x2:     { partId: '3023',  name: 'Plate 1 x 2',            zh: '1×2 薄板',           w: 1,  d: 2,  h: 1, shape: 'plate', studs: true },
  plate_1x1:     { partId: '3024',  name: 'Plate 1 x 1',            zh: '1×1 單點薄板',       w: 1,  d: 1,  h: 1, shape: 'plate', studs: true },

  // Tiles (smooth top)
  tile_2x4:      { partId: '87079', name: 'Tile 2 x 4',             zh: '2×4 平面光磚',       w: 2,  d: 4,  h: 1, shape: 'tile', studs: false },
  tile_2x3:      { partId: '26603', name: 'Tile 2 x 3',             zh: '2×3 平面光磚',       w: 2,  d: 3,  h: 1, shape: 'tile', studs: false },
  tile_2x2:      { partId: '3068b', name: 'Tile 2 x 2',             zh: '2×2 平面光磚',       w: 2,  d: 2,  h: 1, shape: 'tile', studs: false },
  tile_1x8:      { partId: '4162',  name: 'Tile 1 x 8',             zh: '1×8 長條光磚',       w: 1,  d: 8,  h: 1, shape: 'tile', studs: false },
  tile_1x6:      { partId: '6636',  name: 'Tile 1 x 6',             zh: '1×6 長條光磚',       w: 1,  d: 6,  h: 1, shape: 'tile', studs: false },
  tile_1x4:      { partId: '2431',  name: 'Tile 1 x 4',             zh: '1×4 光磚',           w: 1,  d: 4,  h: 1, shape: 'tile', studs: false },
  tile_1x3:      { partId: '63864', name: 'Tile 1 x 3',             zh: '1×3 光磚',           w: 1,  d: 3,  h: 1, shape: 'tile', studs: false },
  tile_1x2:      { partId: '3069b', name: 'Tile 1 x 2',             zh: '1×2 光磚',           w: 1,  d: 2,  h: 1, shape: 'tile', studs: false },
  tile_1x1:      { partId: '3070b', name: 'Tile 1 x 1',             zh: '1×1 單格光磚',       w: 1,  d: 1,  h: 1, shape: 'tile', studs: false },
  tile_grille:   { partId: '2412b', name: 'Tile, Modified 1 x 2 Grille', zh: '1×2 散熱格柵光磚', w: 1, d: 2, h: 1, shape: 'grille', studs: false },

  // Standard & Architectural Bricks
  brick_2x6:     { partId: '2456',  name: 'Brick 2 x 6',            zh: '2×6 標準磚',         w: 2,  d: 6,  h: 3, shape: 'brick', studs: true },
  brick_2x4:     { partId: '3001',  name: 'Brick 2 x 4',            zh: '2×4 標準磚',         w: 2,  d: 4,  h: 3, shape: 'brick', studs: true },
  brick_2x3:     { partId: '3002',  name: 'Brick 2 x 3',            zh: '2×3 標準磚',         w: 2,  d: 3,  h: 3, shape: 'brick', studs: true },
  brick_2x2:     { partId: '3003',  name: 'Brick 2 x 2',            zh: '2×2 方磚',           w: 2,  d: 2,  h: 3, shape: 'brick', studs: true },
  brick_1x6:     { partId: '3009',  name: 'Brick 1 x 6',            zh: '1×6 長牆磚',         w: 1,  d: 6,  h: 3, shape: 'brick', studs: true },
  brick_1x4:     { partId: '3010',  name: 'Brick 1 x 4',            zh: '1×4 牆磚',           w: 1,  d: 4,  h: 3, shape: 'brick', studs: true },
  brick_1x3:     { partId: '3622',  name: 'Brick 1 x 3',            zh: '1×3 牆磚',           w: 1,  d: 3,  h: 3, shape: 'brick', studs: true },
  brick_1x2:     { partId: '3004',  name: 'Brick 1 x 2',            zh: '1×2 標準磚',         w: 1,  d: 2,  h: 3, shape: 'brick', studs: true },
  brick_1x1:     { partId: '3005',  name: 'Brick 1 x 1',            zh: '1×1 柱磚',           w: 1,  d: 1,  h: 3, shape: 'brick', studs: true },
  brick_1x2x2:   { partId: '3245c', name: 'Brick 1 x 2 x 2',        zh: '1×2×2 高牆柱磚',     w: 1,  d: 2,  h: 6, shape: 'brick', studs: true },
  brick_1x1x2:   { partId: '2454',  name: 'Brick 1 x 1 x 2',        zh: '1×1×2 高柱磚',       w: 1,  d: 1,  h: 6, shape: 'brick', studs: true },
  vent_brick_1x2:{ partId: '2877',  name: 'Brick, Modified 1 x 2 Grille', zh: '1×2 百葉紋建築磚', w: 1, d: 2, h: 3, shape: 'vent_brick', studs: true },
  fluted_brick_1x1: { partId: '2412b', name: 'Tile 1 x 2 Grille (Vertical Core SNOT)', zh: '垂直格柵核心筒組件 (2412b)', w: 1, d: 1, h: 3, shape: 'fluted_pillar', studs: true },
  fluted_plate_1x1: { partId: '2412bp', name: 'Tile 1 x 2 Grille (Vertical Core Trim)', zh: '垂直格柵核心筒收邊件', w: 1, d: 1, h: 1, shape: 'fluted_pillar', studs: true },
  v_pillar_1x2:  { partId: '3004v', name: 'Support V-Pillar 1 x 2', zh: '1×2 V型斜撐柱',      w: 1,  d: 2,  h: 3, shape: 'v_pillar', studs: false },

  // Round / Cylindrical / Piping / Cooling Fans
  round_brick_1x1: { partId: '3062b', name: 'Brick, Round 1 x 1',   zh: '1×1 圓柱磚',         w: 1,  d: 1,  h: 3, shape: 'round', studs: true },
  round_brick_2x2: { partId: '3941',  name: 'Brick, Round 2 x 2',   zh: '2×2 圓塔磚',         w: 2,  d: 2,  h: 3, shape: 'round', studs: true },
  round_plate_1x1: { partId: '4073',  name: 'Plate, Round 1 x 1',   zh: '1×1 圓薄片',         w: 1,  d: 1,  h: 1, shape: 'round_plate', studs: true },
  pin_tile_1x1:    { partId: '20482', name: 'Tile, Round 1 x 1 with Bar and Pin Holder', zh: '1×1 圓形插銷轉座 (20482)', w: 1, d: 1, h: 1, shape: 'round_plate', studs: true },
  round_plate_2x2: { partId: '4032',  name: 'Plate, Round 2 x 2',   zh: '2×2 圓薄板',         w: 2,  d: 2,  h: 1, shape: 'round_plate', studs: true },
  round_plate_4x4: { partId: '60474', name: 'Plate, Round 4 x 4',   zh: '4×4 大圓盤',         w: 4,  d: 4,  h: 1, shape: 'round_plate', studs: true },
  round_tile_2x2:  { partId: '14769', name: 'Tile, Round 2 x 2',    zh: '2×2 圓形光磚',       w: 2,  d: 2,  h: 1, shape: 'round_tile', studs: false },
  round_tile_1x1:  { partId: '98138', name: 'Tile, Round 1 x 1',    zh: '1×1 圓形小光磚',     w: 1,  d: 1,  h: 1, shape: 'round_tile', studs: false },
  cooling_fan_1x1: { partId: '98138f',name: 'Tile, Round 1 x 1 Cooling Fan', zh: '1×1 冷卻風扇圓磚', w: 1, d: 1, h: 1, shape: 'cooling_fan', studs: false },
  dish_4x4:        { partId: '3960',  name: 'Dish 4 x 4 Inverted',  zh: '4×4 圓弧穹頂蓋',     w: 4,  d: 4,  h: 2, shape: 'dish', studs: false },
  cone_1x1:        { partId: '4589b', name: 'Cone 1 x 1',           zh: '1×1 錐形排氣管',     w: 1,  d: 1,  h: 3, shape: 'cone', studs: true },
  bar_1x3:         { partId: '87994', name: 'Bar 3L (Crane Boom)',  zh: '3L 塔頂吊臂圓桿',    w: 1,  d: 3,  h: 1, shape: 'bar', studs: false },
  bar_1x4:         { partId: '30374', name: 'Bar 4L (MEP Pipe)',    zh: '4L 管線圓桿',        w: 1,  d: 4,  h: 1, shape: 'bar', studs: false },

  // Slopes & Curved Architectural Bricks
  slope_1x2:       { partId: '85984', name: 'Slope 30° 1 x 2 x 2/3', zh: '1×2 斜面修飾磚',    w: 1,  d: 2,  h: 2, shape: 'slope', studs: false },
  slope_2x2:       { partId: '3039',  name: 'Slope 45° 2 x 2',       zh: '2×2 斜面銘牌磚',    w: 2,  d: 2,  h: 3, shape: 'slope', studs: false },
  curved_slope_1x2:{ partId: '11477', name: 'Slope, Curved 2 x 1',   zh: '1×2 弧形立面磚',    w: 1,  d: 2,  h: 2, shape: 'curved_slope', studs: false },
  curved_slope_2x2:{ partId: '15068', name: 'Slope, Curved 2 x 2',   zh: '2×2 圓弧屋頂磚',    w: 2,  d: 2,  h: 2, shape: 'curved_slope', studs: false },

  // Landscaping
  plant_stem:      { partId: '3741',  name: 'Plant Flower Stem',     zh: '園藝植栽樹苗',      w: 1,  d: 1,  h: 3, shape: 'plant', studs: false },
  flower_1x1:      { partId: '24866', name: 'Plate, Round 1 x 1 Flower', zh: '1×1 樹冠花葉片', w: 1, d: 1, h: 1, shape: 'flower', studs: true },

  // Custom Printed TSMC Commemorative Tiles (Flat & Vertical SNOT Wall-Mounted!)
  tile_tsmc_1x2:       { partId: '3069bpr01', name: 'Tile 1 x 2 (Printed TSMC)',             zh: '1×2 印刷磚 (tsmc 紅標)',       w: 1, d: 2, h: 1, shape: 'tile', studs: false, print: 'TSMC_RED' },
  wall_tsmc_1x2:       { partId: '3069bpr01', name: 'Tile 1 x 2 SNOT (Printed TSMC)',        zh: '1×2 立面印刷磚 (tsmc 紅標)',   w: 2, d: 1, h: 3, shape: 'wall_tile', studs: false, print: 'TSMC_RED' },
  wall_tsmc_2x2:       { partId: '3068bpr01', name: 'Tile 2 x 2 SNOT (TSMC Wafer Logo)',     zh: '2×2 立面印刷磚 (TSMC 晶圓標)', w: 2, d: 1, h: 5, shape: 'wall_tile', studs: false, print: 'TSMC_WAFER' },
  wall_tsmc_round_2x2: { partId: '14769pr01', name: 'Tile Round 2 x 2 SNOT (TSMC Emblem)',   zh: '2×2 圓形立面印刷磚 (TSMC 徽)', w: 2, d: 1, h: 5, shape: 'wall_round_tile', studs: false, print: 'TSMC_WAFER' },
  wall_jasm_1x2:       { partId: '3069bpr02', name: 'Tile 1 x 2 SNOT (Printed JASM)',        zh: '1×2 立面印刷磚 (Jasm 標誌)',   w: 2, d: 1, h: 3, shape: 'wall_tile', studs: false, print: 'JASM' },
  wall_morris_1x4:     { partId: '2431pr01',  name: 'Tile 1 x 4 SNOT (張忠謀大樓)',           zh: '1×4 立面印刷磚 (張忠謀大樓)',  w: 4, d: 1, h: 4, shape: 'wall_tile', studs: false, print: 'MORRIS_WALL' },
  slope_morris_2x2:    { partId: '3039pr01',  name: 'Slope 2 x 2 (張忠謀大樓 銘牌)',          zh: '2×2 斜面印刷磚 (張忠謀大樓)',  w: 2, d: 2, h: 3, shape: 'slope', studs: false, print: 'MORRIS_PLAQUE' },
  slope_ntt_2x2:       { partId: '3039pr02',  name: 'Slope 2 x 2 (臺中國家歌劇院 銘牌)',      zh: '2×2 斜面印刷磚 (臺中國家歌劇院)', w: 2, d: 2, h: 3, shape: 'slope', studs: false, print: 'NTT_PLAQUE' },
  slope_ticec_2x2:     { partId: '3039pr03',  name: 'Slope 2 x 2 (臺中國際會展中心 銘牌)',    zh: '2×2 斜面印刷磚 (臺中國際會展中心)', w: 2, d: 2, h: 3, shape: 'slope', studs: false, print: 'TICEC_PLAQUE' },
  slope_tgm_2x2:       { partId: '3039pr04',  name: 'Slope 2 x 2 (臺中綠美圖 銘牌)',          zh: '2×2 斜面印刷磚 (臺中綠美圖)',      w: 2, d: 2, h: 3, shape: 'slope', studs: false, print: 'TGM_PLAQUE' },
  slope_tch_2x2:       { partId: '3039pr05',  name: 'Slope 2 x 2 (臺中市政府 銘牌)',          zh: '2×2 斜面印刷磚 (臺中市政府)',      w: 2, d: 2, h: 3, shape: 'slope', studs: false, print: 'TCH_PLAQUE' },
  slope_dji_2x2:       { partId: '3039pr06',  name: 'Slope 2 x 2 (大疆天空之城 銘牌)',        zh: '2×2 斜面印刷磚 (大疆天空之城)',    w: 2, d: 2, h: 3, shape: 'slope', studs: false, print: 'DJI_PLAQUE' },

  // LEGO Icons #11380 Road Bike Dedicated Elements (Verified from Official Manual 6650287.pdf)
  bike_tyre_241:       { partId: '7970',    name: 'Tyre 241 x 12 Road Bike',                  zh: '241×12 公路車巨型橡膠外胎 (7970)', w: 30, d: 2,  h: 75, shape: 'bike_tyre',    studs: false, centerOrigin: true },
  bike_rim_seg:        { partId: '7978',    name: 'Wheel 224 x 12 Aero Rim Segment',          zh: '224×12 破風輪圈弧段 (7978)',       w: 7,  d: 2,  h: 7,  shape: 'bike_rim_seg', studs: false, centerOrigin: true },
  bike_spoke_11:       { partId: '7967',    name: 'Technic Link 1 x 11 x 2 Angled Spoke',     zh: '1×11×2 雙彎張力輪輻連桿 (7967)',   w: 10, d: 1,  h: 1,  shape: 'bike_spoke',   studs: false, centerOrigin: true },
  disc_rotor_6x6:      { partId: '6285654', name: 'Technic Disc Brake Rotor',                 zh: '公路車通風碟煞盤',                 w: 5,  d: 1,  h: 13, shape: 'disc_rotor',   studs: false, centerOrigin: true },
  gear_64t:            { partId: '7861',    name: 'Technic Gear 64 Tooth Spur Chainring',     zh: '64齒大型大盤齒輪 (7861)',          w: 8,  d: 1,  h: 20, shape: 'gear_64t',     studs: false, centerOrigin: true },
  gear_20t_ratchet:    { partId: '7161',    name: 'Technic Gear 20 Tooth Freewheel Ratchet',  zh: '20齒單向棘輪飛輪 (7161)',          w: 3,  d: 1,  h: 7,  shape: 'gear_20t',     studs: false, centerOrigin: true },
  chain_link_1x1:      { partId: '14696',   name: 'Technic Link Reinforced Beveled (Chain)',  zh: '金屬銀強化傳動鏈條目 (14696)',     w: 1,  d: 1,  h: 1,  shape: 'chain_link',   studs: false, centerOrigin: true },
  technic_beam_15:     { partId: '32278',   name: 'Technic Liftarm Thick 1 x 15',             zh: '1×15 科技厚連桿',                  w: 15, d: 1,  h: 2,  shape: 'aero_beam',    studs: false, centerOrigin: true },
  technic_beam_11:     { partId: '32525',   name: 'Technic Liftarm Thick 1 x 11',             zh: '1×11 科技厚連桿',                  w: 11, d: 1,  h: 2,  shape: 'aero_beam',    studs: false, centerOrigin: true },
  technic_beam_7:      { partId: '32524',   name: 'Technic Liftarm Thick 1 x 7',              zh: '1×7 科技厚連桿',                   w: 7,  d: 1,  h: 2,  shape: 'aero_beam',    studs: false, centerOrigin: true },
  technic_beam_5:      { partId: '32316',   name: 'Technic Liftarm Thick 1 x 5',              zh: '1×5 科技厚連桿',                   w: 5,  d: 1,  h: 2,  shape: 'aero_beam',    studs: false, centerOrigin: true },
  technic_beam_3:      { partId: '32523',   name: 'Technic Liftarm Thick 1 x 3',              zh: '1×3 科技厚連桿',                   w: 3,  d: 1,  h: 2,  shape: 'aero_beam',    studs: false, centerOrigin: true },
  aero_tube_4:         { partId: '79756',   name: 'Brick Curved 1 x 4 x 2/3 Double No Studs', zh: '1×4 雙側流線破風車架磚 (79756)',   w: 4,  d: 2,  h: 3,  shape: 'aero_beam',    studs: false, centerOrigin: true },
  aero_plate_1x3:      { partId: '77850',   name: 'Plate Special 1 x 3 Rounded Open Studs',   zh: '1×3 圓端流線連接板 (77850)',       w: 3,  d: 1,  h: 1,  shape: 'aero_beam',    studs: false, centerOrigin: true },
  aero_tile_1x4:       { partId: '2431a',   name: 'Tile 1 x 4 Smooth Frame Cladding',         zh: '1×4 車架平滑飾板 (2431)',          w: 4,  d: 1,  h: 1,  shape: 'aero_beam',    studs: false, centerOrigin: true },
  aero_tile_1x2:       { partId: '3069ba',  name: 'Tile 1 x 2 Smooth Frame Cladding',         zh: '1×2 車架平滑飾板 (3069b)',         w: 2,  d: 1,  h: 1,  shape: 'aero_beam',    studs: false, centerOrigin: true },
  technic_pin:         { partId: '2780',    name: 'Technic Pin with Friction Ridges',         zh: '科技摩擦插銷 (2780)',              w: 2,  d: 1,  h: 2, shape: 'technic_pin',  studs: false, centerOrigin: true },
  technic_axle_4:      { partId: '3705',    name: 'Technic Axle 4L',                          zh: '4L 科技十字軸 (3705)',             w: 4,  d: 1,  h: 1, shape: 'technic_pin',  studs: false, centerOrigin: true },
  macaroni_3x3:        { partId: '79393',   name: 'Tile 3 x 3 Curved Macaroni (Derailleur)',  zh: '3×3 彎月弧形前變速導板 (79393)',   w: 3,  d: 3,  h: 1, shape: 'macaroni_arc', studs: false, centerOrigin: true },
  drop_bar_hook:       { partId: '6535446', name: 'Bar Curved Drop Handlebar Bend',           zh: '公路車彎把下把位彎管',             w: 5,  d: 1,  h: 12, shape: 'drop_hook',    studs: false, centerOrigin: true },
  water_bottle_body:   { partId: '6473422', name: 'Cylinder 3 x 3 Cycling Water Bottle',      zh: '可拆卸運動水壺瓶身 (6473422)',     w: 4,  d: 3,  h: 7,  shape: 'water_bottle',  studs: false, centerOrigin: true },
  bottle_cap_shifter:  { partId: '3584',    name: 'Gear Shifter Dome (Bottle Cap)',           zh: '運動水壺吸嘴蓋 (3584)',            w: 2,  d: 2,  h: 5,  shape: 'bottle_cap',    studs: false, centerOrigin: true },
  stand_roller_wheel:  { partId: '4617848', name: 'Wheel & Rubber Roller (Display Stand)',    zh: '訓練展示架防滑滾輪 (92409)',       w: 2,  d: 1,  h: 5,  shape: 'stand_roller',  studs: false, centerOrigin: true },
  stand_leg_clad:      { partId: '6636d',   name: 'Tile-Clad Aero Stand Beam 1 x 6',          zh: '1×6 光磚包覆展示架斜桿',           w: 6,  d: 1,  h: 2,  shape: 'stand_leg_clad', studs: false, centerOrigin: true },
  aero_lug_3stud:      { partId: '77850r',  name: 'Plate Special 1 x 3 Rounded (3 Open Studs)', zh: '1×3 圓端三孔強化耳片 (77850)',   w: 3,  d: 1,  h: 1,  shape: 'aero_lug_3stud', studs: false, centerOrigin: true },
  sti_brake_lever:     { partId: '6535447', name: 'Slope Wedge Dual-Control Brake/Shift Blade', zh: '公路車雙控變速煞車撥片',         w: 2,  d: 1,  h: 10, shape: 'sti_lever',     studs: false, centerOrigin: true },
  saddle_shell:        { partId: '79756s',  name: 'Sculpted Racing Saddle Top Shell',         zh: '流線競速公路車坐墊殼體',           w: 11, d: 4,  h: 2,  shape: 'saddle_shell',  studs: false, centerOrigin: true },
  jockey_pulley:       { partId: '3647',    name: 'Technic Gear 8T Rear Derailleur Pulley',   zh: '後變速器張力導輪齒輪 (3647)',      w: 2,  d: 1,  h: 4,  shape: 'jockey_pulley', studs: false, centerOrigin: true },
  spd_pedal:           { partId: '6535449', name: 'Clipless SPD-SL Aero Road Pedal',          zh: '公路車低風阻 SPD-SL 競速卡踏',     w: 3,  d: 2,  h: 1,  shape: 'spd_pedal',     studs: false, centerOrigin: true },
  brake_cable:         { partId: '75c12',   name: 'Hose Rigid 3mm Hydraulic Brake Line',      zh: '油壓碟煞與變速內走線導管',         w: 5,  d: 4,  h: 4,  shape: 'brake_cable',   studs: false, centerOrigin: true },

  // LEGO Technic #42238 Ducati Desmo450 MX Factory Motorcycle Elements (Verified from Manual 6661837.pdf & Studio 2.0 CAD)
  mx_tyre_knobby:      { partId: '6584943', name: 'Tyre 107 x 18 Off-Road Knobby MX',         zh: '越野巧克力塊狀重機外胎 (6584943)', w: 14, d: 2,  h: 34, shape: 'mx_tyre',       studs: false, centerOrigin: true },
  mx_wheel_rim:        { partId: '6314354', name: 'Wheel 75.2 x 17 Motorcycle 10-Spoke Rim',  zh: '10輻越野重機鍛造輪框 (88517)',     w: 9,  d: 2,  h: 24, shape: 'mx_rim',        studs: false, centerOrigin: true },
  mx_fork_tube:        { partId: '6608410', name: 'Technic Shock Absorber Inverted Fork 14L', zh: '珍珠金倒立式前叉避震管 (6608410)', w: 14, d: 1,  h: 3,  shape: 'mx_fork',       studs: false, centerOrigin: true },
  mx_monoshock:        { partId: '6624701', name: 'Technic Shock Absorber 6.5L Hard Spring',  zh: '6.5L 亮黃彈簧中置後避震 (6624701)', w: 7,  d: 2,  h: 5,  shape: 'mx_shock',      studs: false, centerOrigin: true },
  mx_engine_cyl:       { partId: '6285243', name: 'Technic Engine Cylinder Block Ribbed',     zh: '單缸散熱鰭片引擎氣缸 (4175)',      w: 3,  d: 2,  h: 4,  shape: 'mx_engine',     studs: false, centerOrigin: true },
  mx_exhaust_ring:     { partId: '6600684', name: 'Technic Ribbed Hose 7mm Exhaust Header',   zh: '金屬波紋排氣前段彎管節 (6600684)', w: 1,  d: 1,  h: 2,  shape: 'mx_exhaust_seg', studs: false, centerOrigin: true },
  mx_muffler:          { partId: '6524692', name: 'Technic Panel Fairing High-Mount Muffler', zh: '上繞式排氣尾段消音筒 (6524692)',   w: 7,  d: 2,  h: 5,  shape: 'mx_muffler',    studs: false, centerOrigin: true },
  mx_fender_blade:     { partId: '6549413', name: 'Technic Curved Tapered MX Fender Blade',   zh: '高位越野流線土除護板 (6549413)',   w: 9,  d: 2,  h: 3,  shape: 'mx_fender',     studs: false, centerOrigin: true },
  mx_fairing_panel:    { partId: '2395',    name: 'Technic Panel Curved #9 3 x 3 Tapered',    zh: '3×3 流線車殼側護板 (2395)',        w: 6,  d: 1,  h: 5,  shape: 'mx_panel',      studs: false, centerOrigin: true },
  mx_plaque_222:       { partId: '87079pr01', name: 'Tile 2 x 4 SNOT (222 DUCATI Racing Plate)', zh: '222 DUCATI 廠隊展示架銘牌 (87079)', w: 4, d: 1, h: 5, shape: 'wall_tile',     studs: false, print: 'DUCATI_222', centerOrigin: true },
  mx_front_plate:      { partId: '6318582', name: 'Tile 2 x 6 Front Racing Number Plate #222', zh: '222 DUCATI 車頭直式號碼牌 (69729)', w: 3, d: 1, h: 10, shape: 'mx_front_plate', studs: false, print: 'DUCATI_FRONT_222', centerOrigin: true },
  mx_shroud:           { partId: '6400129', name: 'Technic Panel Curved Radiator Shroud 450',  zh: '450 DESMO MX 雙色水箱擾流板 (80274)', w: 6, d: 1, h: 12, shape: 'mx_shroud',     studs: false, print: 'DUCATI_450_SHROUD', centerOrigin: true },
  mx_seat:             { partId: '6319983', name: 'Technic Panel Curved #21/#22 MX Seat 5L',   zh: '5L 流線越野座墊曲面板 (11947)',    w: 5,  d: 2,  h: 2,  shape: 'mx_seat',       studs: false, centerOrigin: true },
  mx_gear_16t:         { partId: '4640536', name: 'Technic Gear 16 Tooth Timing Sprocket',     zh: '16齒曲軸正時傳動齒輪 (94925)',     w: 2,  d: 1,  h: 5,  shape: 'mx_gear_16t',   studs: false, centerOrigin: true },
  mx_side_222:         { partId: '6115313', name: 'Technic Panel #5/#6 11L (222 DUCATI CORSE)', zh: '11L 222 DUCATI CORSE 側號碼板 (64393)', w: 11, d: 2, h: 7, shape: 'mx_side_plate', studs: false, print: 'DUCATI_CORSE_222', centerOrigin: true },

  // LEGO Minecraft #21592-1 Chicken Jockey Desert Attack Real Parts Pool (Verified vs BrickLink / Brick Owl 428-pc Inventory)
  plate_3x3:           { partId: '11212',   name: 'Plate 3 x 3',                              zh: '3×3 方型薄板 (11212)',             w: 3,  d: 3,  h: 1, shape: 'plate',           studs: true },
  jumper_1x2:          { partId: '15573',   name: 'Plate Special 1 x 2 with 1 Stud',          zh: '1×2 單點置中跳板 (15573)',         w: 1,  d: 2,  h: 1, shape: 'jumper_1x2',      studs: false },
  axle_8l:             { partId: '3707',    name: 'Technic Axle 8L',                          zh: '8L 科技長十字軸 (3707)',           w: 8,  d: 1,  h: 1, shape: 'technic_pin',     studs: false, centerOrigin: true },
  axle_3l:             { partId: '4519',    name: 'Technic Axle 3L',                          zh: '3L 科技十字軸 (4519)',             w: 3,  d: 1,  h: 1, shape: 'technic_pin',     studs: false, centerOrigin: true },
  half_bushing:        { partId: '32123',   name: 'Technic Bush 1/2 Smooth',                  zh: '1/2 科技半軸套 (32123)',           w: 1,  d: 1,  h: 1, shape: 'half_bushing',    studs: false, centerOrigin: true },
  brick_1x1_axle:      { partId: '73230',   name: 'Brick Special 1 x 1 with Axle Hole',       zh: '1×1 十字軸孔方磚 (73230)',         w: 1,  d: 1,  h: 3, shape: 'brick_axle_hole', studs: true },
  ball_joint_socket:   { partId: '14418',   name: 'Plate Special 1 x 2 with Towball Socket',  zh: '1×2 球形關節母座 (14418)',         w: 1,  d: 2,  h: 1, shape: 'ball_socket',     studs: true },
  ball_joint_pin:      { partId: '14417',   name: 'Plate Special 1 x 2 with Middle Towball',  zh: '1×2 球形關節公球 (14417)',         w: 1,  d: 2,  h: 1, shape: 'ball_pin',        studs: true },
  plate_1x2_clip:      { partId: '63868',   name: 'Plate Special 1 x 2 with Horizontal Clip', zh: '1×2 端面水平C型夾板 (63868)',      w: 1,  d: 2,  h: 1, shape: 'plate_clip',      studs: true },
  plate_1x2_handle:    { partId: '48336',   name: 'Plate Special 1 x 2 with Side Bar Handle', zh: '1×2 側邊握把轉軸板 (48336)',       w: 1,  d: 2,  h: 1, shape: 'plate_handle',    studs: true },
  plate_1x2_endbar:    { partId: '60478',   name: 'Plate Special 1 x 2 with End Bar Handle',  zh: '1×2 端面握把轉軸板 (60478)',       w: 1,  d: 2,  h: 1, shape: 'plate_endbar',    studs: true },
  plate_2x2_bar:       { partId: '5066',    name: 'Plate Special 2 x 2 with Bottom Bar',      zh: '2×2 底部握把轉軸板 (5066)',        w: 2,  d: 2,  h: 1, shape: 'plate_handle',    studs: true },
  plate_1x1_handle:    { partId: '26047',   name: 'Plate Round 1 x 1 with Bar Handle',        zh: '1×1 圓點握把關節板 (26047)',       w: 1,  d: 1,  h: 1, shape: 'round_handle',    studs: true },
  bracket_1x2_2x2:     { partId: '44728',   name: 'Bracket 1 x 2 - 2 x 2',                    zh: '1×2 轉 2×2 側向支架 (44728)',      w: 2,  d: 2,  h: 3, shape: 'snot_bracket',    studs: true },
  bracket_1x1_down:    { partId: '36841',   name: 'Bracket 1 x 1 - 1 x 1 Down',               zh: '1×1 下折側向支架 (36841)',         w: 1,  d: 1,  h: 2, shape: 'snot_bracket_1x1', studs: true },
  bracket_1x1_up:      { partId: '73825',   name: 'Bracket 1 x 1 - 1 x 2 Up',                 zh: '1×1 轉 1×2 上折支架 (73825)',      w: 1,  d: 1,  h: 2, shape: 'snot_bracket_1x1', studs: true },
  bracket_1x3_step:    { partId: '7891',    name: 'Bracket 1 x 3 with Plate and Step',        zh: '1×3 階梯側向支架磚 (7891)',        w: 1,  d: 3,  h: 4, shape: 'brick',           studs: true },
  tile_2x3_clips:      { partId: '30350',   name: 'Tile Special 2 x 3 with Horizontal Clips', zh: '2×3 雙水平C型夾光磚 (30350)',      w: 2,  d: 3,  h: 1, shape: 'tile_clips',      studs: false },
  slope_45_1x2:        { partId: '3040',    name: 'Slope 45° 2 x 1',                          zh: '1×2 45° 屋頂斜面磚 (3040)',        w: 1,  d: 2,  h: 3, shape: 'slope',           studs: false },

  // LEGO City #60512 Mountain Bike Adventure Van Dedicated Elements (Verified from Official Manual 6650705.pdf)
  plate_6x10:          { partId: '3033',    name: 'Plate 6 x 10',                             zh: '6×10 車頂大薄板 (3033)',           w: 6,  d: 10, h: 1, shape: 'plate',           studs: true },
  van_tyre_30:         { partId: '58090',   name: 'Tyre 30.4 x 14 VR Off-Road Knobby',        zh: '30.4×14 越野塊狀粗輪胎 (4619323)', w: 4,  d: 2,  h: 10, shape: 'van_tyre',       studs: false, centerOrigin: true },
  van_rim_18:          { partId: '55981',   name: 'Wheel 18 x 14 Off-Road 6-Spoke Rim',       zh: '18×14 六輻越野輪圈 (6109684)',     w: 3,  d: 2,  h: 6,  shape: 'van_rim',        studs: false, centerOrigin: true },
  axle_plate_2x4:      { partId: '4600',    name: 'Plate Special 2 x 4 with Wheel Holders',   zh: '2×4 車軸輪轂座板 (4211395)',       w: 2,  d: 4,  h: 2,  shape: 'axle_plate',     studs: true },
  mudguard_2x4:        { partId: '50745',   name: 'Vehicle Mudguard 4 x 2.5 with Arch',       zh: '4×1 圓弧輪拱土除 (6170505)',       w: 4,  d: 1,  h: 5,  shape: 'van_mudguard',   studs: true },
  van_windshield_6x3:  { partId: '65633',   name: 'Windscreen 3 x 6 x 2 Curved',              zh: '3×6×2 曲面透明前擋風玻璃 (6510175)', w: 3, d: 6, h: 6,  shape: 'van_windshield', studs: true },
  van_cab_roof:        { partId: '6608950', name: 'Wedge Curved 4 x 6 x 2 Cab Roof (Compass)', zh: '4×6 弧面駕駛艙車頂蓋・指南針塗裝 (6608950)', w: 4, d: 6, h: 3, shape: 'van_cab_roof', studs: false, print: 'VAN_ROOF_COMPASS' },
  van_bullbar:         { partId: '6608948', name: 'Vehicle Off-Road Front Bull Bar Bumper',   zh: '越野車頭防撞護桿 (6608948)',       w: 1,  d: 4,  h: 4,  shape: 'van_bullbar',    studs: false },
  van_panel_1x4x3:     { partId: '60581',   name: 'Panel 1 x 4 x 3 Side Supports',            zh: '1×4×3 車身側牆板 (6146877)',       w: 4,  d: 1,  h: 9,  shape: 'van_panel',      studs: true },
  van_panel_map:       { partId: '6146877p', name: 'Panel 1 x 4 x 3 (Trail Map Graphic)',     zh: '1×4×3 登山路線圖滑門側板 (6146877)', w: 4, d: 1,  h: 9,  shape: 'van_panel',      studs: true, print: 'VAN_MAP_TAN' },
  van_panel_compass:   { partId: '4558209p', name: 'Panel 1 x 4 x 3 (Compass Emblem Graphic)', zh: '1×4×3 探險指南針後側板 (4558209)', w: 4,  d: 1,  h: 9,  shape: 'van_panel',      studs: true, print: 'VAN_COMPASS_BLACK' },
  van_rear_door:       { partId: '6468536', name: 'Door 1 x 3 x 3 Van Rear Double Door',      zh: '1×3×3 對開式貨艙尾門 (6468536)',   w: 1,  d: 3,  h: 9,  shape: 'van_door',       studs: false },
  steering_wheel:      { partId: '3829c01', name: 'Vehicle Steering Stand 1 x 2 with Wheel',  zh: '1×2 駕駛座方向盤總成 (4226995)',   w: 1,  d: 2,  h: 3,  shape: 'steering_wheel', studs: false },
  mtb_bike_frame:      { partId: '6603898', name: 'Mountain Bike Frame with Fork & Handlebar', zh: '越野登山車車架組含前叉與車把 (6603898)', w: 5, d: 1, h: 6, shape: 'mtb_frame',     studs: false, centerOrigin: true },
  mtb_bike_wheel:      { partId: '6064174', name: 'Mountain Bike Knobby Tire & Spoke Wheel',  zh: '越野登山車粗紋車輪組 (6064174)',   w: 2,  d: 1,  h: 5,  shape: 'mtb_wheel',      studs: false, centerOrigin: true },
  tool_crate_3x4:      { partId: '30150',   name: 'Container Crate 3 x 4 x 1.67',             zh: '3×4 貨艙維修工具箱 (6108560)',     w: 3,  d: 4,  h: 5,  shape: 'tool_crate',     studs: true },
  minifig_legs:        { partId: '970c00',  name: 'Minifigure Hips and Legs',                 zh: '人偶下身與雙腿 (4586410)',         w: 1,  d: 2,  h: 5,  shape: 'minifig_legs',   studs: false },
  minifig_torso:       { partId: '6610089', name: 'Minifigure Torso MTB Rider Jacket',        zh: '車手藍綠越野上衣與雙臂 (6610089)', w: 1,  d: 2,  h: 4,  shape: 'minifig_torso',  studs: false, print: 'MINIFIG_TORSO_RIDER' },
  minifig_torso_mech:  { partId: '6310580', name: 'Minifigure Torso Mechanic Teal Jacket',    zh: '技師青綠紫條紋上衣與雙臂 (6310580)', w: 1, d: 2,  h: 4,  shape: 'minifig_torso',  studs: false, print: 'MINIFIG_TORSO_MECHANIC' },
  minifig_head:        { partId: '3626c',   name: 'Minifigure Head Smiling',                  zh: '人偶微笑黃色頭部 (6288000)',       w: 1,  d: 1,  h: 3,  shape: 'minifig_head',   studs: false, print: 'MINIFIG_FACE_SMILE' },
  minifig_helmet:      { partId: '6207255', name: 'Minifigure MTB Full-Face Helmet',          zh: '登山車全罩越野安全帽 (6207255)',   w: 1,  d: 1,  h: 3,  shape: 'minifig_helmet', studs: false },
  minifig_hair_bun:    { partId: '6491486', name: 'Minifigure Hair Swept with Top Bun',       zh: '技師棕色丸子頭造型髮件 (6491486)', w: 1,  d: 1,  h: 3,  shape: 'minifig_hair_bun', studs: false },
  wrench_tool:         { partId: '4006',    name: 'Minifigure Utensil Open-End Wrench',       zh: '單車維修開口板手 (400626)',        w: 1,  d: 2,  h: 1,  shape: 'bar',            studs: false },
  ...OFFICIAL_11380_PARTS
};

export function brick(part, color, x, y, z, rot = 0, bag = 1, step = 1) {
  return { part, color, x, y, z, rot, bag, step };
}

/**
 * Grid-exact placement helper using integer corner coordinates (xMin, y, zMin).
 */
export function place(part, color, xMin, y, zMin, rot = 0, bag = 1, step = 1) {
  const def = PARTS[part];
  if (!def) throw new Error(`Unknown part: ${part}`);
  const isRot = (rot % 2) === 1;
  const w = isRot ? def.d : def.w;
  const d = isRot ? def.w : def.d;
  return {
    part,
    color,
    x: xMin + w / 2,
    y,
    z: zMin + d / 2,
    rot,
    bag,
    step
  };
}

/**
 * Free-angle placement helper for 45° diagonal LEGO turntable/hinge sub-assemblies
 * and true circular segmented ring walls (e.g., TSMC Nanjing Fab 16).
 */
export function placeAngled(part, color, cx, y, cz, rotDeg = 0, bag = 1, step = 1) {
  const def = PARTS[part];
  if (!def) throw new Error(`Unknown part: ${part}`);
  return {
    part,
    color,
    x: cx,
    y,
    z: cz,
    rot: 0,
    rotDeg,
    bag,
    step
  };
}
