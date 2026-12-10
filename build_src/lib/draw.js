'use strict';

function createCanvas(w, h) {
  return { w, h, data: Buffer.alloc(w * h * 4) };
}

function cloneCanvas(img) {
  return { w: img.w, h: img.h, data: Buffer.from(img.data) };
}

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function setPx(img, x, y, r, g, b, a = 255) {
  x = Math.round(x);
  y = Math.round(y);
  if (x < 0 || y < 0 || x >= img.w || y >= img.h) return;
  const i = (y * img.w + x) * 4;
  if (a >= 255) {
    img.data[i] = r;
    img.data[i + 1] = g;
    img.data[i + 2] = b;
    img.data[i + 3] = 255;
    return;
  }
  if (a <= 0) return;
  const sa = a / 255;
  const da = img.data[i + 3] / 255;
  const oa = sa + da * (1 - sa);
  if (oa <= 0) return;
  img.data[i] = Math.round((r * sa + img.data[i] * da * (1 - sa)) / oa);
  img.data[i + 1] = Math.round((g * sa + img.data[i + 1] * da * (1 - sa)) / oa);
  img.data[i + 2] = Math.round((b * sa + img.data[i + 2] * da * (1 - sa)) / oa);
  img.data[i + 3] = Math.round(oa * 255);
}

function getPx(img, x, y) {
  if (x < 0 || y < 0 || x >= img.w || y >= img.h) return [0, 0, 0, 0];
  const i = (y * img.w + x) * 4;
  return [img.data[i], img.data[i + 1], img.data[i + 2], img.data[i + 3]];
}

function fillRect(img, x, y, w, h, color) {
  const [r, g, b, a = 255] = color;
  for (let yy = y; yy < y + h; yy++) {
    for (let xx = x; xx < x + w; xx++) {
      setPx(img, xx, yy, r, g, b, a);
    }
  }
}

function drawLine(img, x0, y0, x1, y1, color, thickness = 1) {
  const [r, g, b, a = 255] = color;
  x0 = Math.round(x0); y0 = Math.round(y0);
  x1 = Math.round(x1); y1 = Math.round(y1);
  const dx = Math.abs(x1 - x0), sx = x0 < x1 ? 1 : -1;
  const dy = -Math.abs(y1 - y0), sy = y0 < y1 ? 1 : -1;
  let err = dx + dy;
  const rad = Math.floor((thickness - 1) / 2);
  while (true) {
    if (thickness <= 1) {
      setPx(img, x0, y0, r, g, b, a);
    } else {
      for (let oy = -rad; oy <= thickness - 1 - rad; oy++) {
        for (let ox = -rad; ox <= thickness - 1 - rad; ox++) {
          setPx(img, x0 + ox, y0 + oy, r, g, b, a);
        }
      }
    }
    if (x0 === x1 && y0 === y1) break;
    const e2 = 2 * err;
    if (e2 >= dy) { err += dy; x0 += sx; }
    if (e2 <= dx) { err += dx; y0 += sy; }
  }
}

function fillPolygon(img, pts, color) {
  const [r, g, b, a = 255] = color;
  let minY = Infinity, maxY = -Infinity;
  for (const [, py] of pts) {
    if (py < minY) minY = py;
    if (py > maxY) maxY = py;
  }
  minY = Math.max(0, Math.floor(minY));
  maxY = Math.min(img.h - 1, Math.ceil(maxY));
  for (let y = minY; y <= maxY; y++) {
    const sy = y + 0.5;
    const xs = [];
    for (let i = 0; i < pts.length; i++) {
      const [x1, y1] = pts[i];
      const [x2, y2] = pts[(i + 1) % pts.length];
      if ((y1 <= sy && y2 > sy) || (y2 <= sy && y1 > sy)) {
        xs.push(x1 + ((sy - y1) * (x2 - x1)) / (y2 - y1));
      }
    }
    xs.sort((p, q) => p - q);
    for (let k = 0; k + 1 < xs.length; k += 2) {
      const start = Math.max(0, Math.ceil(xs[k] - 0.5));
      const end = Math.min(img.w - 1, Math.floor(xs[k + 1] - 0.5));
      for (let x = start; x <= end; x++) {
        setPx(img, x, y, r, g, b, a);
      }
    }
  }
}

function fillCircle(img, cx, cy, r, color) {
  const [cr, cg, cb, ca = 255] = color;
  const r2 = r * r;
  for (let y = Math.floor(cy - r - 1); y <= Math.ceil(cy + r + 1); y++) {
    for (let x = Math.floor(cx - r - 1); x <= Math.ceil(cx + r + 1); x++) {
      const dx = x - cx, dy = y - cy;
      if (dx * dx + dy * dy <= r2 + 0.25) {
        setPx(img, x, y, cr, cg, cb, ca);
      }
    }
  }
}

function drawRing(img, cx, cy, rOuter, rInner, color) {
  const [cr, cg, cb, ca = 255] = color;
  const ro2 = rOuter * rOuter;
  const ri2 = rInner * rInner;
  for (let y = Math.floor(cy - rOuter - 1); y <= Math.ceil(cy + rOuter + 1); y++) {
    for (let x = Math.floor(cx - rOuter - 1); x <= Math.ceil(cx + rOuter + 1); x++) {
      const d2 = (x - cx) * (x - cx) + (y - cy) * (y - cy);
      if (d2 <= ro2 + 0.25 && d2 >= ri2 - 0.25) {
        setPx(img, x, y, cr, cg, cb, ca);
      }
    }
  }
}

function blit(dst, src, dx, dy) {
  dx = Math.round(dx);
  dy = Math.round(dy);
  for (let y = 0; y < src.h; y++) {
    const ty = dy + y;
    if (ty < 0 || ty >= dst.h) continue;
    for (let x = 0; x < src.w; x++) {
      const tx = dx + x;
      if (tx < 0 || tx >= dst.w) continue;
      const si = (y * src.w + x) * 4;
      const a = src.data[si + 3];
      if (a > 0) {
        setPx(dst, tx, ty, src.data[si], src.data[si + 1], src.data[si + 2], a);
      }
    }
  }
}

// Crisp pixel outline around any non-transparent pixels (4-connected or 8-connected)
function addOutline(img, color, diagonal = false, alphaThresh = 128) {
  const out = cloneCanvas(img);
  const [cr, cg, cb, ca = 255] = color;
  const dirs = diagonal
    ? [[-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [1, -1], [-1, 1], [1, 1]]
    : [[-1, 0], [1, 0], [0, -1], [0, 1]];
  for (let y = 0; y < img.h; y++) {
    for (let x = 0; x < img.w; x++) {
      const idx = (y * img.w + x) * 4;
      if (img.data[idx + 3] >= alphaThresh) continue;
      let hit = false;
      for (const [ox, oy] of dirs) {
        const nx = x + ox, ny = y + oy;
        if (nx >= 0 && ny >= 0 && nx < img.w && ny < img.h) {
          if (img.data[(ny * img.w + nx) * 4 + 3] >= alphaThresh) {
            hit = true;
            break;
          }
        }
      }
      if (hit) {
        out.data[idx] = cr;
        out.data[idx + 1] = cg;
        out.data[idx + 2] = cb;
        out.data[idx + 3] = ca;
      }
    }
  }
  return out;
}

// Clean stray connected-component artifacts & crisp up semi-transparent halo edges on pose sprites
function cleanDragonSprite(rawImg) {
  const { w, h, data } = rawImg;
  const clean = createCanvas(w, h);

  // Step 1: alpha threshold + remove dark/washed edge fringing + slight crystal contrast boost
  const mask = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) {
    const a = data[i * 4 + 3];
    if (a >= 120) {
      mask[i] = 1;
    }
  }

  // Step 2: 8-connected component labeling to remove cropped edge-bleed debris from original sheet
  const compId = new Int32Array(w * h);
  const compStats = [];
  let nextId = 1;
  const qx = new Int32Array(w * h);
  const qy = new Int32Array(w * h);

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const idx = y * w + x;
      if (!mask[idx] || compId[idx]) continue;
      const id = nextId++;
      let head = 0, tail = 0;
      qx[tail] = x; qy[tail] = y; tail++;
      compId[idx] = id;
      let count = 0, minX = x, maxX = x, minY = y, maxY = y;
      while (head < tail) {
        const cx = qx[head], cy = qy[head]; head++;
        count++;
        if (cx < minX) minX = cx; if (cx > maxX) maxX = cx;
        if (cy < minY) minY = cy; if (cy > maxY) maxY = cy;
        for (let oy = -1; oy <= 1; oy++) {
          for (let ox = -1; ox <= 1; ox++) {
            if (!ox && !oy) continue;
            const nx = cx + ox, ny = cy + oy;
            if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
            const ni = ny * w + nx;
            if (mask[ni] && !compId[ni]) {
              compId[ni] = id;
              qx[tail] = nx; qy[tail] = ny; tail++;
            }
          }
        }
      }
      compStats.push({ id, count, minX, maxX, minY, maxY });
    }
  }

  // Keep main body (largest component) + meaningful floating crystal props (not tiny edge-bleed slivers on x<=2 or x>=w-2)
  compStats.sort((a, b) => b.count - a.count);
  const keepSet = new Set();
  if (compStats.length > 0) {
    keepSet.add(compStats[0].id);
    for (let k = 1; k < compStats.length; k++) {
      const c = compStats[k];
      const touchesLeftEdge = c.minX <= 1 && c.maxX <= 3;
      const touchesRightEdge = c.maxX >= w - 2 && c.minX >= w - 4;
      const isBottomTextDebris = c.minY >= h - 8 && c.count <= 60;
      if (touchesLeftEdge || touchesRightEdge || isBottomTextDebris) continue;
      if (c.count >= 12) keepSet.add(c.id);
    }
  }

  // Step 3: Copy kept pixels with crispened colors (slight saturation & contrast boost for pixel art punch)
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const idx = y * w + x;
      if (!keepSet.has(compId[idx])) continue;
      const o = idx * 4;
      let r = data[o], g = data[o + 1], b = data[o + 2], a = data[o + 3];
      // Slight contrast & lavender-crystal vibrance boost
      const lum = 0.299 * r + 0.587 * g + 0.114 * b;
      const satBoost = 1.18;
      r = lum + (r - lum) * satBoost;
      g = lum + (g - lum) * satBoost;
      b = lum + (b - lum) * satBoost;
      // Gentle S-curve contrast around midpoint 145 to keep whites bright and darks crisp
      r = 145 + (r - 145) * 1.10;
      g = 145 + (g - 145) * 1.10;
      b = 145 + (b - 145) * 1.10;
      // If semi-transparent edge pixel, slightly deepen toward dark violet so it blends sharply with outline
      if (a < 210) {
        const t = (a - 120) / 90; // 0..1
        r = r * (0.65 + 0.35 * t);
        g = g * (0.60 + 0.40 * t);
        b = b * (0.72 + 0.28 * t);
      }
      clean.data[o] = clamp(Math.round(r), 0, 255);
      clean.data[o + 1] = clamp(Math.round(g), 0, 255);
      clean.data[o + 2] = clamp(Math.round(b), 0, 255);
      clean.data[o + 3] = 255;
    }
  }

  // Trim tight bounding box
  let minX = w, minY = h, maxX = -1, maxY = -1;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (clean.data[(y * w + x) * 4 + 3] > 0) {
        if (x < minX) minX = x; if (x > maxX) maxX = x;
        if (y < minY) minY = y; if (y > maxY) maxY = y;
      }
    }
  }
  const cw = Math.max(1, maxX - minX + 1);
  const ch = Math.max(1, maxY - minY + 1);
  const cropped = createCanvas(cw, ch);
  for (let y = 0; y < ch; y++) {
    for (let x = 0; x < cw; x++) {
      const si = ((minY + y) * w + (minX + x)) * 4;
      const di = (y * cw + x) * 4;
      cropped.data[di] = clean.data[si];
      cropped.data[di + 1] = clean.data[si + 1];
      cropped.data[di + 2] = clean.data[si + 2];
      cropped.data[di + 3] = clean.data[si + 3];
    }
  }
  return cropped;
}

// High-quality area/bilinear scale with hard pixel alpha threshold (great for scaling pixel art cleanly)
function scaleCrisp(src, tw, th, alphaThresh = 128) {
  const dst = createCanvas(tw, th);
  const sx = src.w / tw;
  const sy = src.h / th;
  for (let y = 0; y < th; y++) {
    const y0 = y * sy;
    const y1 = (y + 1) * sy;
    const iy0 = Math.floor(y0);
    const iy1 = Math.min(src.h - 1, Math.floor(y1 - 1e-6));
    for (let x = 0; x < tw; x++) {
      const x0 = x * sx;
      const x1 = (x + 1) * sx;
      const ix0 = Math.floor(x0);
      const ix1 = Math.min(src.w - 1, Math.floor(x1 - 1e-6));
      let rSum = 0, gSum = 0, bSum = 0, aSum = 0, wSum = 0;
      for (let yy = iy0; yy <= iy1; yy++) {
        const wy = Math.min(yy + 1, y1) - Math.max(yy, y0);
        for (let xx = ix0; xx <= ix1; xx++) {
          const wx = Math.min(xx + 1, x1) - Math.max(xx, x0);
          const wt = wx * wy;
          const si = (yy * src.w + xx) * 4;
          const a = src.data[si + 3] / 255;
          rSum += src.data[si] * a * wt;
          gSum += src.data[si + 1] * a * wt;
          bSum += src.data[si + 2] * a * wt;
          aSum += a * wt;
          wSum += wt;
        }
      }
      if (wSum > 0 && (aSum / wSum) * 255 >= alphaThresh) {
        const di = (y * tw + x) * 4;
        dst.data[di] = clamp(Math.round(rSum / aSum), 0, 255);
        dst.data[di + 1] = clamp(Math.round(gSum / aSum), 0, 255);
        dst.data[di + 2] = clamp(Math.round(bSum / aSum), 0, 255);
        dst.data[di + 3] = 255;
      }
    }
  }
  return dst;
}

// Gentle squash/stretch or micro-sway for organic 8-frame pixel breathing animation
function warpDragonFrame(sprite, dyFloat = 0, squashY = 1.0, tiltTopPx = 0) {
  const pad = 4;
  const out = createCanvas(sprite.w + pad * 2, sprite.h + pad * 2);
  const cx = sprite.w / 2;
  const bot = sprite.h - 1;
  for (let y = 0; y < out.h; y++) {
    for (let x = 0; x < out.w; x++) {
      // Map destination (x - pad, y - pad - dyFloat) back to source
      const ly = (y - pad - dyFloat);
      // Anchor squash at bottom of feet
      const sy = bot - (bot - ly) / squashY;
      // Subtle head/hair sway proportional to height above feet
      const hFrac = clamp((bot - sy) / Math.max(1, sprite.h), 0, 1);
      const sx = (x - pad) - tiltTopPx * hFrac * hFrac;
      const ix = Math.round(sx);
      const iy = Math.round(sy);
      if (ix >= 0 && iy >= 0 && ix < sprite.w && iy < sprite.h) {
        const si = (iy * sprite.w + ix) * 4;
        if (sprite.data[si + 3] > 0) {
          const di = (y * out.w + x) * 4;
          out.data[di] = sprite.data[si];
          out.data[di + 1] = sprite.data[si + 1];
          out.data[di + 2] = sprite.data[si + 2];
          out.data[di + 3] = sprite.data[si + 3];
        }
      }
    }
  }
  return { img: out, pad };
}

module.exports = {
  createCanvas,
  cloneCanvas,
  clamp,
  setPx,
  getPx,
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
};
