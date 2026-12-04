/**
 * Generates Android legacy launcher PNGs (API 24-25) and pre-Android-12 splash PNGs from the brand SVG
 * using a locally installed Chrome/Edge in headless mode (no npm dependency).
 * Usage: node scripts/gen-android-assets.mjs [path-to-chrome]
 * Adaptive icons (API 26+) and the Android 12+ splash icon are vector drawables in android/app/src/main/res.
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const res = path.join(root, 'android/app/src/main/res');
const candidates = [
  process.argv[2],
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  '/usr/bin/google-chrome',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
].filter(Boolean);
const chrome = candidates.find((p) => fs.existsSync(p));
if (!chrome) throw new Error('Chrome/Edge not found; pass its path as the first argument');

const NAVY = '#13233F';
const ORANGE = '#F26A1B';
const MARK = `
  <path d="M12.5 22.5 24 12.5l11.5 10" stroke="#FFFFFF" stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M16 20.2V33.5h16V20.2" stroke="#FFFFFF" stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round"/>
  <rect x="21.4" y="25.6" width="5.2" height="7.9" rx="1.2" fill="${ORANGE}"/>
  <path d="M11.8 26A19 6.5 0 1 0 36.2 26" stroke="${ORANGE}" stroke-width="3" stroke-linecap="round"/>
  <path d="M40.3 24.2 36.2 26l2.5 3.7" stroke="${ORANGE}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>`;
const font = pathToFileURL(path.join(root, 'node_modules/@fontsource-variable/manrope/files/manrope-latin-wght-normal.woff2')).href;

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'usta360-assets-'));

function shoot(html, w, h, out) {
  const file = path.join(tmp, `${w}x${h}.html`);
  fs.writeFileSync(file, `<!doctype html><html><head><style>
    @font-face{font-family:M;src:url('${font}') format('woff2');font-weight:200 800}
    html,body{margin:0;width:${w}px;height:${h}px;overflow:hidden;background:transparent}
  </style></head><body>${html}</body></html>`);
  execFileSync(chrome, [
    '--headless=new', '--disable-gpu', '--hide-scrollbars', '--force-device-scale-factor=1',
    '--default-background-color=00000000', `--window-size=${w},${h}`, `--screenshot=${out}`, pathToFileURL(file).href,
  ], { stdio: 'ignore' });
}

const iconHtml = (size, round) => `<svg width="${size}" height="${size}" viewBox="0 0 48 48" xmlns="http://www.w3.org/2000/svg" fill="none">
  ${round ? `<circle cx="24" cy="24" r="23" fill="${NAVY}"/>` : `<rect x="1" y="1" width="46" height="46" rx="10" fill="${NAVY}"/>`}
  <g transform="translate(6 5.6) scale(0.75)">${MARK}</g></svg>`;

const densities = { mdpi: 48, hdpi: 72, xhdpi: 96, xxhdpi: 144, xxxhdpi: 192 };
for (const [d, size] of Object.entries(densities)) {
  shoot(iconHtml(size, false), size, size, path.join(res, `mipmap-${d}/ic_launcher.png`));
  shoot(iconHtml(size, true), size, size, path.join(res, `mipmap-${d}/ic_launcher_round.png`));
  fs.rmSync(path.join(res, `mipmap-${d}/ic_launcher_foreground.png`), { force: true });
}

const splashHtml = (w, h) => {
  const s = Math.round(Math.min(w, h) * 0.3);
  return `<div style="width:${w}px;height:${h}px;background:${NAVY};display:flex;flex-direction:column;align-items:center;justify-content:center;gap:${Math.round(s * 0.12)}px">
    <svg width="${s}" height="${s}" viewBox="0 0 48 48" fill="none" xmlns="http://www.w3.org/2000/svg">${MARK}</svg>
    <div style="font-family:M;font-weight:800;letter-spacing:-0.03em;font-size:${Math.round(s * 0.3)}px;color:#fff">USTA<span style="color:${ORANGE}">360</span></div></div>`;
};
for (const dir of fs.readdirSync(res).filter((d) => d.startsWith('drawable'))) {
  const png = path.join(res, dir, 'splash.png');
  if (!fs.existsSync(png)) continue;
  const b = fs.readFileSync(png);
  const w = b.readUInt32BE(16);
  const h = b.readUInt32BE(20);
  shoot(splashHtml(w, h), w, h, png);
}
fs.rmSync(tmp, { recursive: true, force: true });
console.log('Android launcher + splash PNGs generated with', chrome);
