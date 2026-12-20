// Renders the README / release pictures of Breadbox.
//
// The screens are drawn in HTML with the app's own design tokens, fonts and icons
// (src/theme/tokens.ts, @expo-google-fonts, lucide), filled with sample parts, and
// photographed with headless Chrome or Edge.
//
//   node promo/make-promo.mjs            → docs/images/*.png
//   node promo/make-promo.mjs --html     → only write the HTML (promo/build/*.html)
//
// The video frames are rendered by promo/make-video.mjs, which reuses these screens.

import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const BUILD = join(ROOT, 'promo', 'build');
const OUT = join(ROOT, 'docs', 'images');

// ---------------------------------------------------------------------------
// Design tokens (same values as src/theme/tokens.ts)
// ---------------------------------------------------------------------------
export const C = {
  board: '#F6F1E6', boardHole: '#DDD2BC', card: '#FFFDF8', cardSunken: '#F9F5EC', line: '#E3D9C6',
  shadow: '#E0D3BB', segment: '#EAE1CF', ink: '#2B2622', inkSoft: '#4A423A', inkMuted: '#6B6157',
  inkInverse: '#FFFDF8', railRed: '#D64541', railRedDeep: '#A8322F', railBlue: '#2F6FD6',
  pcb: '#1F5E3B', pcbDeep: '#174A2E', pin: '#F2D28B', ledGreen: '#2E9E5B', ledAmber: '#E0A21B',
  ledRed: '#D64541', warnBg: '#FFF3DA', warnLine: '#EBC877',
};
export const CAT = {
  microcontrollers: '#E8833A', sensors: '#2E9E5B', displays: '#7B5CC4', motors: '#2F6FD6', power: '#D64541',
  passives: '#E8B931', modules: '#1FA2A6', connectors: '#8A5A3C', tools: '#6B6157', other: '#A79E92',
};

// ---------------------------------------------------------------------------
// Icons, straight from lucide (the icon set the app uses)
// ---------------------------------------------------------------------------
export function lucide(name, { size = 24, color = C.ink, stroke = 2 } = {}) {
  const src = readFileSync(join(ROOT, 'node_modules', 'lucide-react-native', 'dist', 'cjs', 'icons', `${name}.js`), 'utf8');
  const m = src.match(/const __iconData = (\{[\s\S]*?\n\});/);
  if (!m) {
    // renamed icons are re-exports: history.js → rotate-ccw-clock.js
    const alias = src.match(/require\('\.\/([\w-]+)\.js'\)/);
    if (alias) return lucide(alias[1], { size, color, stroke });
    throw new Error(`icon ${name} not found`);
  }
  const nodes = new Function(`return ${m[1]}`)().node;
  const inner = nodes
    .map(([tag, attrs]) => `<${tag} ${Object.entries(attrs).filter(([k]) => k !== 'key').map(([k, v]) => `${k}="${v}"`).join(' ')}/>`)
    .join('');
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="${color}" stroke-width="${stroke}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${inner}</svg>`;
}

export const chip = (size = 34) =>
  `<svg width="${size}" height="${size}" viewBox="0 0 34 34"><rect x="9" y="9" width="16" height="16" rx="2" fill="${C.ink}"/><path d="M13 9V4M17 9V4M21 9V4M13 30v-5M17 30v-5M21 30v-5M9 13H4M9 17H4M9 21H4M30 13h-5M30 17h-5M30 21h-5" stroke="${C.pin}" stroke-width="2" stroke-linecap="round"/></svg>`;

// ---------------------------------------------------------------------------
// Page skeleton
// ---------------------------------------------------------------------------
const font = (family, weight, file) =>
  `@font-face{font-family:'${family}';font-weight:${weight};src:url('${pathToFileURL(join(ROOT, 'node_modules', '@expo-google-fonts', family.toLowerCase(), file)).href}')}`;

export const CSS = `
${font('Fredoka', 500, '500Medium/Fredoka_500Medium.ttf')}
${font('Fredoka', 600, '600SemiBold/Fredoka_600SemiBold.ttf')}
${font('Rubik', 400, '400Regular/Rubik_400Regular.ttf')}
${font('Rubik', 500, '500Medium/Rubik_500Medium.ttf')}
*{box-sizing:border-box}
html,body{margin:0;padding:0}
body{font-family:Rubik,sans-serif;color:${C.ink};-webkit-font-smoothing:antialiased}
.board{background-color:${C.board};background-image:radial-gradient(circle,${C.boardHole} 1.6px,transparent 2px);background-size:16px 16px;background-position:8px 8px}
.display{font-family:Fredoka;font-weight:600;font-size:32px;line-height:38px}
.title{font-family:Fredoka;font-weight:600;font-size:26px;line-height:32px}
.heading{font-family:Fredoka;font-weight:600;font-size:20px;line-height:26px}
.body{font-size:15px;line-height:21px}
.bodyM{font-size:15px;line-height:21px;font-weight:500}
.label{font-size:12px;line-height:16px;font-weight:500;color:${C.inkMuted};text-transform:none}
.small{font-size:13px;line-height:18px;color:${C.inkMuted}}
.number{font-family:Fredoka;font-weight:600;font-size:24px;line-height:28px}
.row{display:flex;align-items:center}
.col{display:flex;flex-direction:column}
.ell{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.led{display:inline-block;border-radius:50%;flex-shrink:0}
.rails{display:flex;flex-direction:column;gap:4px}.rails i{display:block;height:3px;border-radius:2px}
.card{background:${C.card};border:1.5px solid ${C.line};border-bottom:4.5px solid ${C.shadow};border-radius:16px}
.iconbtn{width:48px;height:48px;border-radius:14px;background:${C.card};border:1.5px solid ${C.line};border-bottom:4px solid ${C.shadow};display:flex;align-items:center;justify-content:center;flex-shrink:0}
.chip{height:40px;padding:0 14px;border-radius:20px;border:1.5px solid ${C.line};background:${C.card};display:flex;align-items:center;gap:8px;font-size:14px;flex-shrink:0;white-space:nowrap}
.chip.on{background:${C.ink};border-color:${C.ink};color:${C.inkInverse};font-weight:500}
.field{display:flex;flex-direction:column;gap:6px}
.input{min-height:48px;padding:12px 14px;border-radius:12px;border:1.5px solid ${C.line};background:${C.cardSunken};font-size:16px;line-height:22px}
.stepper{height:48px;display:flex;align-items:center;justify-content:space-between;border-radius:12px;border:1.5px solid ${C.line};background:${C.cardSunken};padding:0 3px}
.stepbtn{width:40px;height:40px;border-radius:10px;background:${C.card};border-bottom:3px solid ${C.shadow};display:flex;align-items:center;justify-content:center;font-size:22px;font-weight:500}
.btn{min-height:48px;padding:0 16px;border-radius:16px;display:flex;align-items:center;justify-content:center;gap:8px;font-size:15px;font-weight:500}
.btn.big{min-height:58px;border-radius:18px;font-family:Fredoka;font-weight:600;font-size:19px}
.btn.primary{background:${C.railRed};border-bottom:5px solid ${C.railRedDeep};color:${C.inkInverse}}
.btn.dashed{border:2px dashed #CDBF9F;color:${C.inkSoft}}
.seg{display:flex;gap:4px;padding:4px;border-radius:16px;background:${C.segment}}
.seg div{flex:1;min-height:44px;border-radius:12px;display:flex;align-items:center;justify-content:center;font-size:14px;color:${C.inkSoft}}
.seg div.on{background:${C.card};border-bottom:2px solid #D8CAB0;color:${C.ink};font-weight:500}
`;

export const led = (color, size = 9) => `<span class="led" style="width:${size}px;height:${size}px;background:${color};box-shadow:0 0 5px ${color}cc"></span>`;
export const rails = () => `<div class="rails"><i style="background:${C.railRed}"></i><i style="background:${C.railBlue}"></i></div>`;
export const tile = (size = 58) =>
  `<div style="width:${size}px;height:${size}px;border-radius:${Math.round(size * 0.2)}px;background:${C.pcb};border-bottom:3px solid ${C.pcbDeep};display:flex;align-items:center;justify-content:center;flex-shrink:0">${chip(Math.round(size * 0.58))}</div>`;

// ---------------------------------------------------------------------------
// Sample data (consistent across every picture)
// ---------------------------------------------------------------------------
export const PARTS = [
  { name: 'ESP32-WROOM-32 DevKit', cat: 'microcontrollers', qty: 5, reserved: 1 },
  { name: '1.3" OLED Display (SH1106)', cat: 'displays', qty: 2, reserved: 1 },
  { name: 'DHT22 Temp & Humidity', cat: 'sensors', qty: 3, reserved: 1 },
  { name: '10 kΩ Resistor ¼ W', cat: 'passives', qty: 50, reserved: 0 },
  { name: '18650 Li-ion Cell', cat: 'power', qty: 4, reserved: 0 },
  { name: 'SG90 Micro Servo', cat: 'motors', qty: 0, reserved: 0 },
  { name: 'TP4056 USB-C Charger', cat: 'modules', qty: 3, reserved: 0 },
];

const L = {
  en: {
    dir: 'ltr', parts: 'Parts', projects: 'Projects', settings: 'Settings',
    summary: '12 parts · 86 free to use', search: 'Search parts, models, specs…', owned: 'owned', all: 'All',
    cats: { microcontrollers: 'Microcontrollers', displays: 'Displays', sensors: 'Sensors', passives: 'Passives', power: 'Power', motors: 'Motors & Drivers', modules: 'Modules' },
    allFree: (n) => `All ${n} free`, someFree: (f, r) => `${f} free · ${r} reserved`, out: 'Out of stock',
  },
  he: {
    dir: 'rtl', parts: 'רכיבים', projects: 'פרויקטים', settings: 'הגדרות',
    summary: '12 רכיבים · 86 פנויים לשימוש', search: 'חיפוש רכיבים, דגמים, מפרטים…', owned: 'במלאי', all: 'הכול',
    cats: { microcontrollers: 'מיקרו-בקרים', displays: 'מסכים', sensors: 'חיישנים', passives: 'רכיבים פסיביים', power: 'מתח וסוללות', motors: 'מנועים ודרייברים', modules: 'מודולים' },
    allFree: (n) => `כל ה-${n} פנויים`, someFree: (f, r) => `${f} פנויים · ${r} שמורים`, out: 'אזל מהמלאי',
  },
};

// ---------------------------------------------------------------------------
// Phone chrome
// ---------------------------------------------------------------------------
const W = 390;
const H = 844;

export function statusBar(dark = false) {
  const c = dark ? C.inkInverse : C.ink;
  return `<div class="row" style="position:absolute;top:0;left:0;right:0;height:40px;padding:0 26px;justify-content:space-between;font-size:15px;font-weight:500;color:${c};z-index:5;direction:ltr">
    <span>9:41</span>
    <span class="row" style="gap:6px">
      <svg width="18" height="12" viewBox="0 0 18 12"><rect x="0" y="8" width="3" height="4" rx="1" fill="${c}"/><rect x="5" y="5" width="3" height="7" rx="1" fill="${c}"/><rect x="10" y="2.5" width="3" height="9.5" rx="1" fill="${c}"/><rect x="15" y="0" width="3" height="12" rx="1" fill="${c}"/></svg>
      <svg width="25" height="12" viewBox="0 0 25 12"><rect x="0.5" y="0.5" width="21" height="11" rx="3" fill="none" stroke="${c}" opacity=".5"/><rect x="2" y="2" width="15" height="8" rx="1.5" fill="${c}"/><rect x="22.5" y="4" width="2" height="4" rx="1" fill="${c}" opacity=".5"/></svg>
    </span>
  </div>`;
}

export function tabBar(lang, active = 'parts') {
  const l = L[lang];
  const tab = (key, icon, label) => {
    const on = key === active;
    const color = on ? C.ink : C.inkMuted;
    return `<div class="col" style="flex:1;min-height:56px;align-items:center;justify-content:center;gap:3px">${lucide(icon, { color, stroke: on ? 2.4 : 2 })}<span style="font-size:12px;color:${color};${on ? 'font-weight:500' : ''}">${label}</span></div>`;
  };
  return `<div class="row" style="position:absolute;left:0;right:0;bottom:0;align-items:flex-start;background:${C.card};border-top:1.5px solid ${C.line};padding:8px 0 22px;direction:${l.dir}">
    ${tab('parts', 'boxes', l.parts)}
    ${tab('projects', 'folder-kanban', l.projects)}
    <div style="flex:1;display:flex;justify-content:center"><div style="width:76px;height:76px;margin-top:-34px;border-radius:38px;background:${C.railRed};border:4px solid ${C.card};display:flex;align-items:center;justify-content:center;box-shadow:0 5px 10px ${C.railRedDeep}66">${lucide('camera', { size: 32, color: C.inkInverse, stroke: 2.2 })}</div></div>
    ${tab('settings', 'settings', l.settings)}
  </div>`;
}

/** A phone at 1:1 scale showing `screen` (390 × 844). */
export function phone(screen, { dark = false } = {}) {
  return `<div style="width:${W + 24}px;height:${H + 24}px;padding:12px;border-radius:58px;background:#231F1C;box-shadow:0 2px 0 #4a423a inset,0 30px 60px rgba(43,38,34,.28),0 8px 18px rgba(43,38,34,.18);flex-shrink:0">
    <div class="board" style="position:relative;width:${W}px;height:${H}px;border-radius:46px;overflow:hidden">
      ${statusBar(dark)}
      ${screen}
      <div style="position:absolute;bottom:7px;left:50%;transform:translateX(-50%);width:130px;height:5px;border-radius:3px;background:${C.ink};opacity:.35;z-index:6"></div>
    </div>
  </div>`;
}

// ---------------------------------------------------------------------------
// Screens (layouts follow src/app/**)
// ---------------------------------------------------------------------------
export function partsScreen(lang = 'en', { highlight = -1 } = {}) {
  const l = L[lang];
  const cats = ['microcontrollers', 'displays', 'sensors', 'passives'];
  const items = PARTS.map((p, i) => {
    const free = p.qty - p.reserved;
    const a = p.qty <= 0 ? [C.ledRed, l.out] : p.reserved <= 0 ? [C.ledGreen, l.allFree(p.qty)] : [C.ledAmber, l.someFree(free, p.reserved)];
    return `<div data-k="part${i}" class="card row" style="gap:12px;padding:10px;padding-inline-end:14px;${i === highlight ? `outline:3px solid ${C.railRed};outline-offset:2px;` : ''}">
      ${tile()}
      <div class="col" style="flex:1;min-width:0;gap:3px">
        <div class="bodyM ell"><span dir="auto">${p.name}</span></div>
        <div class="row small" style="gap:6px;font-size:12px"><span class="led" style="width:8px;height:8px;background:${CAT[p.cat]}"></span>${l.cats[p.cat]}</div>
        <div class="row small" style="gap:6px;color:${C.inkSoft}">${led(a[0])}<span data-k="stat${i}" class="ell">${a[1]}</span></div>
      </div>
      <div class="col" style="align-items:center;min-width:44px"><span data-k="qty${i}" class="number" style="display:inline-block">${p.qty}</span><span class="small" style="font-size:11px">${l.owned}</span></div>
    </div>`;
  }).join('');
  return `<div style="direction:${l.dir};padding:52px 20px 0" class="col">
    <div class="col" style="gap:14px;padding-bottom:12px">
      <div class="row" style="gap:8px">
        <div class="col" style="flex:1;gap:2px">
          <div class="row" style="gap:10px">${led(C.ledGreen, 13)}<span class="display">Breadbox</span></div>
          <span class="small">${l.summary}</span>
        </div>
        <div class="iconbtn">${lucide('plus', { size: 22, stroke: 2.2 })}</div>
        <div class="iconbtn">${lucide('history', { size: 22 })}</div>
      </div>
      ${rails()}
      <div class="row" style="gap:10px;height:48px;padding:0 14px;border-radius:14px;border:1.5px solid ${C.line};background:${C.card}">${lucide('search', { size: 20, color: C.inkMuted })}<span style="font-size:15px;color:#8C8276">${l.search}</span></div>
      <div class="row" style="gap:8px;margin:0 -20px;padding:0 20px;overflow:hidden">
        <div class="chip on">${l.all}</div>
        ${cats.map((c) => `<div class="chip"><span class="led" style="width:10px;height:10px;background:${CAT[c]}"></span>${l.cats[c]}</div>`).join('')}
      </div>
    </div>
    <div class="col" style="gap:10px">${items}</div>
  </div>${tabBar(lang, 'parts')}`;
}

/** An illustrated ESP32 dev board on a cutting mat (stands in for the camera photo). */
export function esp32Photo() {
  const pins = Array.from({ length: 15 }, (_, i) => i);
  return `<svg viewBox="0 0 350 262" width="350" height="262" style="display:block">
    <defs>
      <pattern id="grid" width="22" height="22" patternUnits="userSpaceOnUse"><path d="M22 0H0V22" fill="none" stroke="#3E6B57" stroke-width="1"/></pattern>
      <linearGradient id="light" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".16"/><stop offset=".6" stop-color="#fff" stop-opacity="0"/></linearGradient>
      <linearGradient id="can" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#E6E3DD"/><stop offset="1" stop-color="#A9A59D"/></linearGradient>
    </defs>
    <rect width="350" height="262" fill="#2F5948"/><rect width="350" height="262" fill="url(#grid)"/>
    <g transform="translate(175 134) rotate(-8) translate(-118 -62)">
      <rect x="6" y="10" width="236" height="118" rx="8" fill="#000" opacity=".28"/>
      <rect width="236" height="118" rx="8" fill="#1B1B1D"/>
      ${pins.map((i) => `<circle cx="${22 + i * 13.6}" cy="10" r="3.4" fill="#C9A75A"/><circle cx="${22 + i * 13.6}" cy="108" r="3.4" fill="#C9A75A"/>`).join('')}
      <rect x="132" y="24" width="96" height="70" rx="3" fill="url(#can)"/>
      <text x="180" y="52" text-anchor="middle" font-family="Rubik" font-weight="500" font-size="11" fill="#4A4640">ESP32-WROOM-32</text>
      <text x="180" y="68" text-anchor="middle" font-family="Rubik" font-size="8" fill="#5E5A53">Wi-Fi · BT · 4MB</text>
      <path d="M228 30h6v8h-6zM228 44h6v8h-6zM228 58h6v8h-6z" fill="#C9A75A"/>
      <rect x="10" y="44" width="22" height="30" rx="3" fill="#B8BCC2"/><rect x="14" y="50" width="14" height="18" rx="2" fill="#8E949B"/>
      <rect x="48" y="40" width="26" height="26" rx="2" fill="#2B2B2E"/><rect x="88" y="44" width="16" height="12" rx="1.5" fill="#2B2B2E"/>
      <rect x="48" y="78" width="12" height="9" rx="2" fill="#DADADA"/><rect x="96" y="78" width="12" height="9" rx="2" fill="#DADADA"/>
      <circle cx="116" cy="34" r="2.6" fill="#E34A3A"/>
    </g>
    <rect width="350" height="262" fill="url(#light)"/>
  </svg>`;
}

export function scanResultScreen() {
  const field = (label, value) => `<div class="field"><span class="label">${label}</span><div class="input ell">${value}</div></div>`;
  return `<div class="col" style="padding-top:52px;height:100%">
    <div class="row" style="gap:12px;padding:0 20px 12px">
      <div class="iconbtn">${lucide('chevron-left', { size: 24 })}</div>
      <span class="title">New part</span>
    </div>
    <div class="col" style="gap:16px;padding:0 20px">
      <div style="border-radius:16px;overflow:hidden">${esp32Photo()}</div>
      <div class="row" style="gap:8px">${lucide('sparkles', { size: 18, color: C.railRed })}<span class="small" style="flex:1">Identified by DeepSeek · 94% sure</span>${led(C.ledGreen)}</div>
      ${field('Name', 'ESP32-WROOM-32 DevKit')}
      <div class="field"><span class="label">Category</span>
        <div class="row" style="gap:8px;margin:0 -20px;padding:0 20px;overflow:hidden">
          <div class="chip on"><span class="led" style="width:10px;height:10px;background:${CAT.microcontrollers}"></span>Microcontrollers</div>
          <div class="chip"><span class="led" style="width:10px;height:10px;background:${CAT.modules}"></span>Modules</div>
          <div class="chip"><span class="led" style="width:10px;height:10px;background:${CAT.sensors}"></span>Sensors</div>
        </div>
      </div>
      <div class="row" style="gap:12px">
        <div style="flex:1.3">${field('Model / part number', 'ESP32-DevKitC')}</div>
        <div class="field" style="flex:1"><span class="label">Quantity</span><div class="stepper"><div class="stepbtn">−</div><span class="number" style="font-size:20px">1</span><div class="stepbtn">+</div></div></div>
      </div>
    </div>
    <div style="position:absolute;left:0;right:0;bottom:0;padding:12px 20px 30px;border-top:1.5px solid ${C.line};background:${C.board}">
      <div class="btn big primary">Put it in the Breadbox</div>
    </div>
  </div>`;
}

export function projectScreen() {
  const part = (name, line, qty) => `<div class="card col" style="padding:10px;gap:10px">
    <div class="row" style="gap:12px">${tile(48)}
      <div class="col" style="flex:1;min-width:0;gap:2px"><div class="bodyM ell">${name}</div>
        <div class="row small" style="gap:6px;color:${C.inkSoft}">${led(C.ledGreen, 8)}<span>${line}</span></div></div>
    </div>
    <div class="row" style="gap:12px"><span class="label" style="flex:1">How many?</span>
      <div class="stepper" style="width:150px"><div class="stepbtn">−</div><span class="number" style="font-size:20px">${qty}</span><div class="stepbtn">+</div></div></div>
  </div>`;
  return `<div class="col" style="padding-top:52px">
    <div class="row" style="gap:12px;padding:0 20px 12px">
      <div class="iconbtn">${lucide('chevron-left', { size: 24 })}</div>
      <div class="col" style="flex:1;min-width:0"><span class="title">BAYA</span><span class="small">Desk clock with weather</span></div>
      <div class="iconbtn">${lucide('pencil', { size: 20 })}</div>
    </div>
    <div class="col" style="gap:16px;padding:0 20px">
      <div class="seg"><div>Idea</div><div class="on">Building</div><div>Finished</div></div>
      <div class="row" style="gap:8px"><span class="heading" style="flex:1">Parts used</span>${led(C.railBlue)}<span class="small">reserved</span></div>
      ${part('ESP32-WROOM-32 DevKit', '4 more free in your box', 1)}
      ${part('1.3" OLED Display (SH1106)', '1 more free in your box', 1)}
      ${part('DHT22 Temp & Humidity', '2 more free in your box', 1)}
      <div class="btn dashed">${lucide('plus', { size: 18, color: C.inkSoft })}Add parts from your box</div>
    </div>
  </div>`;
}

/** A generic AI chat (any assistant connected through Supabase MCP). */
export function chatScreen({ upTo = 9 } = {}) {
  const user = (t) => `<div style="align-self:flex-end;max-width:82%;padding:12px 14px;border-radius:18px 18px 6px 18px;background:${C.ink};color:${C.inkInverse};font-size:15px;line-height:21px">${t}</div>`;
  const tool = (t) => `<div class="row" style="align-self:flex-start;gap:8px;padding:7px 12px;border-radius:12px;background:${C.cardSunken};border:1.5px solid ${C.line};font-size:12.5px;color:${C.inkSoft}">${lucide('database', { size: 15, color: C.ledGreen })}<span>${t}</span></div>`;
  const ai = (t) => `<div style="align-self:flex-start;max-width:88%;padding:12px 14px;border-radius:18px 18px 18px 6px;background:${C.card};border:1.5px solid ${C.line};border-bottom:4px solid ${C.shadow};font-size:15px;line-height:21px">${t}</div>`;
  const msgs = [
    user('Check our parts inventory on Supabase and suggest a weekend project.'),
    tool('supabase · query <b>inventory</b>'),
    ai('You have <b>4 free ESP32s</b>, a free <b>1.3" OLED</b> and <b>2 DHT22 sensors</b>. A little desk weather station needs nothing else. Want me to add it to your Breadbox as an idea?'),
    user('Yes, do it!'),
    tool('supabase · insert into <b>projects</b>'),
    ai('Done! “Weather station” is in your Projects with those 3 parts. Ideas don’t reserve anything, so your box stays free.'),
  ].slice(0, upTo).map((m, i) => m.replace('<div ', `<div data-k="m${i}" `));
  return `<div class="col" style="padding-top:52px;height:100%">
    <div class="row" style="gap:12px;padding:0 20px 12px">
      <div style="width:44px;height:44px;border-radius:22px;background:${C.pcb};display:flex;align-items:center;justify-content:center">${lucide('bot', { size: 24, color: C.pin })}</div>
      <div class="col"><span class="heading">Your AI chat</span><span class="small row" style="gap:6px">${led(C.ledGreen, 8)}Supabase connected</span></div>
    </div>
    ${rails().replace('class="rails"', 'class="rails" style="margin:0 20px"')}
    <div class="col" style="gap:12px;padding:16px 16px 0">${msgs.join('')}</div>
    <div class="row" style="position:absolute;left:12px;right:12px;bottom:26px;gap:10px;height:52px;padding:0 8px 0 16px;border-radius:26px;background:${C.card};border:1.5px solid ${C.line}">
      <span style="flex:1;color:#8C8276;font-size:15px">Message…</span>
      <div style="width:38px;height:38px;border-radius:19px;background:${C.railRed};display:flex;align-items:center;justify-content:center">${lucide('arrow-up', { size: 20, color: C.inkInverse, stroke: 2.4 })}</div>
    </div>
  </div>`;
}

// ---------------------------------------------------------------------------
// Compositions
// ---------------------------------------------------------------------------
export function page(body, w, h, { bg = 'board' } = {}) {
  return `<!doctype html><html><head><meta charset="utf-8"><style>${CSS}
  body{width:${w}px;height:${h}px;overflow:hidden}</style></head><body><div class="${bg}" style="position:relative;width:${w}px;height:${h}px;overflow:hidden">${body}</div></body></html>`;
}

/** Portrait store-style picture: caption on top, phone below (540 × 1080). */
function story(title, sub, screen, { dir = 'ltr' } = {}) {
  return page(`
    <div class="col" style="align-items:center;padding:56px 36px 0;gap:10px;text-align:center;direction:${dir}">
      <div style="font-family:Fredoka;font-weight:600;font-size:40px;line-height:46px">${title}</div>
      <div style="font-size:18px;line-height:26px;color:${C.inkSoft};max-width:440px">${sub}</div>
      <div style="width:120px;margin-top:6px">${rails()}</div>
    </div>
    <div style="position:absolute;left:50%;top:268px;transform:translateX(-50%) scale(.94);transform-origin:top center">${phone(screen)}</div>
  `, 540, 1080);
}

const SHOTS = {
  'shot-scan': () => story('Snap it. Done.', 'Take a photo and your AI fills in the name, category and specs. You check it and save.', scanResultScreen()),
  'shot-parts': () => story('Know what’s free', 'Every part in your box, with a glance at what’s free and what’s already in a project.', partsScreen('en')),
  'shot-project': () => story('Projects reserve parts', 'Ideas reserve nothing. Building and finished projects hold their parts, so nothing gets used twice.', projectScreen()),
  'shot-ai': () => story('Brainstorm with your AI', 'Claude, Codex or Gemini can read and update your inventory through Supabase.', chatScreen()),
  'shot-hebrew': () => story('גם בעברית', 'אנגלית ועברית, עם ממשק מלא מימין לשמאל.', partsScreen('he'), { dir: 'rtl' }),
  hero: () =>
    page(`
    <div class="col" style="position:absolute;left:72px;top:0;bottom:0;justify-content:center;gap:18px;width:520px">
      <div class="row" style="gap:16px">
        <div style="width:84px;height:84px;border-radius:22px;background:${C.pcb};border-bottom:5px solid ${C.pcbDeep};display:flex;align-items:center;justify-content:center">${chip(56)}</div>
        <span style="font-family:Fredoka;font-weight:600;font-size:64px;line-height:70px">Breadbox</span>
      </div>
      <div style="width:220px">${rails()}</div>
      <div style="font-family:Fredoka;font-weight:500;font-size:30px;line-height:38px">Every electronics part you own, on one cozy breadboard.</div>
      <div class="col" style="gap:10px;font-size:18px;line-height:24px;color:${C.inkSoft}">
        <div class="row" style="gap:10px">${led(C.ledGreen, 11)}Snap a photo, AI identifies the part</div>
        <div class="row" style="gap:10px">${led(C.ledAmber, 11)}Projects reserve the parts they use</div>
        <div class="row" style="gap:10px">${led(C.railBlue, 11)}Brainstorm with Claude, Codex or Gemini</div>
      </div>
      <div class="row" style="gap:10px;margin-top:6px">
        <div class="btn primary" style="font-size:16px">${lucide('download', { size: 18, color: C.inkInverse })}Free APK for Android</div>
        <div class="btn" style="background:${C.card};border:1.5px solid ${C.line};border-bottom:4px solid ${C.shadow};font-size:16px">Open source · MIT</div>
      </div>
    </div>
    <div style="position:absolute;left:640px;top:70px;transform:rotate(-6deg) scale(.82);transform-origin:top left">${phone(partsScreen('en'))}</div>
    <div style="position:absolute;left:920px;top:110px;transform:rotate(5deg) scale(.82);transform-origin:top left">${phone(projectScreen())}</div>
  `, 1280, 640),
};

// ---------------------------------------------------------------------------
// Rendering
// ---------------------------------------------------------------------------
export function findBrowser() {
  const candidates = [
    process.env.CHROME_PATH,
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
  ].filter(Boolean);
  const found = candidates.find((p) => existsSync(p));
  if (!found) throw new Error('No Chrome/Edge found. Set CHROME_PATH.');
  return found;
}

export function screenshot(browser, htmlFile, pngFile, w, h, scale = 2) {
  execFileSync(browser, [
    '--headless=new', '--disable-gpu', '--hide-scrollbars', '--no-first-run', '--no-default-browser-check',
    `--force-device-scale-factor=${scale}`, `--window-size=${w},${h}`, '--virtual-time-budget=4000',
    `--screenshot=${pngFile}`, pathToFileURL(htmlFile).href,
  ], { stdio: 'ignore' });
}

const SIZES = { hero: [1280, 640] };

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  mkdirSync(BUILD, { recursive: true });
  mkdirSync(OUT, { recursive: true });
  const htmlOnly = process.argv.includes('--html');
  const only = process.argv.slice(2).filter((a) => !a.startsWith('--'));
  const browser = htmlOnly ? null : findBrowser();
  for (const [name, make] of Object.entries(SHOTS)) {
    if (only.length && !only.includes(name)) continue;
    const html = join(BUILD, `${name}.html`);
    writeFileSync(html, make());
    if (htmlOnly) continue;
    const [w, h] = SIZES[name] ?? [540, 1080];
    const png = join(OUT, `${name}.png`);
    screenshot(browser, html, png, w, h);
    console.log('✓', png);
  }
}
