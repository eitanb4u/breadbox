// Draws the Breadbox app icons as SVG and renders them to PNG.
// Run: node scripts/make-icons.mjs
import { Resvg } from '@resvg/resvg-js';
import { writeFileSync } from 'node:fs';

const C = {
  board: '#F6F1E6',
  hole: '#DDD2BC',
  pcb: '#1F5E3B',
  pcbDeep: '#174A2E',
  chip: '#2B2622',
  pin: '#F2D28B',
  red: '#D64541',
  blue: '#2F6FD6',
  led: '#7CE0A0',
};

// Chip on a PCB tile, centred in a 1024 canvas, `s` = tile size.
function chip(s, { mono = false } = {}) {
  const x = (1024 - s) / 2;
  const y = (1024 - s) / 2 - s * 0.02;
  const r = s * 0.2;
  const body = s * 0.42;
  const bx = 512 - body / 2;
  const by = y + (s - body) / 2;
  const pins = [];
  const pinLen = s * 0.12;
  const pinW = s * 0.05;
  for (let i = 0; i < 3; i++) {
    const o = bx + body * (0.22 + i * 0.28) - pinW / 2;
    const oy = by + body * (0.22 + i * 0.28) - pinW / 2;
    pins.push(`<rect x="${o}" y="${by - pinLen}" width="${pinW}" height="${pinLen}" rx="${pinW / 2}"/>`);
    pins.push(`<rect x="${o}" y="${by + body}" width="${pinW}" height="${pinLen}" rx="${pinW / 2}"/>`);
    pins.push(`<rect x="${bx - pinLen}" y="${oy}" width="${pinLen}" height="${pinW}" rx="${pinW / 2}"/>`);
    pins.push(`<rect x="${bx + body}" y="${oy}" width="${pinLen}" height="${pinW}" rx="${pinW / 2}"/>`);
  }
  if (mono) {
    return `<g fill="#fff">${pins.join('')}<rect x="${bx}" y="${by}" width="${body}" height="${body}" rx="${body * 0.1}"/></g>`;
  }
  const dot = body * 0.09;
  return `
    <rect x="${x}" y="${y + s * 0.05}" width="${s}" height="${s}" rx="${r}" fill="${C.pcbDeep}"/>
    <rect x="${x}" y="${y}" width="${s}" height="${s}" rx="${r}" fill="${C.pcb}"/>
    <g fill="${C.pin}">${pins.join('')}</g>
    <rect x="${bx}" y="${by}" width="${body}" height="${body}" rx="${body * 0.1}" fill="${C.chip}"/>
    <circle cx="${bx + body * 0.2}" cy="${by + body * 0.2}" r="${dot}" fill="${C.led}"/>`;
}

function board({ rails = true, inset = 96 } = {}) {
  const holes = [];
  for (let gx = 64; gx < 1024; gx += 64) for (let gy = 64; gy < 1024; gy += 64) holes.push(`<circle cx="${gx}" cy="${gy}" r="9"/>`);
  const railBars = rails
    ? `<rect x="0" y="${inset}" width="1024" height="22" fill="${C.red}"/><rect x="0" y="${inset + 44}" width="1024" height="22" fill="${C.blue}"/>
       <rect x="0" y="${1024 - inset - 66}" width="1024" height="22" fill="${C.red}"/><rect x="0" y="${1024 - inset - 22}" width="1024" height="22" fill="${C.blue}"/>`
    : '';
  return `<rect width="1024" height="1024" fill="${C.board}"/><g fill="${C.hole}">${holes.join('')}</g>${railBars}`;
}

const svg = (inner) => `<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 1024 1024">${inner}</svg>`;

function render(name, inner, size = 1024) {
  const png = new Resvg(svg(inner), { fitTo: { mode: 'width', value: size } }).render().asPng();
  writeFileSync(new URL(`../assets/images/${name}`, import.meta.url), png);
  console.log(`assets/images/${name}`);
}

// Full icon (legacy launchers, store-style previews)
render('icon.png', board() + chip(560));
// Adaptive icon: foreground must stay inside the central ~66% safe zone.
render('android-icon-foreground.png', chip(440));
// Launcher masks show only the middle ~66%, so the rails sit further in.
render('android-icon-background.png', board({ inset: 196 }));
render('android-icon-monochrome.png', chip(440, { mono: true }));
// Splash: chip only, on the cream splash background colour.
render('splash-icon.png', chip(700));
render('favicon.png', board({ rails: false }) + chip(700), 48);
