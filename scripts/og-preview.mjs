// Renders the social preview card (docs/og-preview.png, 1200 x 630) with headless Chrome.
// Node stdlib only. Usage: node scripts/og-preview.mjs
// Env: CHROME_PATH points at a Chrome or Chromium binary when it is not in the default location.
// On macOS, keep the render off the foreground:
//   taskpolicy -c background nice -n 15 node scripts/og-preview.mjs
//
// The card markup below is served on 127.0.0.1, captured at 2x device scale and box filtered
// down to 1200 x 630, so the PNG depends only on this file, the installed fonts and the Chrome
// build. A throwaway Chrome profile in one temp folder is removed on exit, together with the
// local server, whether the run succeeds or fails.
//
// Chrome runs without its GPU process. On this card the GPU raster path flipped one pixel of
// the title by one gray level in 4 of 24 renders, while software rasterization gave the same
// bytes in 21 consecutive renders.

import { createServer } from 'node:http';
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { inflateSync, deflateSync } from 'node:zlib';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const OUTPUT = join(ROOT, 'docs', 'og-preview.png');
const WIDTH = 1200;
const HEIGHT = 630;
const SCALE = 2;

const CARD = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>Probe Logic preview card</title>
<style>
  html, body { margin: 0; width: 1200px; height: 630px; overflow: hidden; }
  body { background: #f6f1e6; color: #182521; font-family: "Avenir Next", Avenir, "Segoe UI", "Helvetica Neue", sans-serif; }
  .art { position: absolute; inset: 0; width: 1200px; height: 630px; font-family: "Avenir Next", Avenir, "Segoe UI", "Helvetica Neue", sans-serif; }
  .card { position: relative; box-sizing: border-box; width: 1200px; height: 630px; padding: 68px 72px 60px; display: flex; flex-direction: column; }
  h1 { margin: 0; font-size: 104px; line-height: 1.02; font-weight: 700; letter-spacing: -0.035em; }
  .lede { margin: 26px 0 0; max-width: 600px; font-size: 28px; line-height: 1.45; color: #182521; }
  .chips { display: flex; flex-wrap: wrap; gap: 12px; margin-top: 30px; max-width: 640px; }
  .chip { padding: 9px 18px; border: 1.5px solid #075d54; border-radius: 999px; color: #075d54; font-size: 19px; font-weight: 600; }
  .brand { display: flex; align-items: center; gap: 16px; margin-top: auto; }
  .brand svg { display: block; }
  .brand .name { font-size: 34px; font-weight: 700; letter-spacing: -0.02em; }
  .url { margin-left: auto; font: 500 22px ui-monospace, "SF Mono", Menlo, Consolas, monospace; color: #182521; }
  .mono { font-family: ui-monospace, "SF Mono", Menlo, Consolas, monospace; }
</style>
</head>
<body>
<svg class="art" viewBox="0 0 1200 630" aria-hidden="true">
  <rect x="728" y="84" width="88" height="88" rx="12" fill="#fbf8ef" stroke="#d9d0bc" stroke-width="2"/>
  <text class="mono" x="772" y="139" text-anchor="middle" font-size="30" font-weight="600" fill="#182521">00</text>
  <rect x="828" y="84" width="88" height="88" rx="12" fill="#fbf8ef" stroke="#d9d0bc" stroke-width="2"/>
  <text class="mono" x="872" y="139" text-anchor="middle" font-size="30" font-weight="600" fill="#182521">01</text>
  <rect x="928" y="84" width="88" height="88" rx="12" fill="#fbf8ef" stroke="#d9d0bc" stroke-width="2"/>
  <text class="mono" x="972" y="139" text-anchor="middle" font-size="30" font-weight="600" fill="#182521">10</text>
  <rect x="1028" y="84" width="88" height="88" rx="12" fill="#075d54"/>
  <text class="mono" x="1072" y="139" text-anchor="middle" font-size="30" font-weight="600" fill="#f6f1e6">11</text>
  <rect x="1014" y="178" width="116" height="26" rx="13" fill="#8b430e"/>
  <text x="1072" y="196" text-anchor="middle" font-size="14" font-weight="600" fill="#fbf8ef">recommended</text>
  <text class="mono" x="728" y="260" font-size="17" fill="#182521">8 candidate gates</text>
  <line x1="728" y1="292" x2="826" y2="292" stroke="#182521" stroke-width="4" stroke-linecap="round"/>
  <circle cx="832" cy="292" r="7" fill="#075d54"/>
  <line x1="832" y1="292" x2="918" y2="254" stroke="#182521" stroke-width="3" stroke-linecap="round"/>
  <line x1="832" y1="292" x2="918" y2="330" stroke="#182521" stroke-width="3" stroke-linecap="round"/>
  <text class="mono" x="922" y="240" text-anchor="end" font-size="16" fill="#182521">reads 0</text>
  <text class="mono" x="922" y="354" text-anchor="end" font-size="16" fill="#182521">reads 1</text>
  <rect x="930" y="232" width="10" height="44" rx="4" fill="#182521"/>
  <text class="mono" x="950" y="258" font-size="17" fill="#182521">4 gates</text>
  <rect x="930" y="308" width="10" height="44" rx="4" fill="#075d54"/>
  <text class="mono" x="950" y="334" font-size="17" fill="#182521">4 gates</text>
  <rect x="728" y="398" width="88" height="34" rx="8" fill="#fbf8ef" stroke="#d9d0bc" stroke-width="1.5"/>
  <text class="mono" x="772" y="421" text-anchor="middle" font-size="17" fill="#182521">AND</text>
  <rect x="828" y="398" width="88" height="34" rx="8" fill="#fbf8ef" stroke="#d9d0bc" stroke-width="1.5"/>
  <text class="mono" x="872" y="421" text-anchor="middle" font-size="17" fill="#182521">OR</text>
  <rect x="928" y="398" width="88" height="34" rx="8" fill="#fbf8ef" stroke="#d9d0bc" stroke-width="1.5"/>
  <text class="mono" x="972" y="421" text-anchor="middle" font-size="17" fill="#182521">XOR</text>
  <rect x="1028" y="398" width="88" height="34" rx="8" fill="#fbf8ef" stroke="#d9d0bc" stroke-width="1.5"/>
  <text class="mono" x="1072" y="421" text-anchor="middle" font-size="17" fill="#182521">NAND</text>
  <rect x="728" y="446" width="88" height="34" rx="8" fill="#fbf8ef" stroke="#d9d0bc" stroke-width="1.5"/>
  <text class="mono" x="772" y="469" text-anchor="middle" font-size="17" fill="#182521">NOR</text>
  <rect x="828" y="446" width="88" height="34" rx="8" fill="#fbf8ef" stroke="#d9d0bc" stroke-width="1.5"/>
  <text class="mono" x="872" y="469" text-anchor="middle" font-size="17" fill="#182521">XNOR</text>
  <rect x="928" y="446" width="88" height="34" rx="8" fill="#fbf8ef" stroke="#d9d0bc" stroke-width="1.5"/>
  <text class="mono" x="972" y="469" text-anchor="middle" font-size="17" fill="#182521">A</text>
  <rect x="1028" y="446" width="88" height="34" rx="8" fill="#fbf8ef" stroke="#d9d0bc" stroke-width="1.5"/>
  <text class="mono" x="1072" y="469" text-anchor="middle" font-size="17" fill="#182521">B</text>
</svg>
<main class="card">
  <h1>Probe Logic</h1>
  <p class="lede">Deduce a hidden two-input logic gate by choosing which input pairs to probe, with the split of the remaining gates shown first.</p>
  <div class="chips">
    <span class="chip">Eight candidate gates</span>
    <span class="chip">Recommended probe</span>
    <span class="chip">Runs from disk</span>
  </div>
  <div class="brand">
    <svg viewBox="0 0 32 32" width="42" height="42" aria-hidden="true"><rect width="32" height="32" rx="7" fill="#075d54"/><circle cx="11" cy="16" r="4" fill="#f6f1e6"/><path d="M15 16h10" stroke="#f6f1e6" stroke-width="4" stroke-linecap="round"/></svg>
    <span class="name">Probe Logic</span>
    <span class="url">aariv.xyz/probe-logic</span>
  </div>
</main>
</body>
</html>`;

/* ---------- PNG codec (8 bit RGB and RGBA, no interlacing) ---------- */

const SIGNATURE = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
const CRC_TABLE = new Int32Array(256);
for (let n = 0; n < 256; n += 1) {
  let c = n;
  for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  CRC_TABLE[n] = c;
}
function crc32(buf) {
  let c = -1;
  for (let i = 0; i < buf.length; i += 1) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ -1) >>> 0;
}
function chunk(type, data) {
  const out = Buffer.alloc(12 + data.length);
  out.writeUInt32BE(data.length, 0);
  out.write(type, 4, 'ascii');
  data.copy(out, 8);
  out.writeUInt32BE(crc32(out.subarray(4, 8 + data.length)), 8 + data.length);
  return out;
}

function paeth(a, b, c) {
  const p = a + b - c;
  const pa = Math.abs(p - a);
  const pb = Math.abs(p - b);
  const pc = Math.abs(p - c);
  return pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
}

function decodePng(buf) {
  if (!buf.subarray(0, 8).equals(SIGNATURE)) throw new Error('not a PNG file');
  let width = 0;
  let height = 0;
  let channels = 0;
  const idat = [];
  for (let offset = 8; offset + 12 <= buf.length;) {
    const length = buf.readUInt32BE(offset);
    const type = buf.toString('ascii', offset + 4, offset + 8);
    const data = buf.subarray(offset + 8, offset + 8 + length);
    if (crc32(buf.subarray(offset + 4, offset + 8 + length)) !== buf.readUInt32BE(offset + 8 + length)) {
      throw new Error(`corrupt ${type} chunk`);
    }
    if (type === 'IHDR') {
      width = data.readUInt32BE(0);
      height = data.readUInt32BE(4);
      const depth = data[8];
      const colorType = data[9];
      if (depth !== 8 || (colorType !== 2 && colorType !== 6)) throw new Error(`unsupported PNG format: depth ${depth}, type ${colorType}`);
      if (data[10] !== 0 || data[11] !== 0 || data[12] !== 0) throw new Error('unsupported PNG compression, filter or interlace');
      channels = colorType === 2 ? 3 : 4;
    } else if (type === 'IDAT') {
      idat.push(data);
    } else if (type === 'IEND') {
      break;
    }
    offset += 12 + length;
  }
  const raw = inflateSync(Buffer.concat(idat));
  const stride = width * channels;
  const pixels = Buffer.alloc(height * stride);
  let pos = 0;
  for (let y = 0; y < height; y += 1) {
    const filter = raw[pos];
    pos += 1;
    const row = pixels.subarray(y * stride, (y + 1) * stride);
    const prior = y ? pixels.subarray((y - 1) * stride, y * stride) : null;
    raw.copy(row, 0, pos, pos + stride);
    pos += stride;
    for (let x = 0; x < stride; x += 1) {
      const left = x >= channels ? row[x - channels] : 0;
      const up = prior ? prior[x] : 0;
      const corner = prior && x >= channels ? prior[x - channels] : 0;
      if (filter === 1) row[x] = (row[x] + left) & 0xff;
      else if (filter === 2) row[x] = (row[x] + up) & 0xff;
      else if (filter === 3) row[x] = (row[x] + ((left + up) >> 1)) & 0xff;
      else if (filter === 4) row[x] = (row[x] + paeth(left, up, corner)) & 0xff;
      else if (filter !== 0) throw new Error(`unsupported PNG filter ${filter}`);
    }
  }
  return { width, height, channels, pixels };
}

function encodePng({ width, height, channels, pixels }) {
  const stride = width * channels;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y += 1) {
    raw[y * (stride + 1)] = 0;
    pixels.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride);
  }
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header[8] = 8;
  header[9] = channels === 3 ? 2 : 6;
  return Buffer.concat([
    SIGNATURE,
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

/* Averages each SCALE x SCALE block. Colors are weighted by alpha so transparent edges stay clean. */
function downsample(image) {
  const { channels, pixels } = image;
  const width = image.width / SCALE;
  const height = image.height / SCALE;
  const opaque = channels === 3 || !pixels.some((v, i) => i % 4 === 3 && v !== 255);
  const outChannels = opaque ? 3 : 4;
  const out = Buffer.alloc(width * height * outChannels);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      let r = 0;
      let g = 0;
      let b = 0;
      let a = 0;
      for (let dy = 0; dy < SCALE; dy += 1) {
        for (let dx = 0; dx < SCALE; dx += 1) {
          const i = ((y * SCALE + dy) * image.width + x * SCALE + dx) * channels;
          const alpha = channels === 4 ? pixels[i + 3] : 255;
          r += pixels[i] * alpha;
          g += pixels[i + 1] * alpha;
          b += pixels[i + 2] * alpha;
          a += alpha;
        }
      }
      const o = (y * width + x) * outChannels;
      out[o] = Math.round(r / a);
      out[o + 1] = Math.round(g / a);
      out[o + 2] = Math.round(b / a);
      if (outChannels === 4) out[o + 3] = Math.round(a / (SCALE * SCALE));
    }
  }
  return { width, height, channels: outChannels, pixels: out };
}

/* ---------- Capture ---------- */

function findChrome() {
  const candidates = [
    process.env.CHROME_PATH,
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/Applications/Chromium.app/Contents/MacOS/Chromium',
    '/usr/bin/google-chrome',
    '/usr/bin/google-chrome-stable',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
  ].filter(Boolean);
  const found = candidates.find((p) => existsSync(p));
  if (!found) throw new Error('Chrome not found; set CHROME_PATH to a Chrome or Chromium binary');
  return found;
}

function serveCard(html) {
  const body = Buffer.from(html, 'utf8');
  const server = createServer((req, res) => {
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'content-length': body.length });
    res.end(body);
  });
  return new Promise((resolvePromise, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => resolvePromise({ server, url: `http://127.0.0.1:${server.address().port}/` }));
  });
}

function capture(url, workDir) {
  const shot = join(workDir, 'capture.png');
  const args = [
    '--headless=new',
    '--disable-gpu',
    `--user-data-dir=${join(workDir, 'profile')}`,
    `--screenshot=${shot}`,
    `--window-size=${WIDTH},${HEIGHT}`,
    `--force-device-scale-factor=${SCALE}`,
    '--hide-scrollbars',
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-extensions',
    '--disable-sync',
    '--disable-background-networking',
    '--disable-component-update',
    '--metrics-recording-only',
    '--mute-audio',
    '--lang=en-US',
    '--virtual-time-budget=2000',
    '--run-all-compositor-stages-before-draw',
    url,
  ];
  return new Promise((resolvePromise, reject) => {
    const chrome = spawn(findChrome(), args, { stdio: 'ignore' });
    const timer = setTimeout(() => {
      chrome.kill('SIGKILL');
      reject(new Error('Chrome capture timed out'));
    }, 60000);
    chrome.once('error', (err) => {
      clearTimeout(timer);
      reject(err);
    });
    chrome.once('exit', (code) => {
      clearTimeout(timer);
      if (code === 0 && existsSync(shot)) resolvePromise(readFileSync(shot));
      else reject(new Error(`Chrome capture failed (exit ${code})`));
    });
  });
}

async function main() {
  const workDir = mkdtempSync(join(tmpdir(), 'og-preview-'));
  let handle = null;
  try {
    handle = await serveCard(CARD);
    const shot = await capture(handle.url, workDir);
    const image = decodePng(shot);
    if (image.width !== WIDTH * SCALE || image.height !== HEIGHT * SCALE) {
      throw new Error(`captured ${image.width}x${image.height}, expected ${WIDTH * SCALE}x${HEIGHT * SCALE}`);
    }
    const png = encodePng(downsample(image));
    mkdirSync(dirname(OUTPUT), { recursive: true });
    writeFileSync(OUTPUT, png);
    console.log(`${OUTPUT} ${WIDTH}x${HEIGHT} ${png.length} bytes sha256 ${createHash('sha256').update(png).digest('hex')}`);
  } finally {
    if (handle) {
      handle.server.closeAllConnections();
      await new Promise((done) => handle.server.close(done));
    }
    rmSync(workDir, { recursive: true, force: true });
  }
}

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => process.exit(130));
}

main().catch((err) => {
  console.error(err.message);
  process.exit(1);
});
