'use strict';

const fs = require('fs');
const path = require('path');
const { readPng } = require('./lib/png');
const { cloneCanvas, fillRect } = require('./lib/draw');
const { encodeAnimatedGif } = require('./lib/gif');

const RELEASE_ROOT = path.resolve(__dirname, '..');
const OUT_DIR = path.join(RELEASE_ROOT, 'build_src', 'out');

// Must match render_preview_bg.ps1 layout constants
const COLS = 6;
const CARD_W = 156;
const CARD_H = 172;
const GAP_X = 14;
const GAP_Y = 14;
const MARGIN_X = 18;
const START_Y = 82;
const WELL_SIZE = 128;

function compositeGif(templatePath, manifest, frames64, outGifPath) {
  const bg = readPng(templatePath);
  const gifFrames = [];

  for (let f = 0; f < 8; f++) {
    const canvas = cloneCanvas(bg);
    for (let i = 0; i < manifest.length; i++) {
      const c = manifest[i];
      const col = i % COLS;
      const row = Math.floor(i / COLS);
      const cx = MARGIN_X + col * (CARD_W + GAP_X);
      const cy = START_Y + row * (CARD_H + GAP_Y);
      const wx = cx + Math.floor((CARD_W - WELL_SIZE) / 2);
      const wy = cy + 8;

      const img = frames64[c.id][f];
      // Nearest-neighbor 2x blit (64x64 -> 128x128)
      for (let y = 0; y < 64; y++) {
        for (let x = 0; x < 64; x++) {
          const si = (y * 64 + x) * 4;
          const a = img.data[si + 3];
          if (a > 0) {
            fillRect(canvas, wx + x * 2, wy + y * 2, 2, 2, [
              img.data[si], img.data[si + 1], img.data[si + 2], a,
            ]);
          }
        }
      }
    }
    gifFrames.push(canvas);
  }

  const gifBuf = encodeAnimatedGif(gifFrames, 14); // 140ms per frame
  fs.writeFileSync(outGifPath, gifBuf);
  console.log('Wrote GIF:', outGifPath, `(${(gifBuf.length / 1024).toFixed(1)} KB)`);
}

function buildHtmlPlayground(manifest) {
  const framesJson = {};
  const cursorsBySize = { 64: {}, 48: {}, 32: {} };

  for (const c of manifest) {
    framesJson[c.id] = [];
    for (let f = 0; f < 8; f++) {
      const p = path.join(OUT_DIR, 'frames64', c.id, `f${f}.png`);
      framesJson[c.id].push('data:image/png;base64,' + fs.readFileSync(p).toString('base64'));
    }
    for (const sz of [64, 48, 32]) {
      const cp = path.join(RELEASE_ROOT, 'Windows_单档备用', `${sz}x${sz}`, `${c.id}.cur`);
      cursorsBySize[sz][c.id] = 'data:image/x-icon;base64,' + fs.readFileSync(cp).toString('base64');
    }
  }

  const htmlManifest = manifest.map((c) => ({
    id: c.id,
    num: c.num,
    cn: c.cn,
    en: c.en,
    hotX: c.hotX,
    hotY: c.hotY,
    ms: c.ms,
  }));

  const html = `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>✦ GPT 娘（白紫水晶龙娘）· 18 枚动态像素鼠标光标实测台</title>
<style>
  :root { --bg: #110e24; --card: #1b1736; --border: #3d356e; --text: #f4f1ff; --sub: #b0a8db; --accent: #b698ff; }
  * { box-sizing: border-box; }
  body { margin: 0; font-family: "Segoe UI", "Microsoft YaHei", sans-serif; background: radial-gradient(circle at top, #272056, #0d0b1d 70%); color: var(--text); min-height: 100vh; padding: 24px; }
  .wrap { max-width: 1260px; margin: 0 auto; }
  header { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 14px; margin-bottom: 20px; }
  h1 { margin: 0; font-size: 24px; background: linear-gradient(90deg, #c6eeff, #d4bcff, #f8b8ff); -webkit-background-clip: text; -webkit-text-fill-color: transparent; }
  .subtitle { color: var(--sub); font-size: 13px; margin-top: 4px; }
  .controls { display: flex; gap: 8px; flex-wrap: wrap; }
  button { background: #26214c; color: #f4f1ff; border: 1px solid #4e458e; border-radius: 8px; padding: 8px 13px; cursor: pointer; font-size: 13px; transition: .15s; }
  button:hover, button.active { background: #7355d4; border-color: #d2c2ff; }
  .layout { display: grid; grid-template-columns: 1fr 324px; gap: 18px; align-items: start; }
  @media (max-width: 980px) { .layout { grid-template-columns: 1fr; } }
  .grid { display: grid; grid-template-columns: repeat(6, 1fr); gap: 10px; }
  @media (max-width: 1140px) { .grid { grid-template-columns: repeat(3, 1fr); } }
  .card { background: var(--card); border: 1px solid var(--border); border-radius: 12px; padding: 10px 8px; text-align: center; cursor: pointer; transition: .15s; position: relative; }
  .card:hover, .card.selected { border-color: #b8e8ff; box-shadow: 0 0 0 1px #b8e8ff55, 0 8px 20px rgba(0,0,0,.38); transform: translateY(-1px); }
  .well { width: 128px; height: 128px; margin: 0 auto 8px; border-radius: 9px; overflow: hidden; border: 1px solid #443c7a; position: relative; display: flex; align-items: center; justify-content: center; }
  .well.bg-split { background: linear-gradient(90deg, #f5f6fa 50%, #191c2a 50%); }
  .well.bg-light { background: #f5f6fa; }
  .well.bg-dark  { background: #191c2a; }
  .well.bg-check { background: repeating-conic-gradient(#cfd4e2 0% 25%, #eceef5 0% 50%) 50% / 14px 14px; }
  .well canvas { image-rendering: pixelated; width: 128px; height: 128px; }
  .cn { font-size: 13px; font-weight: 700; color: #f5f2ff; }
  .en { font-size: 11px; color: var(--sub); margin-top: 2px; }
  .hot-dot { position: absolute; width: 10px; height: 10px; border: 2px solid #ff3e84; border-radius: 50%; transform: translate(-50%, -50%); pointer-events: none; display: none; box-shadow: 0 0 0 1px rgba(255,255,255,.7); }
  .show-hot .hot-dot { display: block; }
  .inspector { background: var(--card); border: 1px solid var(--border); border-radius: 14px; padding: 16px; position: sticky; top: 20px; }
  .insp-title { font-size: 17px; font-weight: 700; margin-bottom: 4px; }
  .insp-meta { font-size: 12px; color: var(--sub); margin-bottom: 12px; }
  .insp-stage { width: 212px; height: 212px; margin: 0 auto 14px; border-radius: 12px; border: 1px solid #4f468c; position: relative; display: flex; align-items: center; justify-content: center; overflow: hidden; }
  .insp-stage canvas { image-rendering: pixelated; }
  .size-row { display: flex; gap: 6px; justify-content: center; margin-bottom: 12px; }
  .size-row button { padding: 5px 10px; font-size: 12px; }
  .live-box { border-radius: 10px; padding: 16px 10px; text-align: center; font-size: 13px; border: 1px dashed #6b61b8; margin-bottom: 10px; user-select: none; }
  .live-light { background: #f5f6fa; color: #22253a; }
  .live-dark  { background: #191c2a; color: #e6e8ff; }
  .footer { margin-top: 18px; text-align: center; font-size: 12px; color: #918ac0; }
</style>
</head>
<body>
<div class="wrap">
  <header>
    <div>
      <h1>✦ GPT 娘（白紫水晶龙娘）· 18 枚动态像素鼠标光标实测台</h1>
      <div class="subtitle">64×64 / 48×48 / 32×32 三档锐利像素 · 全套 18 枚 8 帧原生动画 · Windows 一键安装器 + 独立 .ani/.cur/.inf</div>
    </div>
    <div class="controls">
      <button class="active" onclick="setBg('bg-split', this)">浅/深对半</button>
      <button onclick="setBg('bg-light', this)">纯浅色桌面</button>
      <button onclick="setBg('bg-dark', this)">纯深色桌面</button>
      <button onclick="setBg('bg-check', this)">透明棋盘</button>
      <button onclick="toggleHot(this)">热点十字</button>
    </div>
  </header>

  <div class="layout">
    <div class="grid" id="grid"></div>
    <aside class="inspector">
      <div class="insp-title" id="inspTitle">01 常规选择</div>
      <div class="insp-meta" id="inspMeta">01_normal · Hotspot (2, 3) · 140ms/帧</div>
      <div class="insp-stage well bg-split" id="inspStage">
        <canvas id="inspCanvas" width="192" height="192"></canvas>
        <div class="hot-dot" id="inspHot"></div>
      </div>
      <div class="size-row">
        <button onclick="setLiveSize(64, this)">实测 64px</button>
        <button class="active" onclick="setLiveSize(48, this)">实测 48px</button>
        <button onclick="setLiveSize(32, this)">实测 32px</button>
      </div>
      <div class="live-box live-light" id="liveLight">浅色桌面实测区（移入体验真实指针）</div>
      <div class="live-box live-dark" id="liveDark">深色桌面实测区（移入体验真实指针）</div>
      <div style="font-size:12px;color:#a59ed2;line-height:1.55;">
        点击左侧任意光标卡片可切换右侧 3× 检视与实时鼠标悬停体验；支持实时切换 <code>64px / 48px / 32px</code> 三档尺寸测试真实手感。
      </div>
    </aside>
  </div>
  <div class="footer">GPT 娘（白紫水晶龙娘）动态像素光标 Windows 发布版 · 设计架构与实测台参考致谢原作 <a href="https://github.com/Byumo/Gemini-Pixel-Cursors" target="_blank" style="color:#b8e8ff;">Byumo/Gemini-Pixel-Cursors</a> · 仅限个人非商业使用。</div>
</div>

<script>
const MANIFEST = ${JSON.stringify(htmlManifest)};
const FRAMES = ${JSON.stringify(framesJson)};
const CURSORS = ${JSON.stringify(cursorsBySize)};

let curBg = 'bg-split';
let showHot = false;
let selectedIdx = 0;
let liveSize = 48;
let frameIdx = 0;

const imgCache = {};
const cardCanvases = [];

for (const item of MANIFEST) {
  imgCache[item.id] = FRAMES[item.id].map(src => {
    const im = new Image();
    im.src = src;
    return im;
  });
}

const grid = document.getElementById('grid');
MANIFEST.forEach((item, idx) => {
  const card = document.createElement('div');
  card.className = 'card' + (idx === 0 ? ' selected' : '');
  card.onclick = () => selectCard(idx);

  const well = document.createElement('div');
  well.className = 'well ' + curBg;

  const cv = document.createElement('canvas');
  cv.width = 128;
  cv.height = 128;
  well.appendChild(cv);

  const dot = document.createElement('div');
  dot.className = 'hot-dot';
  dot.style.left = (item.hotX * 2) + 'px';
  dot.style.top = (item.hotY * 2) + 'px';
  well.appendChild(dot);

  const cn = document.createElement('div');
  cn.className = 'cn';
  cn.textContent = item.num + ' ' + item.cn;

  const en = document.createElement('div');
  en.className = 'en';
  en.textContent = item.en;

  card.appendChild(well);
  card.appendChild(cn);
  card.appendChild(en);
  grid.appendChild(card);
  cardCanvases.push({ cv, well, card });
});

function selectCard(idx) {
  selectedIdx = idx;
  cardCanvases.forEach((c, i) => c.card.classList.toggle('selected', i === idx));
  const item = MANIFEST[idx];
  document.getElementById('inspTitle').textContent = item.num + ' ' + item.cn;
  document.getElementById('inspMeta').textContent =
    item.id + ' · Hotspot (' + item.hotX + ', ' + item.hotY + ') · ' + item.ms + 'ms/帧';
  const inspHot = document.getElementById('inspHot');
  inspHot.style.left = (10 + item.hotX * 3) + 'px';
  inspHot.style.top = (10 + item.hotY * 3) + 'px';
  applyLiveCursor();
}

function applyLiveCursor() {
  const item = MANIFEST[selectedIdx];
  const hx = Math.min(liveSize - 1, Math.round(item.hotX * liveSize / 64));
  const hy = Math.min(liveSize - 1, Math.round(item.hotY * liveSize / 64));
  const cssVal = 'url("' + CURSORS[liveSize][item.id] + '") ' + hx + ' ' + hy + ', auto';
  document.getElementById('liveLight').style.cursor = cssVal;
  document.getElementById('liveDark').style.cursor = cssVal;
}

function setLiveSize(sz, btn) {
  liveSize = sz;
  document.querySelectorAll('.size-row button').forEach(b => b.classList.remove('active'));
  btn.classList.add('active');
  applyLiveCursor();
}

function setBg(cls, btn) {
  curBg = cls;
  document.querySelectorAll('.controls button').forEach(b => {
    if (b.textContent !== '热点十字') b.classList.remove('active');
  });
  btn.classList.add('active');
  document.querySelectorAll('.well').forEach(w => {
    w.classList.remove('bg-split', 'bg-light', 'bg-dark', 'bg-check');
    w.classList.add(cls);
  });
}

function toggleHot(btn) {
  showHot = !showHot;
  btn.classList.toggle('active', showHot);
  document.body.classList.toggle('show-hot', showHot);
}

const inspCtx = document.getElementById('inspCanvas').getContext('2d');
inspCtx.imageSmoothingEnabled = false;

function tick() {
  frameIdx = (frameIdx + 1) % 8;
  MANIFEST.forEach((item, idx) => {
    const im = imgCache[item.id][frameIdx];
    if (!im.complete) return;
    const ctx = cardCanvases[idx].cv.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, 128, 128);
    ctx.drawImage(im, 0, 0, 128, 128);
  });
  const selItem = MANIFEST[selectedIdx];
  const sim = imgCache[selItem.id][frameIdx];
  if (sim.complete) {
    inspCtx.clearRect(0, 0, 192, 192);
    inspCtx.drawImage(sim, 0, 0, 192, 192);
  }
}

selectCard(0);
setInterval(tick, 140);
setTimeout(tick, 50);
</script>
</body>
</html>
`;

  const outHtmlPath = path.join(RELEASE_ROOT, '浏览器实测页_live_cursor_playground.html');
  fs.writeFileSync(outHtmlPath, html, 'utf8');
  console.log('Wrote HTML Playground:', outHtmlPath, `(${(Buffer.byteLength(html) / 1024).toFixed(1)} KB)`);
}

function main() {
  const manifest = JSON.parse(fs.readFileSync(path.join(OUT_DIR, 'manifest.json'), 'utf8'));
  const frames64 = {};
  for (const c of manifest) {
    frames64[c.id] = [];
    for (let f = 0; f < 8; f++) {
      frames64[c.id].push(readPng(path.join(OUT_DIR, 'frames64', c.id, `f${f}.png`)));
    }
  }

  compositeGif(
    path.join(OUT_DIR, 'preview_bg_split.png'),
    manifest,
    frames64,
    path.join(RELEASE_ROOT, '效果预览_18枚动态.gif')
  );
  compositeGif(
    path.join(OUT_DIR, 'preview_bg_check.png'),
    manifest,
    frames64,
    path.join(RELEASE_ROOT, '效果预览_18枚动态_透明棋盘.gif')
  );
  buildHtmlPlayground(manifest);
}

main();
