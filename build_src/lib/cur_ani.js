'use strict';

// Encode a single RGBA canvas into a 32-bit BGRA Windows .cur (type=2) or .ico (type=1) buffer
function encodeCurOrIco(img, hotX, hotY, isIcon = false) {
  const { w, h, data } = img;
  if (w > 256 || h > 256) throw new Error('Cursor/Icon max size is 256');

  const bih = Buffer.alloc(40);
  bih.writeUInt32LE(40, 0);          // biSize
  bih.writeInt32LE(w, 4);            // biWidth
  bih.writeInt32LE(h * 2, 8);        // biHeight (XOR + AND)
  bih.writeUInt16LE(1, 12);          // biPlanes
  bih.writeUInt16LE(32, 14);         // biBitCount
  bih.writeUInt32LE(0, 16);          // biCompression (BI_RGB)
  const xorSize = w * h * 4;
  const andStride = Math.ceil(w / 32) * 4;
  const andSize = andStride * h;
  bih.writeUInt32LE(xorSize + andSize, 20); // biSizeImage

  // Bottom-up BGRA pixel data + 1-bpp AND mask
  const xorBuf = Buffer.alloc(xorSize);
  const andBuf = Buffer.alloc(andSize);

  for (let y = 0; y < h; y++) {
    const srcRow = h - 1 - y;
    for (let x = 0; x < w; x++) {
      const si = (srcRow * w + x) * 4;
      const di = (y * w + x) * 4;
      const r = data[si], g = data[si + 1], b = data[si + 2], a = data[si + 3];
      xorBuf[di] = b;
      xorBuf[di + 1] = g;
      xorBuf[di + 2] = r;
      xorBuf[di + 3] = a;
      if (a < 128) {
        andBuf[y * andStride + (x >> 3)] |= (0x80 >> (x & 7));
      }
    }
  }

  const dib = Buffer.concat([bih, xorBuf, andBuf]);

  // ICONDIR (6 bytes) + ICONDIRENTRY (16 bytes)
  const header = Buffer.alloc(22);
  header.writeUInt16LE(0, 0);                 // reserved
  header.writeUInt16LE(isIcon ? 1 : 2, 2);    // type: 1=ICO, 2=CUR
  header.writeUInt16LE(1, 4);                 // count
  header[6] = w === 256 ? 0 : w;
  header[7] = h === 256 ? 0 : h;
  header[8] = 0;                              // colorCount
  header[9] = 0;                              // reserved
  header.writeUInt16LE(isIcon ? 1 : hotX, 10); // planes / hotX
  header.writeUInt16LE(isIcon ? 32 : hotY, 12);// bitCount / hotY
  header.writeUInt32LE(dib.length, 14);       // bytesInRes
  header.writeUInt32LE(22, 18);               // imageOffset

  return Buffer.concat([header, dib]);
}

function makeRiffChunk(fourcc, data) {
  const pad = data.length % 2 === 1 ? Buffer.alloc(1) : Buffer.alloc(0);
  const head = Buffer.alloc(8);
  head.write(fourcc, 0, 4, 'ascii');
  head.writeUInt32LE(data.length, 4);
  return Buffer.concat([head, data, pad]);
}

function makeRiffList(listType, chunks) {
  const typeBuf = Buffer.from(listType, 'ascii');
  const body = Buffer.concat([typeBuf, ...chunks]);
  return makeRiffChunk('LIST', body);
}

// Encode multi-frame RGBA array into Windows RIFF/ACON .ani buffer
function encodeAni(frames, hotX, hotY, msPerFrame, title = 'DragonCrystal Cursor', author = 'DragonCrystal Pixel Cursor Set') {
  // 1 jiffy = 1/60 sec ≈ 16.667ms; 8 jiffies = 133ms, 9 jiffies = 150ms
  const jiffies = Math.max(1, Math.round(msPerFrame / (1000 / 60)));

  const inam = makeRiffChunk('INAM', Buffer.from(title + '\0', 'ascii'));
  const iart = makeRiffChunk('IART', Buffer.from(author + '\0', 'ascii'));
  const infoList = makeRiffList('INFO', [inam, iart]);

  const anihData = Buffer.alloc(36);
  anihData.writeUInt32LE(36, 0);            // cbSize
  anihData.writeUInt32LE(frames.length, 4); // nFrames
  anihData.writeUInt32LE(frames.length, 8); // nSteps
  anihData.writeUInt32LE(0, 12);            // cx (0 = use embedded icon size)
  anihData.writeUInt32LE(0, 16);            // cy
  anihData.writeUInt32LE(0, 20);            // cBitCount
  anihData.writeUInt32LE(0, 24);            // cPlanes
  anihData.writeUInt32LE(jiffies, 28);      // iDispRate (jiffies)
  anihData.writeUInt32LE(1, 32);            // fl = AF_ICON (1)
  const anih = makeRiffChunk('anih', anihData);

  const iconChunks = frames.map((f) => {
    const curBuf = encodeCurOrIco(f, hotX, hotY, false);
    return makeRiffChunk('icon', curBuf);
  });
  const framList = makeRiffList('fram', iconChunks);

  const aconType = Buffer.from('ACON', 'ascii');
  const body = Buffer.concat([aconType, infoList, anih, framList]);
  return makeRiffChunk('RIFF', body);
}

// Encode multi-size .ico (e.g. 64, 48, 32, 16) for installer executable icon
function encodeMultiIco(images) {
  const dibs = images.map((img) => {
    const cur = encodeCurOrIco(img, 0, 0, true);
    return { w: img.w, h: img.h, dib: cur.subarray(22) };
  });
  const header = Buffer.alloc(6 + dibs.length * 16);
  header.writeUInt16LE(0, 0);
  header.writeUInt16LE(1, 2); // ICO
  header.writeUInt16LE(dibs.length, 4);
  let offset = header.length;
  for (let i = 0; i < dibs.length; i++) {
    const e = 6 + i * 16;
    header[e] = dibs[i].w === 256 ? 0 : dibs[i].w;
    header[e + 1] = dibs[i].h === 256 ? 0 : dibs[i].h;
    header[e + 2] = 0;
    header[e + 3] = 0;
    header.writeUInt16LE(1, e + 4);
    header.writeUInt16LE(32, e + 6);
    header.writeUInt32LE(dibs[i].dib.length, e + 8);
    header.writeUInt32LE(offset, e + 12);
    offset += dibs[i].dib.length;
  }
  return Buffer.concat([header, ...dibs.map((d) => d.dib)]);
}

module.exports = { encodeCurOrIco, encodeAni, encodeMultiIco };
