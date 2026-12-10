'use strict';

// Pure-Node Animated GIF89a encoder with Median-Cut 256-color Global Color Table & LZW compression
function buildPalette(frames) {
  // Collect weighted unique 5-bit quantized RGB buckets across frames (stride 2 on large frames for speed)
  const counts = new Map();
  const w = frames[0].w, h = frames[0].h;
  const step = (w * h > 400000) ? 2 : 1;

  for (let fi = 0; fi < frames.length; fi++) {
    const d = frames[fi].data;
    // Always sample frame 0 at full density, subsequent frames with step
    const s = fi === 0 ? 1 : step;
    for (let y = 0; y < h; y += s) {
      for (let x = 0; x < w; x += s) {
        const i = (y * w + x) * 4;
        const r = d[i], g = d[i + 1], b = d[i + 2];
        const key = ((r >> 3) << 10) | ((g >> 3) << 5) | (b >> 3);
        let entry = counts.get(key);
        if (!entry) {
          entry = { rSum: 0, gSum: 0, bSum: 0, n: 0 };
          counts.set(key, entry);
        }
        entry.rSum += r;
        entry.gSum += g;
        entry.bSum += b;
        entry.n++;
      }
    }
  }

  const colors = [];
  for (const e of counts.values()) {
    colors.push({
      r: Math.round(e.rSum / e.n),
      g: Math.round(e.gSum / e.n),
      b: Math.round(e.bSum / e.n),
      n: e.n,
    });
  }

  function makeBox(items) {
    let rMin = 255, rMax = 0, gMin = 255, gMax = 0, bMin = 255, bMax = 0, total = 0;
    for (const c of items) {
      if (c.r < rMin) rMin = c.r; if (c.r > rMax) rMax = c.r;
      if (c.g < gMin) gMin = c.g; if (c.g > gMax) gMax = c.g;
      if (c.b < bMin) bMin = c.b; if (c.b > bMax) bMax = c.b;
      total += c.n;
    }
    const rSpan = rMax - rMin, gSpan = gMax - gMin, bSpan = bMax - bMin;
    const maxSpan = Math.max(rSpan, gSpan, bSpan);
    return { items, rSpan, gSpan, bSpan, maxSpan, total };
  }

  const boxes = [makeBox(colors)];
  while (boxes.length < 256) {
    let bestIdx = -1, bestScore = -1;
    for (let i = 0; i < boxes.length; i++) {
      const b = boxes[i];
      if (b.items.length < 2 || b.maxSpan === 0) continue;
      const score = b.maxSpan * Math.sqrt(b.total);
      if (score > bestScore) { bestScore = score; bestIdx = i; }
    }
    if (bestIdx === -1) break;
    const box = boxes.splice(bestIdx, 1)[0];
    const ch = (box.rSpan >= box.gSpan && box.rSpan >= box.bSpan) ? 'r'
      : (box.gSpan >= box.bSpan ? 'g' : 'b');
    box.items.sort((a, b) => a[ch] - b[ch]);
    let acc = 0, split = 1;
    const half = box.total / 2;
    for (let i = 0; i < box.items.length - 1; i++) {
      acc += box.items[i].n;
      if (acc >= half) { split = i + 1; break; }
    }
    boxes.push(makeBox(box.items.slice(0, split)));
    boxes.push(makeBox(box.items.slice(split)));
  }

  const palette = new Uint8Array(256 * 3);
  const palColors = [];
  for (let i = 0; i < boxes.length && i < 256; i++) {
    let rSum = 0, gSum = 0, bSum = 0, nSum = 0;
    for (const c of boxes[i].items) {
      rSum += c.r * c.n; gSum += c.g * c.n; bSum += c.b * c.n; nSum += c.n;
    }
    const r = Math.round(rSum / nSum);
    const g = Math.round(gSum / nSum);
    const b = Math.round(bSum / nSum);
    palette[i * 3] = r;
    palette[i * 3 + 1] = g;
    palette[i * 3 + 2] = b;
    palColors.push([r, g, b]);
  }
  return { palette, palColors };
}

function quantizeFrame(frame, palColors, cache) {
  const { w, h, data } = frame;
  const idxBuf = new Uint8Array(w * h);
  const nPal = palColors.length;
  for (let p = 0; p < w * h; p++) {
    const o = p * 4;
    const r = data[o], g = data[o + 1], b = data[o + 2];
    const key = ((r >> 2) << 12) | ((g >> 2) << 6) | (b >> 2);
    let idx = cache.get(key);
    if (idx === undefined) {
      let best = 0, bestD = 1e12;
      for (let i = 0; i < nPal; i++) {
        const dr = r - palColors[i][0];
        const dg = g - palColors[i][1];
        const db = b - palColors[i][2];
        const d = dr * dr * 2 + dg * dg * 4 + db * db;
        if (d < bestD) { bestD = d; best = i; if (d === 0) break; }
      }
      idx = best;
      cache.set(key, idx);
    }
    idxBuf[p] = idx;
  }
  return idxBuf;
}

function lzwEncode(indices, minCodeSize = 8) {
  const clearCode = 1 << minCodeSize;
  const eoiCode = clearCode + 1;
  const out = [];
  let bitBuf = 0;
  let bitCount = 0;

  function emit(code, width) {
    bitBuf |= (code << bitCount);
    bitCount += width;
    while (bitCount >= 8) {
      out.push(bitBuf & 0xff);
      bitBuf >>>= 8;
      bitCount -= 8;
    }
  }

  // Open-addressing hash table for fast LZW string dictionary
  const HASH_SIZE = 8192;
  const keys = new Int32Array(HASH_SIZE);
  const vals = new Int16Array(HASH_SIZE);

  function resetDict() {
    keys.fill(-1);
  }

  let codeSize = minCodeSize + 1;
  let nextCode = eoiCode + 1;
  resetDict();
  emit(clearCode, codeSize);

  let prefix = indices[0];
  for (let i = 1; i < indices.length; i++) {
    const k = indices[i];
    const key = (prefix << 8) | k;
    let h = ((key * 2654435761) >>> 19) & (HASH_SIZE - 1);
    let found = -1;
    while (keys[h] !== -1) {
      if (keys[h] === key) { found = vals[h]; break; }
      h = (h + 1) & (HASH_SIZE - 1);
    }
    if (found !== -1) {
      prefix = found;
    } else {
      emit(prefix, codeSize);
      if (nextCode < 4096) {
        keys[h] = key;
        vals[h] = nextCode++;
        if (nextCode > (1 << codeSize) && codeSize < 12) {
          codeSize++;
        }
      } else {
        emit(clearCode, codeSize);
        resetDict();
        codeSize = minCodeSize + 1;
        nextCode = eoiCode + 1;
      }
      prefix = k;
    }
  }
  emit(prefix, codeSize);
  emit(eoiCode, codeSize);
  if (bitCount > 0) out.push(bitBuf & 0xff);

  // Pack into GIF sub-blocks (max 255 bytes each)
  const blocks = [Buffer.from([minCodeSize])];
  for (let pos = 0; pos < out.length; pos += 255) {
    const slice = out.slice(pos, Math.min(out.length, pos + 255));
    blocks.push(Buffer.from([slice.length]), Buffer.from(slice));
  }
  blocks.push(Buffer.from([0]));
  return Buffer.concat(blocks);
}

function encodeAnimatedGif(frames, delayCs = 14) {
  const w = frames[0].w, h = frames[0].h;
  const { palette, palColors } = buildPalette(frames);
  const cache = new Map();

  const chunks = [];
  // Header + Logical Screen Descriptor (Global Color Table 256 colors)
  const lsd = Buffer.alloc(13);
  lsd.write('GIF89a', 0, 6, 'ascii');
  lsd.writeUInt16LE(w, 6);
  lsd.writeUInt16LE(h, 8);
  lsd[10] = 0xf7; // GCT flag=1, color res=7, sort=0, size=7 (256 colors)
  lsd[11] = 0;
  lsd[12] = 0;
  chunks.push(lsd, Buffer.from(palette));

  // NETSCAPE2.0 looping application extension (infinite loop)
  chunks.push(Buffer.from([
    0x21, 0xff, 0x0b,
    0x4e, 0x45, 0x54, 0x53, 0x43, 0x41, 0x50, 0x45, 0x32, 0x2e, 0x30,
    0x03, 0x01, 0x00, 0x00, 0x00,
  ]));

  for (let fi = 0; fi < frames.length; fi++) {
    const idx = quantizeFrame(frames[fi], palColors, cache);
    // Graphic Control Extension
    const gce = Buffer.alloc(8);
    gce[0] = 0x21; gce[1] = 0xf9; gce[2] = 0x04;
    gce[3] = 0x04; // disposal=1 (do not dispose)
    gce.writeUInt16LE(delayCs, 4);
    gce[6] = 0; gce[7] = 0;
    chunks.push(gce);

    // Image Descriptor
    const desc = Buffer.alloc(10);
    desc[0] = 0x2c;
    desc.writeUInt16LE(0, 1);
    desc.writeUInt16LE(0, 3);
    desc.writeUInt16LE(w, 5);
    desc.writeUInt16LE(h, 7);
    desc[9] = 0x00; // use GCT
    chunks.push(desc);

    chunks.push(lzwEncode(idx, 8));
  }

  chunks.push(Buffer.from([0x3b])); // Trailer
  return Buffer.concat(chunks);
}

module.exports = { encodeAnimatedGif };
