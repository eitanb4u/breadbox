// Renders the Breadbox ad (9:16, 1080 × 1920, ~20 s, silent, loops).
//
// The scene is one HTML page with a pure `window.render(t)` (no timers), so every
// frame is exact. Headless Chrome/Edge is driven over the DevTools protocol (no
// extra packages) and the frames are piped into ffmpeg.
//
//   node promo/make-video.mjs                    → docs/media/breadbox-ad.mp4 (+ preview GIF)
//   node promo/make-video.mjs --stills 0.5,3,7   → promo/build/still-*.png, no video
//
// Story: a box of parts in chaos, "bought another one" → Breadbox scans the board and
// says you already have 4 → +1 → your AI suggests a project from what's free → end card
// → back to the first frame.

import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { C, CAT, chatScreen, chip, esp32Photo, findBrowser, led, lucide, page, partsScreen, phone, rails } from './make-promo.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const BUILD = join(ROOT, 'promo', 'build');
const MEDIA = join(ROOT, 'docs', 'media');
const W = 540;
const H = 960;
const FPS = 30;
const DURATION = 20.2;

// ---------------------------------------------------------------------------
// Little illustrations for the opening "box of chaos"
// ---------------------------------------------------------------------------
const THINGS = [
  // ESP32 board
  `<svg width="92" height="48" viewBox="0 0 92 48"><rect width="92" height="48" rx="5" fill="#1B1B1D"/>${Array.from({ length: 9 }, (_, i) => `<circle cx="${10 + i * 9}" cy="5" r="2" fill="#C9A75A"/><circle cx="${10 + i * 9}" cy="43" r="2" fill="#C9A75A"/>`).join('')}<rect x="52" y="11" width="34" height="26" rx="2" fill="#D9D6CF"/><rect x="6" y="17" width="10" height="14" rx="2" fill="#B8BCC2"/></svg>`,
  // resistor
  `<svg width="86" height="22" viewBox="0 0 86 22"><path d="M0 11h86" stroke="#9AA0A6" stroke-width="3"/><rect x="24" y="3" width="38" height="16" rx="8" fill="#E3C08A"/><rect x="31" y="3" width="4" height="16" fill="#8A5A3C"/><rect x="39" y="3" width="4" height="16" fill="#2B2622"/><rect x="47" y="3" width="4" height="16" fill="#E8833A"/><rect x="55" y="3" width="3" height="16" fill="#C9A75A"/></svg>`,
  // OLED
  `<svg width="64" height="62" viewBox="0 0 64 62"><rect width="64" height="62" rx="5" fill="#2F6FD6"/><rect x="6" y="14" width="52" height="34" rx="2" fill="#101418"/><text x="32" y="36" text-anchor="middle" font-family="Fredoka" font-size="11" fill="#7FD3FF">12:30</text>${[0, 1, 2, 3].map((i) => `<circle cx="${17 + i * 10}" cy="6" r="2" fill="#C9A75A"/>`).join('')}</svg>`,
  // LED
  `<svg width="26" height="60" viewBox="0 0 26 60"><path d="M9 30v30M17 30v24" stroke="#9AA0A6" stroke-width="2.5"/><path d="M3 30V13a10 10 0 0 1 20 0v17z" fill="#D64541" opacity=".92"/><rect x="1" y="28" width="24" height="4" rx="1" fill="#B8362F"/></svg>`,
  // servo
  `<svg width="70" height="46" viewBox="0 0 70 46"><rect x="6" y="10" width="58" height="30" rx="4" fill="#2F6FD6"/><rect x="0" y="18" width="70" height="6" rx="2" fill="#2F6FD6"/><circle cx="22" cy="10" r="9" fill="#F6F1E6"/><rect x="14" y="2" width="30" height="7" rx="3.5" fill="#F6F1E6"/></svg>`,
  // jumper wire
  `<svg width="90" height="40" viewBox="0 0 90 40"><path d="M8 30C30 0 60 40 82 10" fill="none" stroke="#2E9E5B" stroke-width="5" stroke-linecap="round"/><rect x="0" y="26" width="14" height="9" rx="2" fill="#2B2622"/><rect x="76" y="5" width="14" height="9" rx="2" fill="#2B2622"/></svg>`,
  // DHT22
  `<svg width="44" height="58" viewBox="0 0 44 58"><rect width="44" height="46" rx="4" fill="#F4F4F0" stroke="#D8D4CC"/>${[0, 1, 2, 3, 4].map((r) => `<rect x="7" y="${6 + r * 7}" width="30" height="3" rx="1.5" fill="#C9C4BA"/>`).join('')}${[0, 1, 2, 3].map((i) => `<rect x="${9 + i * 8}" y="46" width="2.5" height="12" fill="#9AA0A6"/>`).join('')}</svg>`,
];

const box = () => `
  <svg width="300" height="230" viewBox="0 0 300 230" style="position:absolute;left:120px;top:0;overflow:visible">
    <path d="M30 70 L-10 20 L120 40 L150 70z" fill="#C9955A"/>
    <path d="M270 70 L310 20 L180 40 L150 70z" fill="#B9844B"/>
  </svg>`;
const boxFront = () => `
  <svg width="300" height="230" viewBox="0 0 300 230" style="position:absolute;left:120px;top:0;overflow:visible">
    <path d="M30 70h240l-14 150H44z" fill="#D9A566"/>
    <path d="M30 70h240l-6 26H36z" fill="#C9955A"/>
    <rect x="98" y="122" width="104" height="44" rx="6" fill="#F3E2C0" stroke="#B9844B" stroke-width="2"/>
    <text x="150" y="152" text-anchor="middle" font-family="Fredoka" font-weight="600" font-size="22" fill="#8A5A3C">PARTS??</text>
  </svg>`;

// ---------------------------------------------------------------------------
// Phone screens for the story
// ---------------------------------------------------------------------------
function scanScreen() {
  const field = (k, label, value) => `<div data-k="${k}" class="field"><span class="label">${label}</span><div class="input ell">${value}</div></div>`;
  return `<div class="col" style="padding-top:52px;height:100%">
    <div class="row" style="gap:12px;padding:0 20px 12px">
      <div class="iconbtn">${lucide('chevron-left', { size: 24 })}</div><span class="title">New part</span>
    </div>
    <div class="col" style="gap:14px;padding:0 20px;position:relative">
      <div data-k="photo" style="border-radius:16px;overflow:hidden;position:relative">${esp32Photo()}<div data-k="pflash" style="position:absolute;inset:0;background:#fff;opacity:0"></div></div>
      <div data-k="thinking" class="col" style="position:absolute;left:0;right:0;top:282px;align-items:center;gap:12px;padding-top:12px">
        <div class="row" style="gap:12px"><span data-k="l1">${led(C.ledGreen, 12)}</span><span data-k="l2">${led(C.ledAmber, 12)}</span><span data-k="l3">${led(C.ledRed, 12)}</span></div>
        <span class="bodyM" style="color:${C.inkSoft}">Reading the tiny print…</span>
      </div>
      <div data-k="ai" class="row" style="gap:8px">${lucide('sparkles', { size: 18, color: C.railRed })}<span class="small" style="flex:1">Identified by DeepSeek · 94% sure</span>${led(C.ledGreen)}</div>
      <div data-k="dup" class="card" style="padding:14px 16px;border-color:${C.warnLine};background:${C.warnBg}"><span class="bodyM" style="color:#4A3A16">You already have 4 of these in your box.</span></div>
      ${field('f1', 'Name', 'ESP32-WROOM-32 DevKit')}
      <div data-k="f2" class="field"><span class="label">Category</span>
        <div class="row" style="gap:8px;margin:0 -20px;padding:0 20px;overflow:hidden">
          <div class="chip on"><span class="led" style="width:10px;height:10px;background:${CAT.microcontrollers}"></span>Microcontrollers</div>
          <div class="chip"><span class="led" style="width:10px;height:10px;background:${CAT.modules}"></span>Modules</div>
        </div>
      </div>
    </div>
    <div data-k="footer" class="col" style="position:absolute;left:0;right:0;bottom:0;gap:8px;padding:12px 20px 28px;border-top:1.5px solid ${C.line};background:${C.board}">
      <div data-k="plus1" class="btn" style="background:${C.ink};color:${C.inkInverse};border-bottom:4px solid #000">Add +1 to existing</div>
      <div class="btn big primary">Save as new</div>
    </div>
  </div>`;
}

function scene() {
  const layer = (id, html) => `<div id="${id}" class="board" style="position:absolute;inset:0;will-change:transform,opacity">${html}</div>`;
  const screens = layer('s-scan', scanScreen()) + layer('s-parts', partsScreen('en')) + layer('s-chat', chatScreen({ upTo: 3 }));
  const stamp = (id, text, color) =>
    `<div id="${id}" style="position:absolute;left:50%;top:0;padding:10px 20px;border:6px solid ${color};border-radius:16px;color:${color};background:${C.card}ee;font-family:Fredoka;font-weight:600;font-size:38px;line-height:42px;letter-spacing:.5px;white-space:nowrap;box-shadow:0 8px 0 ${color}33;opacity:0">${text}</div>`;

  return page(`
  <div id="world" style="position:absolute;inset:0;transform-origin:50% 50%">
    <div id="chaos" style="position:absolute;inset:0">
      <div id="timer" class="row" style="position:absolute;left:50%;top:150px;transform:translateX(-50%);gap:12px;padding:14px 22px;border-radius:22px;background:${C.card};border:1.5px solid ${C.line};border-bottom:5px solid ${C.shadow};white-space:nowrap">
        <span id="clock" style="display:inline-flex">${lucide('search', { size: 26, color: C.ink, stroke: 2.4 })}</span>
        <span style="font-size:20px;font-weight:500">Where’s my ESP32?</span>
        <span id="time" class="number" style="font-size:26px;min-width:76px;text-align:right">00:00</span>
      </div>
      <div id="boxwrap" style="position:absolute;left:0;right:0;top:560px;height:240px;transform-origin:50% 100%">
        ${box()}
        <div id="things">${THINGS.map((s, i) => `<div data-thing="${i}" style="position:absolute;left:0;top:0;will-change:transform">${s}</div>`).join('')}</div>
        ${boxFront()}
      </div>
      ${stamp('stamp1', 'BOUGHT ANOTHER ONE', C.railRed)}
    </div>

    <div id="phonewrap" style="position:absolute;left:50%;top:52px;transform-origin:50% 0">
      ${phone(`<div id="screens" style="position:absolute;inset:0">${screens}</div><div id="tap" style="position:absolute;width:20px;height:20px;border-radius:50%;border:4px solid ${C.railRed};opacity:0;z-index:9"></div>`)}
    </div>
    ${stamp('stamp2', 'HAD 4 ALL ALONG 🙃', C.railBlue)}
    ${stamp('stamp3', 'NO SHOPPING NEEDED ✅', C.ledGreen)}

    <div id="end" class="col" style="position:absolute;inset:0;align-items:center;justify-content:center;gap:22px;opacity:0">
      <div id="logo" style="width:168px;height:168px;border-radius:44px;background:${C.pcb};border-bottom:9px solid ${C.pcbDeep};display:flex;align-items:center;justify-content:center">${chip(112)}</div>
      <div style="font-family:Fredoka;font-weight:600;font-size:72px;line-height:76px">Breadbox</div>
      <div id="endrails" style="width:260px;overflow:hidden">${rails()}</div>
      <div style="font-family:Fredoka;font-weight:500;font-size:27px;line-height:34px;text-align:center;max-width:430px">Every part you own,<br>on one cozy breadboard.</div>
      <div class="row" style="gap:10px;margin-top:10px;padding:14px 22px;border-radius:18px;background:${C.railRed};border-bottom:5px solid ${C.railRedDeep};color:${C.inkInverse};font-size:20px;font-weight:500">${lucide('download', { size: 22, color: C.inkInverse, stroke: 2.4 })}Free on GitHub · Android</div>
      <div class="small" style="font-size:17px">github.com/eitanb4u/breadbox</div>
    </div>
  </div>
  <div id="flash" style="position:absolute;inset:0;background:#fff;opacity:0;pointer-events:none"></div>
  <script>${RUNTIME}</script>
  `, W, H);
}

// Runs in the page. Everything is a function of t (seconds).
const RUNTIME = String.raw`
const $ = (s) => document.querySelector(s);
const K = (k) => document.querySelector('[data-k="' + k + '"]');
const clamp = (x) => Math.max(0, Math.min(1, x));
const seg = (t, a, b) => clamp((t - a) / (b - a));
const lerp = (a, b, x) => a + (b - a) * x;
const easeOut = (x) => 1 - Math.pow(1 - x, 3);
const easeInOut = (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
const back = (x) => { const c = 1.9; return 1 + (c + 1) * Math.pow(x - 1, 3) + c * Math.pow(x - 1, 2); };
const show = (el, o, tf) => { el.style.opacity = o; if (tf !== undefined) el.style.transform = tf; };

// big beats: camera punch-in + shake
const BEATS = [2.9, 7.3, 8.75, 10.0, 15.0];
function camera(t) {
  let s = 1, x = 0, y = 0;
  for (const b of BEATS) {
    const u = (t - b) / 0.4;
    if (u >= 0 && u < 1) {
      const k = Math.pow(1 - u, 2);
      s += 0.05 * k;
      x += Math.sin(u * 55) * 7 * k;
      y += Math.cos(u * 47) * 5 * k;
    }
  }
  return 'translate(' + x + 'px,' + y + 'px) scale(' + s + ')';
}

function stamp(el, t, at, rot, top) {
  if (t < at) { el.style.opacity = 0; return; }
  const u = seg(t, at, at + 0.22);
  const s = lerp(2.4, 1, easeOut(u));
  el.style.top = top + 'px';
  el.style.opacity = Math.min(1, u * 3);
  el.style.transform = 'translateX(-50%) rotate(' + rot + 'deg) scale(' + s + ')';
}

function chaos(t) {
  // parts thrown out of the box in arcs, already mid-air on frame 1
  document.querySelectorAll('[data-thing]').forEach((el) => {
    const i = +el.dataset.thing;
    const P = 1.5 + (i % 3) * 0.18;
    const u = (((t + i * 0.37) % P) + P) % P / P;
    const dir = i % 2 ? 1 : -1;
    const x = 255 + dir * (30 + i * 16) * u * 2.4 - 40;
    const y = 70 - (560 * u - 520 * u * u) * (0.9 + (i % 3) * 0.12);
    const r = dir * u * (260 + i * 40);
    el.style.transform = 'translate(' + x + 'px,' + y + 'px) rotate(' + r + 'deg)';
    el.style.opacity = u > 0.9 ? (1 - u) * 10 : 1;
  });
  $('#boxwrap').style.transform = 'scale(1.3) rotate(' + Math.sin(t * 9) * 1.4 + 'deg)';
  const secs = Math.round(easeInOut(seg(t, 0.2, 2.6)) * (47 * 60 + 12));
  const mm = String(Math.floor(secs / 60)).padStart(2, '0'), ss = String(secs % 60).padStart(2, '0');
  $('#time').textContent = mm + ':' + ss;
  $('#time').style.color = t > 2.6 ? '${C.railRed}' : '${C.ink}';
  $('#clock').style.transform = 'rotate(' + Math.sin(t * 14) * 18 * (t < 2.6 ? 1 : 0) + 'deg)';
}

window.render = function (T) {
  // last 0.5 s: dissolve back into the first frame so the video loops
  const loop = seg(T, 19.6, 20.1);
  const t = T;

  $('#world').style.transform = camera(t);

  // --- A: the box of chaos (0 – 4.4), and again for the loop ---
  const chaosT = loop > 0 ? 0 : t;
  chaos(chaosT);
  const leave = seg(t, 4.3, 5.0);
  const chaosOn = loop > 0 ? loop : 1 - leave;
  $('#chaos').style.opacity = chaosOn;
  $('#chaos').style.transform = loop > 0 ? 'none' : 'translateY(' + easeInOut(leave) * 420 + 'px)';
  if (loop > 0) $('#stamp1').style.opacity = 0; else stamp($('#stamp1'), t, 2.9, -8, 330);
  if (leave >= 1 && loop === 0) $('#stamp1').style.opacity = 0;

  // --- the phone ---
  const rise = seg(t, 4.4, 5.2);
  const drop = seg(t, 16.3, 16.9);
  const pw = $('#phonewrap');
  pw.style.display = rise > 0 && drop < 1 ? 'block' : 'none';
  pw.style.transform = 'translateX(-50%) translateY(' + ((1 - back(rise)) * 980 + easeInOut(drop) * 1000) + 'px) scale(.98) rotate(' + drop * -8 + 'deg)';

  // screens: scan → parts (9.2) → chat (11.7)
  const toParts = easeInOut(seg(t, 9.2, 9.6));
  const toChat = easeInOut(seg(t, 11.7, 12.1));
  $('#s-scan').style.transform = 'translateX(' + -toParts * 100 + '%)';
  $('#s-parts').style.transform = 'translateX(' + ((1 - toParts) * 100 - toChat * 100) + '%)';
  $('#s-chat').style.transform = 'translateX(' + (1 - toChat) * 100 + '%)';

  // scan: shutter flash, thinking LEDs, then the AI answer
  K('pflash').style.opacity = t > 5.25 && t < 5.7 ? 1 - seg(t, 5.25, 5.7) : 0;
  K('photo').style.transform = 'scale(' + lerp(1.08, 1, easeOut(seg(t, 5.0, 5.6))) + ')';
  const thinking = t >= 5.6 && t < 7.05;
  show(K('thinking'), thinking ? Math.min(1, seg(t, 5.6, 5.8) * 1) : 0);
  ['l1', 'l2', 'l3'].forEach((k, i) => { K(k).style.opacity = 0.25 + 0.75 * (0.5 + 0.5 * Math.cos((t - i * 0.2) * Math.PI / 0.38)); });
  const ai = easeOut(seg(t, 7.0, 7.3));
  show(K('ai'), ai, 'translateY(' + (1 - ai) * 14 + 'px)');
  const dup = seg(t, 7.3, 7.55);
  show(K('dup'), Math.min(1, dup * 2), 'translateY(' + (1 - back(dup)) * 30 + 'px)');
  ['f1', 'f2'].forEach((k, i) => { const u = easeOut(seg(t, 7.6 + i * 0.12, 7.9 + i * 0.12)); show(K(k), u, 'translateY(' + (1 - u) * 14 + 'px)'); });
  const foot = easeOut(seg(t, 7.9, 8.25));
  show(K('footer'), foot, 'translateY(' + (1 - foot) * 160 + 'px)');
  // the tap on "Add +1 to existing": anticipation squash, then release
  const press = t >= 8.55 && t < 8.85 ? Math.sin(seg(t, 8.55, 8.85) * Math.PI) : 0;
  K('plus1').style.transform = 'scale(' + (1 - press * 0.06) + ', ' + (1 - press * 0.1) + ')';
  const tap = $('#tap');
  const tu = seg(t, 8.6, 9.1);
  if (tu > 0 && tu < 1) {
    const r = K('plus1').getBoundingClientRect(), p = $('#screens').getBoundingClientRect();
    const sx = p.width / 390;
    const size = 20 + tu * 140;
    tap.style.left = ((r.left + r.width / 2 - p.left) / sx - size / 2) + 'px';
    tap.style.top = ((r.top + r.height / 2 - p.top) / sx - size / 2) + 'px';
    tap.style.width = tap.style.height = size + 'px';
    tap.style.opacity = 1 - tu;
  } else tap.style.opacity = 0;

  // parts list: the ESP32 card catches the +1
  const after = t >= 10.0;
  K('qty0').textContent = after ? '5' : '4';
  K('stat0').textContent = after ? '4 free · 1 reserved' : '3 free · 1 reserved';
  const pop = seg(t, 10.0, 10.45);
  K('qty0').style.transform = 'scale(' + (pop > 0 && pop < 1 ? 1 + Math.sin(pop * Math.PI) * 0.7 : 1) + ')';
  K('qty0').style.color = after && t < 11.2 ? '${C.railRed}' : '';
  const glow = seg(t, 9.6, 9.9) * (1 - seg(t, 11.0, 11.5));
  K('part0').style.boxShadow = '0 0 0 ' + glow * 4 + 'px ${C.railRed}';
  stamp($('#stamp2'), t, 10.25, 6, 560);
  if (t > 11.7) $('#stamp2').style.opacity = 1 - seg(t, 11.7, 11.9);

  // chat: question, the AI looks at Supabase, the answer
  [[0, 12.25], [1, 13.0], [2, 13.6]].forEach(([i, at]) => {
    const u = seg(t, at, at + 0.3);
    show(K('m' + i), u, 'translateY(' + (1 - back(u)) * 26 + 'px)');
  });
  stamp($('#stamp3'), t, 15.0, -6, 640);
  if (t > 16.2) $('#stamp3').style.opacity = 1 - seg(t, 16.2, 16.5);

  // --- end card ---
  const e = seg(t, 16.6, 17.1);
  $('#end').style.opacity = loop > 0 ? 1 - loop : e;
  $('#logo').style.transform = 'scale(' + (e > 0 ? back(seg(t, 16.6, 17.2)) : 0) + ') rotate(' + (1 - seg(t, 16.6, 17.2)) * -20 + 'deg)';
  $('#endrails').style.width = easeOut(seg(t, 17.0, 17.6)) * 260 + 'px';
  $('#end').style.display = e > 0 || loop > 0 ? 'flex' : 'none';

  $('#flash').style.opacity = t > 5.2 && t < 5.5 ? (1 - seg(t, 5.2, 5.5)) * 0.85 : 0;
};
window.render(0);
`;

// ---------------------------------------------------------------------------
// Recording over the DevTools protocol
// ---------------------------------------------------------------------------
async function cdpSession(browserPath) {
  const port = 9300 + Math.floor(Math.random() * 500);
  const profile = mkdtempSync(join(tmpdir(), 'breadbox-video-'));
  const proc = spawn(browserPath, [
    '--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`, '--hide-scrollbars',
    '--no-first-run', '--no-default-browser-check', '--disable-gpu', '--force-color-profile=srgb', 'about:blank',
  ], { stdio: 'ignore' });
  let target;
  for (let i = 0; i < 100 && !target; i++) {
    await new Promise((r) => setTimeout(r, 150));
    try {
      const list = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
      target = list.find((x) => x.type === 'page');
    } catch {}
  }
  if (!target) throw new Error('Browser did not start');
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
  let id = 0;
  const pending = new Map();
  ws.onmessage = (m) => {
    const msg = JSON.parse(m.data);
    if (msg.id && pending.has(msg.id)) {
      const { res, rej } = pending.get(msg.id);
      pending.delete(msg.id);
      msg.error ? rej(new Error(msg.error.message)) : res(msg.result);
    }
  };
  const send = (method, params = {}) => new Promise((res, rej) => { const i = ++id; pending.set(i, { res, rej }); ws.send(JSON.stringify({ id: i, method, params })); });
  const close = () => { try { ws.close(); } catch {} proc.kill(); setTimeout(() => rmSync(profile, { recursive: true, force: true }), 1500); };
  return { send, close };
}

async function main() {
  mkdirSync(BUILD, { recursive: true });
  mkdirSync(MEDIA, { recursive: true });
  const html = join(BUILD, 'ad.html');
  writeFileSync(html, scene());

  const stillsArg = process.argv.indexOf('--stills');
  const stills = stillsArg > 0 ? process.argv[stillsArg + 1].split(',').map(Number) : null;

  const { send, close } = await cdpSession(findBrowser());
  try {
    await send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 2, mobile: false });
    await send('Page.navigate', { url: pathToFileURL(html).href });
    for (let i = 0; i < 100; i++) {
      const r = await send('Runtime.evaluate', { expression: 'document.readyState === "complete" && typeof window.render === "function"', returnByValue: true });
      if (r.result.value) break;
      await new Promise((res) => setTimeout(res, 100));
    }
    await send('Runtime.evaluate', { expression: 'document.fonts.ready.then(() => true)', awaitPromise: true });

    const frame = async (t, format = 'jpeg') => {
      const r = await send('Runtime.evaluate', { expression: `window.render(${t}); 1`, returnByValue: true });
      if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? 'render failed');
      const { data } = await send('Page.captureScreenshot', format === 'jpeg' ? { format, quality: 93 } : { format });
      return Buffer.from(data, 'base64');
    };

    if (stills) {
      for (const t of stills) {
        const f = join(BUILD, `still-${String(t).replace('.', '_')}.png`);
        writeFileSync(f, await frame(t, 'png'));
        console.log('✓', f);
      }
      return;
    }

    const mp4 = join(MEDIA, 'breadbox-ad.mp4');
    const ff = spawn(process.env.FFMPEG_PATH || 'ffmpeg', [
      '-y', '-loglevel', 'error', '-f', 'image2pipe', '-c:v', 'mjpeg', '-r', String(FPS), '-i', '-',
      '-c:v', 'libx264', '-preset', 'slow', '-crf', '20', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', mp4,
    ], { stdio: ['pipe', 'inherit', 'inherit'] });
    const done = new Promise((res, rej) => ff.on('close', (c) => (c === 0 ? res() : rej(new Error(`ffmpeg exited ${c}`)))));
    const frames = Math.round(DURATION * FPS);
    for (let i = 0; i < frames; i++) {
      const buf = await frame(i / FPS);
      if (!ff.stdin.write(buf)) await new Promise((r) => ff.stdin.once('drain', r));
      if (i % 60 === 0) process.stdout.write(`frame ${i}/${frames}\n`);
    }
    ff.stdin.end();
    await done;
    console.log('✓', mp4);

    // small looping preview for the README
    const gif = join(MEDIA, 'breadbox-ad-preview.gif');
    await new Promise((res, rej) => {
      const g = spawn(process.env.FFMPEG_PATH || 'ffmpeg', [
        '-y', '-loglevel', 'error', '-i', mp4, '-vf',
        'fps=12,scale=300:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=96:stats_mode=diff[p];[b][p]paletteuse=dither=bayer:bayer_scale=4',
        '-loop', '0', gif,
      ], { stdio: 'inherit' });
      g.on('close', (c) => (c === 0 ? res() : rej(new Error(`gif exited ${c}`))));
    });
    console.log('✓', gif);
  } finally {
    close();
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
