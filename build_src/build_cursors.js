'use strict';

const fs = require('fs');
const path = require('path');
const { readPng, writePng } = require('./lib/png');
const {
  createCanvas,
  setPx,
  fillRect,
  drawLine,
  fillPolygon,
  fillCircle,
  drawRing,
  blit,
  addOutline,
  cleanDragonSprite,
  scaleCrisp,
  warpDragonFrame,
} = require('./lib/draw');
const { encodeCurOrIco, encodeAni, encodeMultiIco } = require('./lib/cur_ani');

const RELEASE_ROOT = path.resolve(__dirname, '..');
const SOURCE_POSES_DIR = path.join(RELEASE_ROOT, 'assets', 'poses');
const BUILD_OUT = path.join(RELEASE_ROOT, 'build_src', 'out');

// White-Purple Crystal Dragon palette (crisp, high-contrast on light & dark desktops)
const PAL = {
  outline:       [36, 25, 68, 255],    // #241944 deep crystal obsidian-violet
  iconOutline:   [28, 19, 56, 255],    // #1c1338 extra-crisp icon border
  white:         [255, 253, 255, 255], // #fffdff crystal specular white
  ice:           [236, 244, 255, 255], // #ecf4ff ice crystal tint
  cyan:          [184, 232, 255, 255], // #b8e8ff diamond blue glint
  lavLight:      [226, 214, 255, 255], // #e2d6ff soft lavender
  lavMid:        [182, 152, 255, 255], // #b698ff amethyst crystal
  lavDeep:       [134, 96, 236, 255],  // #8660ec royal violet
  lavDark:       [96, 62, 194, 255],   // #603ec2 deep crystal facet
  orchid:        [244, 174, 255, 255], // #f4aeff crystal rose-orchid
  goldLight:     [255, 244, 178, 255], // #fff4b2 starlight gold
  goldMid:       [242, 194, 86, 255],  // #f2c256 warm gold
  crimsonLight:  [255, 128, 174, 255], // #ff80ae crystal rose-red
  crimsonDeep:   [214, 52, 114, 255],  // #d63472 vivid magenta-crimson
};

const CURSORS = [
  { num: '01', id: '01_normal',      cn: '常规选择',   en: 'Normal Select',         hotX: 2,  hotY: 3,  ms: 140, reg: 'Arrow' },
  { num: '02', id: '02_link',        cn: '链接选择',   en: 'Link Select',           hotX: 13, hotY: 16, ms: 140, reg: 'Hand' },
  { num: '03', id: '03_busy',        cn: '繁忙等待',   en: 'Busy',                  hotX: 32, hotY: 32, ms: 133, reg: 'Wait' },
  { num: '04', id: '04_working',     cn: '后台运行',   en: 'Working in Background', hotX: 2,  hotY: 3,  ms: 133, reg: 'AppStarting' },
  { num: '05', id: '05_help',        cn: '帮助选择',   en: 'Help Select',           hotX: 2,  hotY: 3,  ms: 145, reg: 'Help' },
  { num: '06', id: '06_unavailable', cn: '不可用',     en: 'Unavailable',           hotX: 32, hotY: 32, ms: 150, reg: 'No' },
  { num: '07', id: '07_text',        cn: '文本选择',   en: 'Text Select',           hotX: 15, hotY: 32, ms: 145, reg: 'IBeam' },
  { num: '08', id: '08_precision',   cn: '精确定位',   en: 'Precision Select',      hotX: 18, hotY: 18, ms: 140, reg: 'Crosshair' },
  { num: '09', id: '09_handwriting', cn: '手写笔',     en: 'Handwriting',           hotX: 8,  hotY: 54, ms: 140, reg: 'NWPen' },
  { num: '10', id: '10_move',        cn: '移动',       en: 'Move',                  hotX: 32, hotY: 32, ms: 140, reg: 'SizeAll' },
  { num: '11', id: '11_resize_v',    cn: '垂直调整',   en: 'Vertical Resize',       hotX: 15, hotY: 32, ms: 140, reg: 'SizeNS' },
  { num: '12', id: '12_resize_h',    cn: '水平调整',   en: 'Horizontal Resize',     hotX: 32, hotY: 35, ms: 140, reg: 'SizeWE' },
  { num: '13', id: '13_resize_d1',   cn: '对角线调整 1', en: 'Diagonal Resize 1',   hotX: 30, hotY: 34, ms: 140, reg: 'SizeNWSE' },
  { num: '14', id: '14_resize_d2',   cn: '对角线调整 2', en: 'Diagonal Resize 2',   hotX: 33, hotY: 34, ms: 140, reg: 'SizeNESW' },
  { num: '15', id: '15_alternate',   cn: '候选选择',   en: 'Alternate Select',      hotX: 61, hotY: 3,  ms: 140, reg: 'UpArrow' },
  { num: '16', id: '16_location',    cn: '位置选择',   en: 'Location Select',       hotX: 2,  hotY: 3,  ms: 140, reg: 'Pin' },
  { num: '17', id: '17_person',      cn: '人员选择',   en: 'Person Select',         hotX: 2,  hotY: 3,  ms: 140, reg: 'Person' },
  { num: '18', id: '18_grab',        cn: '抓手拖拽',   en: 'Grab / Drag',           hotX: 32, hotY: 32, ms: 140, reg: null },
];

// ---------- Pixel Icon Primitives (drawn un-outlined on iconLayer; outlined cleanly per target size) ----------

function drawSparkle(img, cx, cy, phase, colorMain = PAL.white, colorWing = PAL.cyan) {
  // phase 0..3: 0=tiny dot, 1=small plus, 2=bright 4-point star, 3=small plus
  const s = phase % 4;
  if (s === 0) {
    setPx(img, cx, cy, ...colorWing);
  } else if (s === 1 || s === 3) {
    setPx(img, cx, cy, ...colorMain);
    setPx(img, cx - 1, cy, ...colorWing);
    setPx(img, cx + 1, cy, ...colorWing);
    setPx(img, cx, cy - 1, ...colorWing);
    setPx(img, cx, cy + 1, ...colorWing);
  } else {
    setPx(img, cx, cy, ...colorMain);
    for (const d of [1, 2]) {
      const col = d === 1 ? colorMain : colorWing;
      setPx(img, cx - d, cy, ...col);
      setPx(img, cx + d, cy, ...col);
      setPx(img, cx, cy - d, ...col);
      setPx(img, cx, cy + d, ...col);
    }
    setPx(img, cx - 1, cy - 1, ...PAL.lavLight);
    setPx(img, cx + 1, cy - 1, ...PAL.lavLight);
    setPx(img, cx - 1, cy + 1, ...PAL.lavLight);
    setPx(img, cx + 1, cy + 1, ...PAL.lavLight);
  }
}

// Faceted crystal pointer arrow (tip at x0,y0; mirror=true flips horizontally for Alternate Select)
function drawCrystalArrow(img, tipX, tipY, f, mirror = false) {
  const dir = mirror ? -1 : 1;
  const pts = [
    [tipX, tipY],
    [tipX + dir * 16, tipY + 15],
    [tipX + dir * 10, tipY + 16],
    [tipX + dir * 13, tipY + 22],
    [tipX + dir * 9,  tipY + 24],
    [tipX + dir * 6,  tipY + 17],
    [tipX, tipY + 21],
  ];
  // Base lavender fill
  fillPolygon(img, pts, PAL.lavMid);

  // Upper bright diamond facet (left/top half)
  const topFacet = [
    [tipX, tipY],
    [tipX + dir * 16, tipY + 15],
    [tipX + dir * 6, tipY + 11],
    [tipX, tipY + 20],
  ];
  fillPolygon(img, topFacet, PAL.white);

  // Inner ridge cyan-lavender gleam
  drawLine(img, tipX + dir * 2, tipY + 3, tipX + dir * 7, tipY + 12, PAL.cyan, 1);
  drawLine(img, tipX + dir * 7, tipY + 13, tipX + dir * 10, tipY + 22, PAL.lavDeep, 1);
  // Crisp tip highlight
  setPx(img, tipX, tipY, ...PAL.white);
  setPx(img, tipX + dir * 1, tipY + 1, ...PAL.white);

  // Animated crystal shimmer wave sliding down the blade across frames
  const waveY = tipY + 3 + ((f * 2) % 14);
  for (let dx = 1; dx <= 6; dx++) {
    const sx = tipX + dir * dx;
    const sy = waveY;
    if (sx >= 0 && sx < img.w && sy >= 0 && sy < img.h) {
      const idx = (sy * img.w + sx) * 4;
      if (img.data[idx + 3] > 0) {
        setPx(img, sx, sy, ...PAL.cyan);
      }
    }
  }
}

// Spinning 8-gem crystal magic ring
function drawCrystalRing(img, cx, cy, radius, f, gemSize = 2.2) {
  const count = 8;
  for (let i = 0; i < count; i++) {
    const idx = (i - f + count * 4) % count; // 0 = bright head gem
    const angle = (i / count) * Math.PI * 2 - Math.PI / 2;
    const gx = Math.round(cx + Math.cos(angle) * radius);
    const gy = Math.round(cy + Math.sin(angle) * radius);

    if (idx === 0) {
      // Bright diamond head gem
      fillPolygon(img, [[gx, gy - 3], [gx + 3, gy], [gx, gy + 3], [gx - 3, gy]], PAL.white);
      setPx(img, gx, gy, ...PAL.cyan);
    } else if (idx === 1 || idx === 7) {
      fillPolygon(img, [[gx, gy - 2], [gx + 2, gy], [gx, gy + 2], [gx - 2, gy]], PAL.cyan);
      setPx(img, gx, gy, ...PAL.white);
    } else if (idx === 2 || idx === 6) {
      fillCircle(img, gx, gy, Math.max(1.3, gemSize - 0.5), PAL.lavMid);
      setPx(img, gx, gy, ...PAL.lavLight);
    } else {
      fillCircle(img, gx, gy, Math.max(1.1, gemSize - 0.8), PAL.lavDeep);
    }
  }
}

// Crisp pixel question mark '?' crystal emblem (bold enough for 32px readability)
function drawHelpQuestion(img, cx, cy, f) {
  const bob = [0, -1, -1, 0, 1, 1, 0, 0][f];
  const y0 = cy + bob;
  const rows = [
    '  XXXXXX  ',
    ' XXXXXXXX ',
    'XXX    XXX',
    'XXX    XXX',
    '      XXX ',
    '    XXXX  ',
    '    XXX   ',
    '    XXX   ',
    '          ',
    '    XXX   ',
    '    XXX   ',
  ];
  const ox = cx - 5;
  const oy = y0 - 5;
  for (let r = 0; r < rows.length; r++) {
    for (let c = 0; c < rows[r].length; c++) {
      if (rows[r][c] === 'X') {
        const col = r < 3 ? PAL.goldLight : (r < 8 ? PAL.goldMid : PAL.orchid);
        setPx(img, ox + c, oy + r, ...col);
      }
    }
  }
  setPx(img, ox + 2, oy + 1, ...PAL.white);
  setPx(img, ox + 3, oy + 1, ...PAL.white);
  setPx(img, ox + 4, oy + 1, ...PAL.white);
}

// Crisp crimson-crystal forbidden emblem (⊘)
function drawUnavailableBadge(img, cx, cy, f) {
  const pulse = (f === 2 || f === 3 || f === 6) ? 1 : 0;
  const rOut = 9 + pulse * 0.4;
  const rIn = 5.6;
  drawRing(img, cx, cy, rOut, rIn, PAL.crimsonDeep);
  // Bright upper highlight arc
  for (let a = -150; a <= -20; a += 8) {
    const rad = a * Math.PI / 180;
    setPx(img, cx + Math.cos(rad) * (rOut - 1.2), cy + Math.sin(rad) * (rOut - 1.2), ...PAL.crimsonLight);
  }
  // Diagonal crystal slash
  drawLine(img, cx - 5, cy - 5, cx + 5, cy + 5, PAL.crimsonDeep, 3);
  drawLine(img, cx - 5, cy - 5, cx + 5, cy + 5, PAL.crimsonLight, 1);
  if (pulse) {
    setPx(img, cx - 4, cy - 6, ...PAL.white);
  }
}

// Crisp crystal I-Beam text cursor
function drawTextIBeam(img, cx, cy, f) {
  const topY = cy - 22;
  const botY = cy + 22;
  // Vertical crystal shaft (3px wide)
  fillRect(img, cx - 1, topY + 2, 3, botY - topY - 4, PAL.lavMid);
  drawLine(img, cx, topY + 2, cx, botY - 2, PAL.white, 1);

  // Top & bottom crystal serifs
  fillRect(img, cx - 6, topY, 13, 3, PAL.lavLight);
  fillRect(img, cx - 6, topY, 13, 1, PAL.white);
  fillRect(img, cx - 6, botY - 2, 13, 3, PAL.lavMid);
  fillRect(img, cx - 6, botY - 2, 13, 1, PAL.lavLight);

  // Animated crystal energy glint sliding down the I-beam
  const glintY = topY + 4 + ((f * 5) % (botY - topY - 8));
  fillRect(img, cx - 1, glintY, 3, 3, PAL.cyan);
  setPx(img, cx, glintY + 1, ...PAL.white);
}

// Crisp crystal crosshair reticle (center at cx, cy)
function drawCrosshair(img, cx, cy, f) {
  const pulse = [0, 1, 1, 0, 0, -1, 0, 0][f];
  const inner = 4;
  const outer = 13 + pulse;

  // 4 cardinal crystal arms (thickness 3)
  fillRect(img, cx - 1, cy - outer, 3, outer - inner, PAL.lavMid);
  drawLine(img, cx, cy - outer, cx, cy - inner - 1, PAL.white, 1);

  fillRect(img, cx - 1, cy + inner + 1, 3, outer - inner, PAL.lavMid);
  drawLine(img, cx, cy + inner + 1, cx, cy + outer, PAL.white, 1);

  fillRect(img, cx - outer, cy - 1, outer - inner, 3, PAL.lavMid);
  drawLine(img, cx - outer, cy, cx - inner - 1, cy, PAL.white, 1);

  fillRect(img, cx + inner + 1, cy - 1, outer - inner, 3, PAL.lavMid);
  drawLine(img, cx + inner + 1, cy, cx + outer, cy, PAL.white, 1);

  // Corner crystal arc dots
  const d = 6;
  const dotCol = (f % 2 === 0) ? PAL.cyan : PAL.orchid;
  setPx(img, cx - d, cy - d, ...dotCol);
  setPx(img, cx + d, cy - d, ...dotCol);
  setPx(img, cx - d, cy + d, ...dotCol);
  setPx(img, cx + d, cy + d, ...dotCol);

  // Exact center precision pixel (pulsing cyan/white)
  setPx(img, cx, cy, ...(f % 2 === 0 ? PAL.white : PAL.cyan));
}

// Angled crystal quill/stylus pen (nib accurately at tipX, tipY)
function drawHandwritingPen(img, tipX, tipY, f) {
  const sway = [0, 0, 1, 1, 0, 0, -1, 0][f];
  // Pen extends up-right from (tipX, tipY) to (tipX+15+sway, tipY-38)
  const topX = tipX + 14 + sway;
  const topY = tipY - 36;

  // Shaft polygon
  const shaft = [
    [tipX + 2, tipY - 5],
    [topX - 2, topY + 2],
    [topX + 3, topY + 4],
    [tipX + 6, tipY - 3],
  ];
  fillPolygon(img, shaft, PAL.lavMid);
  drawLine(img, tipX + 2, tipY - 5, topX - 1, topY + 3, PAL.white, 1);
  drawLine(img, tipX + 5, tipY - 3, topX + 2, topY + 4, PAL.lavDeep, 1);

  // Gold collar & nib pointing precisely to (tipX, tipY)
  const nib = [
    [tipX, tipY],
    [tipX + 2, tipY - 6],
    [tipX + 6, tipY - 3],
  ];
  fillPolygon(img, nib, PAL.goldMid);
  setPx(img, tipX, tipY, ...PAL.goldLight);
  setPx(img, tipX + 1, tipY - 2, ...PAL.white);

  // Top diamond crystal gem finial
  fillPolygon(img, [
    [topX + 1, topY - 4],
    [topX + 5, topY + 1],
    [topX + 1, topY + 6],
    [topX - 3, topY + 1],
  ], PAL.cyan);
  setPx(img, topX + 1, topY, ...PAL.white);

  // Sparkle dust near the nib
  if (f % 2 === 0) setPx(img, tipX - 2, tipY + 1, ...PAL.orchid);
  if (f % 4 === 1) setPx(img, tipX + 3, tipY + 2, ...PAL.cyan);
}

// Four-way crystal move arrowheads around center (cx, cy)
function drawMoveArrows(img, cx, cy, f) {
  const shift = [0, 1, 1, 0, 0, -1, 0, 0][f];
  const d = 24 + shift;
  // Up
  fillPolygon(img, [[cx, cy - d - 5], [cx + 5, cy - d + 1], [cx - 5, cy - d + 1]], PAL.lavMid);
  fillPolygon(img, [[cx, cy - d - 4], [cx, cy - d], [cx - 4, cy - d]], PAL.white);
  // Down
  fillPolygon(img, [[cx, cy + d + 5], [cx + 5, cy + d - 1], [cx - 5, cy + d - 1]], PAL.lavMid);
  fillPolygon(img, [[cx, cy + d + 4], [cx, cy + d], [cx - 4, cy + d]], PAL.white);
  // Left
  fillPolygon(img, [[cx - d - 5, cy], [cx - d + 1, cy - 5], [cx - d + 1, cy + 5]], PAL.lavMid);
  fillPolygon(img, [[cx - d - 4, cy], [cx - d, cy - 4], [cx - d, cy]], PAL.white);
  // Right
  fillPolygon(img, [[cx + d + 5, cy], [cx + d - 1, cy - 5], [cx + d - 1, cy + 5]], PAL.lavMid);
  fillPolygon(img, [[cx + d + 4, cy], [cx + d, cy - 4], [cx + d, cy]], PAL.white);
}

// Double-ended vertical crystal resize arrow
function drawResizeV(img, cx, cy, f) {
  const pulse = [0, 1, 1, 0, 0, -1, 0, 0][f];
  const topY = 7 - pulse;
  const botY = 56 + pulse;
  fillRect(img, cx - 1, topY + 6, 3, botY - topY - 12, PAL.lavMid);
  drawLine(img, cx, topY + 6, cx, botY - 6, PAL.white, 1);

  // Top head
  fillPolygon(img, [[cx, topY], [cx + 6, topY + 7], [cx - 6, topY + 7]], PAL.lavMid);
  fillPolygon(img, [[cx, topY + 1], [cx, topY + 6], [cx - 5, topY + 6]], PAL.white);
  // Bottom head
  fillPolygon(img, [[cx, botY], [cx + 6, botY - 7], [cx - 6, botY - 7]], PAL.lavMid);
  fillPolygon(img, [[cx, botY - 1], [cx, botY - 6], [cx - 5, botY - 6]], PAL.white);

  // Shimmer dot at midpoint
  setPx(img, cx, cy, ...PAL.cyan);
}

// Double-ended horizontal crystal resize arrow
function drawResizeH(img, cx, cy, f) {
  const pulse = [0, 1, 1, 0, 0, -1, 0, 0][f];
  const leftX = 5 - pulse;
  const rightX = 58 + pulse;
  fillRect(img, leftX + 6, cy - 1, rightX - leftX - 12, 3, PAL.lavMid);
  drawLine(img, leftX + 6, cy, rightX - 6, cy, PAL.white, 1);

  // Left head
  fillPolygon(img, [[leftX, cy], [leftX + 7, cy - 6], [leftX + 7, cy + 6]], PAL.lavMid);
  fillPolygon(img, [[leftX + 1, cy], [leftX + 6, cy - 5], [leftX + 6, cy]], PAL.white);
  // Right head
  fillPolygon(img, [[rightX, cy], [rightX - 7, cy - 6], [rightX - 7, cy + 6]], PAL.lavMid);
  fillPolygon(img, [[rightX - 1, cy], [rightX - 6, cy - 5], [rightX - 6, cy]], PAL.white);

  setPx(img, cx, cy, ...PAL.cyan);
}

// Double-ended diagonal crystal resize arrow (dir = 1 for NW-SE '\', dir = -1 for NE-SW '/')
function drawResizeDiag(img, x0, y0, x1, y1, f) {
  const pulse = [0, 1, 1, 0, 0, -1, 0, 0][f];
  const sx = x1 > x0 ? 1 : -1;
  const sy = y1 > y0 ? 1 : -1;
  const ax = x0 - sx * pulse, ay = y0 - sy * pulse;
  const bx = x1 + sx * pulse, by = y1 + sy * pulse;

  // Thick crystal shaft
  drawLine(img, ax + sx * 4, ay + sy * 4, bx - sx * 4, by - sy * 4, PAL.lavMid, 3);
  drawLine(img, ax + sx * 4, ay + sy * 4, bx - sx * 4, by - sy * 4, PAL.white, 1);

  // Arrowhead A (bold sharp triangle for crisp 32px legibility)
  fillPolygon(img, [
    [ax, ay],
    [ax + sx * 11, ay + sy * 1],
    [ax + sx * 1, ay + sy * 11],
  ], PAL.lavMid);
  fillPolygon(img, [
    [ax, ay],
    [ax + sx * 9, ay + sy * 1],
    [ax + sx * 4, ay + sy * 6],
  ], PAL.white);

  // Arrowhead B
  fillPolygon(img, [
    [bx, by],
    [bx - sx * 11, by - sy * 1],
    [bx - sx * 1, by - sy * 11],
  ], PAL.lavMid);
  fillPolygon(img, [
    [bx, by],
    [bx - sx * 9, by - sy * 1],
    [bx - sx * 4, by - sy * 6],
  ], PAL.white);
}

// Crystal teardrop map pin for Location Select
function drawLocationPin(img, cx, cy, f) {
  const bob = [0, -1, -2, -1, 0, 0, 0, 0][f];
  const py = cy + bob;
  // Teardrop head + point
  fillCircle(img, cx, py - 4, 5.2, PAL.crimsonDeep);
  fillPolygon(img, [[cx - 4, py - 2], [cx + 4, py - 2], [cx, py + 6]], PAL.crimsonDeep);
  // Highlight crescent & white inner center
  fillCircle(img, cx - 1, py - 5, 2.2, PAL.crimsonLight);
  fillCircle(img, cx, py - 4, 1.8, PAL.white);
  // Ground shadow ripple
  const sw = bob < 0 ? 3 : 4;
  drawLine(img, cx - sw, cy + 8, cx + sw, cy + 8, PAL.lavDeep, 1);
}

// Crystal avatar medallion for Person Select (deep violet interior for crisp silhouette at 32px)
function drawPersonBadge(img, cx, cy, f) {
  const bob = [0, -1, -1, 0, 1, 0, 0, 0][f];
  const py = cy + bob;
  fillCircle(img, cx, py, 7.6, PAL.lavDark);
  drawRing(img, cx, py, 7.6, 5.9, f % 2 === 0 ? PAL.cyan : PAL.goldLight);
  // Stylized person head & shoulders inside badge
  fillCircle(img, cx, py - 2, 2.3, PAL.white);
  fillPolygon(img, [
    [cx - 4, py + 4],
    [cx - 3, py + 1],
    [cx + 3, py + 1],
    [cx + 4, py + 4],
  ], PAL.white);
}

// Four-corner crystal grab brackets for Grab / Drag
function drawGrabBrackets(img, f) {
  const d = [6, 7, 8, 7, 6, 5, 5, 6][f];
  const len = 8;
  const col1 = PAL.white;
  const col2 = PAL.lavMid;
  // Top-Left
  fillRect(img, d, d, len, 3, col2); fillRect(img, d, d, len, 1, col1);
  fillRect(img, d, d, 3, len, col2); fillRect(img, d, d, 1, len, col1);
  // Top-Right
  fillRect(img, 64 - d - len, d, len, 3, col2); fillRect(img, 64 - d - len, d, len, 1, col1);
  fillRect(img, 64 - d - 3, d, 3, len, col2); fillRect(img, 64 - d - 1, d, 1, len, col1);
  // Bottom-Left
  fillRect(img, d, 64 - d - 3, len, 3, col2); fillRect(img, d, 64 - d - 1, len, 1, col1);
  fillRect(img, d, 64 - d - len, 3, len, col2); fillRect(img, d, 64 - d - len, 1, len, col1);
  // Bottom-Right
  fillRect(img, 64 - d - len, 64 - d - 3, len, 3, col2); fillRect(img, 64 - d - len, 64 - d - 1, len, 1, col1);
  fillRect(img, 64 - d - 3, 64 - d - len, 3, len, col2); fillRect(img, 64 - d - 1, 64 - d - len, 1, len, col1);
}

// ---------- Composite a Single Frame (returns raw un-outlined layers for crisp 64/48/32 multi-size synthesis) ----------

function renderCursorLayers64(cursor, sprite, f) {
  const dragonLayer = createCanvas(64, 64);
  const iconLayer = createCanvas(64, 64);
  const bgLayer = createCanvas(64, 64);

  // Standard smooth 8-frame floating breathing cycle
  const breathY = [0, 0, -1, -1, 0, 0, 1, 0][f];
  const squash  = [1.0, 1.01, 1.02, 1.01, 1.0, 0.985, 0.975, 0.99][f];
  const swayX   = [0, 0.4, 0.7, 0.4, 0, -0.4, -0.7, -0.4][f];

  function placeDragon(sp, cx, bottomY, dy = breathY, sq = squash, tilt = swayX, dx = 0) {
    const warped = warpDragonFrame(sp, dy, sq, tilt);
    const x = Math.round(cx - sp.w / 2 - warped.pad + dx);
    const y = Math.round(bottomY - sp.h - warped.pad);
    blit(dragonLayer, warped.img, x, y);
  }

  // Helper to resize sprite cleanly while preserving aspect ratio
  function fitSprite(sp, maxW, maxH) {
    const scale = Math.min(maxW / sp.w, maxH / sp.h, 1.0);
    if (scale >= 0.99) return sp;
    return scaleCrisp(sp, Math.max(8, Math.round(sp.w * scale)), Math.max(8, Math.round(sp.h * scale)), 120);
  }

  switch (cursor.id) {
    case '01_normal': {
      const sp = fitSprite(sprite, 38, 48);
      placeDragon(sp, 43, 61);
      drawCrystalArrow(iconLayer, 2, 3, f, false);
      drawSparkle(iconLayer, 10, 38, f, PAL.white, PAL.cyan);
      drawSparkle(iconLayer, 16, 48, f + 2, PAL.white, PAL.orchid);
      break;
    }
    case '02_link': {
      // pose_02 raises her crystal star up-left! Align her held star directly with hotspot (13, 16)
      const sp = fitSprite(sprite, 42, 50);
      const jumpY = [0, -1, -2, -1, 0, 0, 1, 0][f];
      placeDragon(sp, 31, 59, jumpY, squash, swayX);
      // Sparkling crystal pointer burst fused right onto her raised crystal tip at (13, 16)
      const starSz = [5, 6, 7, 6, 5, 4, 5, 5][f];
      fillPolygon(iconLayer, [
        [13, 16 - starSz],
        [13 + 2, 16 - 2],
        [13 + starSz, 16],
        [13 + 2, 16 + 2],
        [13, 16 + starSz],
        [13 - 2, 16 + 2],
        [13 - starSz, 16],
        [13 - 2, 16 - 2],
      ], PAL.cyan);
      fillPolygon(iconLayer, [[13, 13], [15, 16], [13, 19], [11, 16]], PAL.white);
      drawSparkle(iconLayer, 7, 7, f + 1, PAL.white, PAL.orchid);
      drawSparkle(iconLayer, 23, 8, f + 3, PAL.white, PAL.cyan);
      break;
    }
    case '03_busy': {
      // pose_03 sitting reading magic grimoire, centered inside orbiting crystal ring
      const sp = fitSprite(sprite, 35, 38);
      const hoverY = [0, -1, -2, -1, 0, 1, 1, 0][f];
      placeDragon(sp, 32, 51, hoverY, 1.0, swayX * 0.5);
      drawCrystalRing(iconLayer, 32, 32, 24.5, f, 2.3);
      break;
    }
    case '04_working': {
      const sp = fitSprite(sprite, 35, 44);
      placeDragon(sp, 44, 61);
      drawCrystalArrow(iconLayer, 2, 3, f, false);
      drawCrystalRing(iconLayer, 12, 46, 8.2, f, 1.6);
      break;
    }
    case '05_help': {
      const sp = fitSprite(sprite, 38, 48);
      placeDragon(sp, 43, 61);
      drawCrystalArrow(iconLayer, 2, 3, f, false);
      drawHelpQuestion(iconLayer, 13, 42, f);
      drawSparkle(iconLayer, 20, 31, f + 1, PAL.goldLight, PAL.white);
      break;
    }
    case '06_unavailable': {
      const sp = fitSprite(sprite, 38, 48);
      const shakeX = [0, -1, 0, 1, 0, 0, 0, 0][f];
      placeDragon(sp, 30, 59, breathY * 0.5, 1.0, 0, shakeX);
      drawUnavailableBadge(iconLayer, 46, 46, f);
      break;
    }
    case '07_text': {
      const sp = fitSprite(sprite, 37, 46);
      placeDragon(sp, 44, 60);
      drawTextIBeam(iconLayer, 15, 32, f);
      drawSparkle(iconLayer, 23, 12, f, PAL.white, PAL.cyan);
      break;
    }
    case '08_precision': {
      const sp = fitSprite(sprite, 35, 42);
      placeDragon(sp, 45, 61);
      drawCrosshair(iconLayer, 18, 18, f);
      break;
    }
    case '09_handwriting': {
      const sp = fitSprite(sprite, 36, 46);
      placeDragon(sp, 44, 60);
      drawHandwritingPen(iconLayer, 8, 54, f);
      break;
    }
    case '10_move': {
      const sp = fitSprite(sprite, 35, 36);
      placeDragon(sp, 32, 50, breathY, 1.0, swayX * 0.6);
      drawMoveArrows(iconLayer, 32, 32, f);
      break;
    }
    case '11_resize_v': {
      const sp = fitSprite(sprite, 37, 46);
      const stretchY = [1.0, 1.03, 1.04, 1.02, 1.0, 0.97, 0.96, 0.98][f];
      placeDragon(sp, 44, 60, 0, stretchY, 0);
      drawResizeV(iconLayer, 15, 32, f);
      break;
    }
    case '12_resize_h': {
      const sp = fitSprite(sprite, 39, 46);
      placeDragon(sp, 32, 57, breathY, 1.0, swayX);
      drawResizeH(iconLayer, 32, 35, f);
      drawSparkle(iconLayer, 11, 14, f, PAL.white, PAL.cyan);
      drawSparkle(iconLayer, 53, 15, f + 2, PAL.white, PAL.orchid);
      break;
    }
    case '13_resize_d1': {
      // Diagonal NW-SE '\' arrow below-left + tilted dragon upper-right
      const sp = fitSprite(sprite, 34, 41);
      placeDragon(sp, 43, 47, breathY, 1.0, swayX * 0.6);
      drawResizeDiag(iconLayer, 8, 12, 52, 56, f);
      break;
    }
    case '14_resize_d2': {
      // Diagonal NE-SW '/' arrow below-right + tilted dragon upper-left
      const sp = fitSprite(sprite, 34, 41);
      placeDragon(sp, 21, 47, breathY, 1.0, -swayX * 0.6);
      drawResizeDiag(iconLayer, 55, 12, 11, 56, f);
      break;
    }
    case '15_alternate': {
      const sp = fitSprite(sprite, 38, 47);
      placeDragon(sp, 21, 61);
      // Gracefully crown the top-clipped crystal halo of pose_15 with a gleaming 4-point star peak!
      drawSparkle(iconLayer, 22, 12 + breathY, (f + 1) % 4 === 0 ? 1 : 2, PAL.white, PAL.cyan);
      drawCrystalArrow(iconLayer, 61, 3, f, true);
      drawSparkle(iconLayer, 52, 36, f, PAL.white, PAL.cyan);
      drawSparkle(iconLayer, 47, 46, f + 2, PAL.white, PAL.orchid);
      break;
    }
    case '16_location': {
      const sp = fitSprite(sprite, 38, 46);
      placeDragon(sp, 43, 60);
      drawCrystalArrow(iconLayer, 2, 3, f, false);
      drawLocationPin(iconLayer, 13, 45, f);
      break;
    }
    case '17_person': {
      const sp = fitSprite(sprite, 38, 47);
      placeDragon(sp, 43, 61);
      drawCrystalArrow(iconLayer, 2, 3, f, false);
      drawPersonBadge(iconLayer, 13, 44, f);
      break;
    }
    case '18_grab': {
      const sp = fitSprite(sprite, 37, 41);
      placeDragon(sp, 32, 54, breathY, squash, swayX * 0.6);
      drawGrabBrackets(iconLayer, f);
      drawSparkle(iconLayer, 14, 32, f, PAL.white, PAL.cyan);
      drawSparkle(iconLayer, 50, 32, f + 2, PAL.white, PAL.orchid);
      break;
    }
  }

  return { bgLayer, dragonLayer, iconLayer };
}

function finalizeSize(layers64, targetSize) {
  let { bgLayer, dragonLayer, iconLayer } = layers64;
  if (targetSize !== 64) {
    bgLayer = scaleCrisp(bgLayer, targetSize, targetSize, 110);
    dragonLayer = scaleCrisp(dragonLayer, targetSize, targetSize, 115);
    iconLayer = scaleCrisp(iconLayer, targetSize, targetSize, 95);
  }
  const out = createCanvas(targetSize, targetSize);
  if (bgLayer) blit(out, bgLayer, 0, 0);
  // Crisp native 1px dark-violet outline around dragon, then crisp 1px outline around icons on top!
  const dragonOutlined = addOutline(dragonLayer, PAL.outline, false, 128);
  const iconOutlined = addOutline(iconLayer, PAL.iconOutline, false, 128);
  blit(out, dragonOutlined, 0, 0);
  blit(out, iconOutlined, 0, 0);
  return out;
}

// Generate an inspection contact sheet (6x3 cards, split light/dark background) for visual QA
function makeInspectionSheet(allFrames, size, frameIdx = 0) {
  const cols = 6, rows = 3;
  const scale = size === 64 ? 2 : (size === 48 ? 2 : 3);
  const cell = size * scale;
  const pad = 12;
  const W = cols * (cell + pad) + pad;
  const H = rows * (cell + pad) + pad;
  const sheet = createCanvas(W, H);
  fillRect(sheet, 0, 0, W, H, [20, 18, 42, 255]);

  CURSORS.forEach((cur, idx) => {
    const c = idx % cols;
    const r = Math.floor(idx / cols);
    const ox = pad + c * (cell + pad);
    const oy = pad + r * (cell + pad);

    // Split light / dark well
    fillRect(sheet, ox, oy, cell >> 1, cell, [245, 246, 250, 255]);
    fillRect(sheet, ox + (cell >> 1), oy, cell - (cell >> 1), cell, [25, 28, 42, 255]);

    const img = allFrames[cur.id][size][frameIdx];
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const si = (y * size + x) * 4;
        if (img.data[si + 3] > 0) {
          fillRect(sheet, ox + x * scale, oy + y * scale, scale, scale, [
            img.data[si], img.data[si + 1], img.data[si + 2], img.data[si + 3],
          ]);
        }
      }
    }

    // Draw tiny magenta hotspot marker cross on inspection sheet
    const hx = Math.min(size - 1, Math.round(cur.hotX * size / 64));
    const hy = Math.min(size - 1, Math.round(cur.hotY * size / 64));
    const px = ox + hx * scale + Math.floor(scale / 2);
    const py = oy + hy * scale + Math.floor(scale / 2);
    drawLine(sheet, px - 4, py, px + 4, py, [255, 50, 120, 220], 1);
    drawLine(sheet, px, py - 4, px, py + 4, [255, 50, 120, 220], 1);
  });
  return sheet;
}

function generateInf(size) {
  const dirName = `GPTChan_Pixel_${size}`;
  const schemeName = `GPT 娘（白紫水晶龙娘） (${size}x${size} Pixel)`;
  const lines = [
    `; GPT 娘（白紫水晶龙娘） (GPT-chan) - ${size}x${size} Animated Pixel Cursor Set for Windows`,
    '; Right-click -> Install (安装)',
    '[Version]',
    'signature="$CHICAGO$"',
    '[DefaultInstall]',
    'CopyFiles = Scheme.Cur',
    'AddReg    = Scheme.Reg',
    '[DestinationDirs]',
    'Scheme.Cur = 10,"%CUR_DIR%"',
    '[Scheme.Reg]',
    'HKCU,"Control Panel\\Cursors\\Schemes","%SCHEME_NAME%",,"%10%\\%CUR_DIR%\\%pointer%,%10%\\%CUR_DIR%\\%help%,%10%\\%CUR_DIR%\\%work%,%10%\\%CUR_DIR%\\%busy%,%10%\\%CUR_DIR%\\%cross%,%10%\\%CUR_DIR%\\%text%,%10%\\%CUR_DIR%\\%hand%,%10%\\%CUR_DIR%\\%unavailiable%,%10%\\%CUR_DIR%\\%vert%,%10%\\%CUR_DIR%\\%horz%,%10%\\%CUR_DIR%\\%dgn1%,%10%\\%CUR_DIR%\\%dgn2%,%10%\\%CUR_DIR%\\%move%,%10%\\%CUR_DIR%\\%alternate%,%10%\\%CUR_DIR%\\%link%,%10%\\%CUR_DIR%\\%pin%,%10%\\%CUR_DIR%\\%person%"',
    '[Scheme.Cur]',
    ...CURSORS.map((c) => `${c.id}.ani`),
    '[Strings]',
    `CUR_DIR      = "Cursors\\${dirName}"`,
    `SCHEME_NAME  = "${schemeName}"`,
    'pointer      = "01_normal.ani"',
    'help         = "05_help.ani"',
    'work         = "04_working.ani"',
    'busy         = "03_busy.ani"',
    'cross        = "08_precision.ani"',
    'text         = "07_text.ani"',
    'hand         = "09_handwriting.ani"',
    'unavailiable = "06_unavailable.ani"',
    'vert         = "11_resize_v.ani"',
    'horz         = "12_resize_h.ani"',
    'dgn1         = "13_resize_d1.ani"',
    'dgn2         = "14_resize_d2.ani"',
    'move         = "10_move.ani"',
    'alternate    = "15_alternate.ani"',
    'link         = "02_link.ani"',
    'pin          = "16_location.ani"',
    'person       = "17_person.ani"',
  ];
  return lines.join('\r\n') + '\r\n';
}

function main() {
  fs.mkdirSync(BUILD_OUT, { recursive: true });
  const sizes = [64, 48, 32];
  const allFrames = {}; // allFrames[id][size] = [frame0..frame7]

  console.log('1. Loading & cleaning 18 dragon crystal poses...');
  const cleanedSprites = {};
  for (const cur of CURSORS) {
    const raw = readPng(path.join(SOURCE_POSES_DIR, `pose_${cur.num}.png`));
    cleanedSprites[cur.id] = cleanDragonSprite(raw);
  }

  console.log('2. Synthesizing 18 cursors x 8 frames x 3 sizes (64/48/32)...');
  for (const cur of CURSORS) {
    allFrames[cur.id] = { 64: [], 48: [], 32: [] };
    for (let f = 0; f < 8; f++) {
      const layers64 = renderCursorLayers64(cur, cleanedSprites[cur.id], f);
      for (const sz of sizes) {
        allFrames[cur.id][sz].push(finalizeSize(layers64, sz));
      }
    }
  }

  console.log('3. Saving PNG frames & QA inspection sheets...');
  for (const cur of CURSORS) {
    const dir64 = path.join(BUILD_OUT, 'frames64', cur.id);
    fs.mkdirSync(dir64, { recursive: true });
    for (let f = 0; f < 8; f++) {
      writePng(path.join(dir64, `f${f}.png`), 64, 64, allFrames[cur.id][64][f].data);
    }
  }
  const qa64 = makeInspectionSheet(allFrames, 64, 0);
  writePng(path.join(BUILD_OUT, 'qa_sheet_64px_f0.png'), qa64.w, qa64.h, qa64.data);
  const qa64f2 = makeInspectionSheet(allFrames, 64, 2);
  writePng(path.join(BUILD_OUT, 'qa_sheet_64px_f2.png'), qa64f2.w, qa64f2.h, qa64f2.data);
  const qa32 = makeInspectionSheet(allFrames, 32, 0);
  writePng(path.join(BUILD_OUT, 'qa_sheet_32px_f0.png'), qa32.w, qa32.h, qa32.data);

  console.log('4. Compiling Windows_单档备用 (64x64 / 48x48 / 32x32 .ani + .cur + .inf)...');
  for (const sz of sizes) {
    const dir = path.join(RELEASE_ROOT, 'Windows_单档备用', `${sz}x${sz}`);
    fs.mkdirSync(dir, { recursive: true });
    for (const cur of CURSORS) {
      const hx = Math.min(sz - 1, Math.max(0, Math.round(cur.hotX * sz / 64)));
      const hy = Math.min(sz - 1, Math.max(0, Math.round(cur.hotY * sz / 64)));
      const frames = allFrames[cur.id][sz];
      const curBuf = encodeCurOrIco(frames[0], hx, hy, false);
      const aniBuf = encodeAni(frames, hx, hy, cur.ms, `DragonCrystal ${cur.en} (${sz}px)`, 'White-Purple Crystal Dragon Pixel Cursor Set');
      fs.writeFileSync(path.join(dir, `${cur.id}.cur`), curBuf);
      fs.writeFileSync(path.join(dir, `${cur.id}.ani`), aniBuf);
    }
    // Write UTF-16LE with BOM for .inf so Windows Chinese scheme name displays cleanly in Control Panel!
    const infText = generateInf(sz);
    const bom = Buffer.from([0xff, 0xfe]);
    fs.writeFileSync(path.join(dir, `install_${sz}x${sz}.inf`), Buffer.concat([bom, Buffer.from(infText, 'utf16le')]));
  }

  // Build installer app icon (.ico from 01_normal 64/48/32/16)
  const icon16 = scaleCrisp(allFrames['01_normal'][32][0], 16, 16, 100);
  const icoBuf = encodeMultiIco([
    allFrames['01_normal'][64][0],
    allFrames['01_normal'][48][0],
    allFrames['01_normal'][32][0],
    icon16,
  ]);
  fs.writeFileSync(path.join(BUILD_OUT, 'app_icon.ico'), icoBuf);

  // Save manifest
  fs.writeFileSync(path.join(BUILD_OUT, 'manifest.json'), JSON.stringify(CURSORS, null, 2), 'utf8');
  console.log('Done! Built all 18 cursors x 8 frames x 3 sizes.');
}

main();
