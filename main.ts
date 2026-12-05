// Sunday Globe — front page for Sunday 6 December 2026.
// Node 22, standard library only. No network. Deterministic output.
// Draws a 1024x1024 newspaper front page and writes /output/entry.png.
//
// Local run:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { deflateSync } from 'node:zlib';

const W = 1024;
const H = 1024;

// ---------------------------------------------------------------- palette
const PAPER: RGB = [247, 243, 234];
const CARD: RGB = [255, 255, 255];
const INK: RGB = [24, 24, 28];
const BODY: RGB = [52, 52, 56];
const MUTED: RGB = [96, 90, 80];
const NAVY: RGB = [16, 32, 64];
const RED: RGB = [178, 34, 34];
const GOLD: RGB = [212, 175, 105];
const RULE: RGB = [200, 196, 186];
const TILE: RGB = [238, 234, 224];
const WHITE: RGB = [255, 255, 255];
const SKY: RGB = [168, 200, 224];
const SEA: RGB = [38, 84, 124];

type RGB = [number, number, number];

// ---------------------------------------------------------------- canvas
const px = new Uint8Array(W * H * 3);
function fill(c: RGB): void {
  for (let i = 0; i < W * H; i++) {
    px[i * 3] = c[0];
    px[i * 3 + 1] = c[1];
    px[i * 3 + 2] = c[2];
  }
}
function set(x: number, y: number, c: RGB): void {
  if (x < 0 || y < 0 || x >= W || y >= H) return;
  const i = (y * W + x) * 3;
  px[i] = c[0];
  px[i + 1] = c[1];
  px[i + 2] = c[2];
}
function fillRect(x: number, y: number, w: number, h: number, c: RGB): void {
  const x0 = Math.max(0, Math.floor(x));
  const y0 = Math.max(0, Math.floor(y));
  const x1 = Math.min(W, Math.ceil(x + w));
  const y1 = Math.min(H, Math.ceil(y + h));
  for (let yy = y0; yy < y1; yy++) {
    for (let xx = x0; xx < x1; xx++) set(xx, yy, c);
  }
}
function rect(x: number, y: number, w: number, h: number, c: RGB, t = 2): void {
  fillRect(x, y, w, t, c);
  fillRect(x, y + h - t, w, t, c);
  fillRect(x, y, t, h, c);
  fillRect(x + w - t, y, t, h, c);
}
function hline(x: number, y: number, w: number, c: RGB, t = 1): void {
  fillRect(x, y, w, t, c);
}
function vline(x: number, y: number, h: number, c: RGB, t = 1): void {
  fillRect(x, y, t, h, c);
}
function line(x0: number, y0: number, x1: number, y1: number, c: RGB): void {
  const dx = Math.abs(x1 - x0);
  const dy = -Math.abs(y1 - y0);
  const sx = x0 < x1 ? 1 : -1;
  const sy = y0 < y1 ? 1 : -1;
  let err = dx + dy;
  let x = x0;
  let y = y0;
  for (;;) {
    set(x, y, c);
    if (x === x1 && y === y1) break;
    const e2 = 2 * err;
    if (e2 >= dy) {
      err += dy;
      x += sx;
    }
    if (e2 <= dx) {
      err += dx;
      y += sy;
    }
  }
}
function fillCircle(cx: number, cy: number, r: number, c: RGB): void {
  for (let y = -r; y <= r; y++) {
    const dx = Math.floor(Math.sqrt(r * r - y * y));
    for (let x = -dx; x <= dx; x++) set(cx + x, cy + y, c);
  }
}
function fillEllipse(cx: number, cy: number, rx: number, ry: number, c: RGB): void {
  for (let y = -ry; y <= ry; y++) {
    const dx = Math.floor((rx * Math.sqrt(Math.max(0, ry * ry - y * y))) / ry);
    for (let x = -dx; x <= dx; x++) set(cx + x, cy + y, c);
  }
}
function fillTriangle(x1: number, y1: number, x2: number, y2: number, x3: number, y3: number, c: RGB): void {
  const minY = Math.min(y1, y2, y3);
  const maxY = Math.max(y1, y2, y3);
  for (let y = minY; y <= maxY; y++) {
    const xs: number[] = [];
    const edges: Array<[number, number, number, number]> = [
      [x1, y1, x2, y2],
      [x2, y2, x3, y3],
      [x3, y3, x1, y1],
    ];
    for (const [ax, ay, bx, by] of edges) {
      if ((ay <= y && by > y) || (by <= y && ay > y)) {
        xs.push(ax + ((y - ay) * (bx - ax)) / (by - ay));
      }
    }
    if (xs.length >= 2) {
      const a = Math.min(...xs);
      const b = Math.max(...xs);
      for (let x = Math.ceil(a); x <= Math.floor(b); x++) set(x, y, c);
    }
  }
}

// ---------------------------------------------------------------- 5x7 font
// Each glyph: 7 rows of 5 cells, '#' = on. Hand-drawn, mixed case.
const FONT: Record<string, string[]> = {
  A: [' ### ', '#   #', '#   #', '#####', '#   #', '#   #', '#   #'],
  B: ['#### ', '#   #', '#   #', '#### ', '#   #', '#   #', '#### '],
  C: [' ### ', '#   #', '#    ', '#    ', '#    ', '#   #', ' ### '],
  D: ['#### ', '#   #', '#   #', '#   #', '#   #', '#   #', '#### '],
  E: ['#####', '#    ', '#    ', '#### ', '#    ', '#    ', '#####'],
  F: ['#####', '#    ', '#    ', '#### ', '#    ', '#    ', '#    '],
  G: [' ### ', '#   #', '#    ', '#  ##', '#   #', '#   #', ' ####'],
  H: ['#   #', '#   #', '#   #', '#####', '#   #', '#   #', '#   #'],
  I: [' ### ', '  #  ', '  #  ', '  #  ', '  #  ', '  #  ', ' ### '],
  J: ['  ###', '   # ', '   # ', '   # ', '   # ', '#  # ', ' ##  '],
  K: ['#   #', '#  # ', '# #  ', '##   ', '# #  ', '#  # ', '#   #'],
  L: ['#    ', '#    ', '#    ', '#    ', '#    ', '#    ', '#####'],
  M: ['#   #', '## ##', '# # #', '# # #', '#   #', '#   #', '#   #'],
  N: ['#   #', '##  #', '# # #', '#  ##', '#   #', '#   #', '#   #'],
  O: [' ### ', '#   #', '#   #', '#   #', '#   #', '#   #', ' ### '],
  P: ['#### ', '#   #', '#   #', '#### ', '#    ', '#    ', '#    '],
  Q: [' ### ', '#   #', '#   #', '#   #', '# # #', '#  # ', ' ## #'],
  R: ['#### ', '#   #', '#   #', '#### ', '# #  ', '#  # ', '#   #'],
  S: [' ####', '#    ', '#    ', ' ### ', '    #', '    #', '#### '],
  T: ['#####', '  #  ', '  #  ', '  #  ', '  #  ', '  #  ', '  #  '],
  U: ['#   #', '#   #', '#   #', '#   #', '#   #', '#   #', ' ### '],
  V: ['#   #', '#   #', '#   #', '#   #', '#   #', ' # # ', '  #  '],
  W: ['#   #', '#   #', '#   #', '# # #', '# # #', '## ##', '#   #'],
  X: ['#   #', '#   #', ' # # ', '  #  ', ' # # ', '#   #', '#   #'],
  Y: ['#   #', '#   #', ' # # ', '  #  ', '  #  ', '  #  ', '  #  '],
  Z: ['#####', '    #', '   # ', '  #  ', ' #   ', '#    ', '#####'],
  a: ['     ', '     ', ' ### ', '    #', ' ####', '#   #', ' ####'],
  b: ['#    ', '#    ', '#### ', '#   #', '#   #', '#   #', '#### '],
  c: ['     ', '     ', ' ### ', '#    ', '#    ', '#   #', ' ### '],
  d: ['    #', '    #', ' ####', '#   #', '#   #', '#   #', ' ####'],
  e: ['     ', '     ', ' ### ', '#   #', '#####', '#    ', ' ### '],
  f: ['  ## ', ' #  #', ' #   ', '#### ', ' #   ', ' #   ', ' #   '],
  g: ['     ', ' ####', '#   #', '#   #', ' ####', '    #', ' ### '],
  h: ['#    ', '#    ', '#### ', '#   #', '#   #', '#   #', '#   #'],
  i: ['     ', '  #  ', '     ', ' ##  ', '  #  ', '  #  ', ' ### '],
  j: ['   # ', '     ', '  ## ', '   # ', '   # ', '#  # ', ' ##  '],
  k: ['#    ', '#    ', '#  # ', '# #  ', '##   ', '# #  ', '#  # '],
  l: [' ##  ', '  #  ', '  #  ', '  #  ', '  #  ', '  #  ', ' ### '],
  m: ['     ', '     ', '## # ', '# # #', '# # #', '# # #', '# # #'],
  n: ['     ', '     ', '#### ', '#   #', '#   #', '#   #', '#   #'],
  o: ['     ', '     ', ' ### ', '#   #', '#   #', '#   #', ' ### '],
  p: ['     ', '#### ', '#   #', '#   #', '#### ', '#    ', '#    '],
  q: ['     ', '     ', ' ####', '#   #', '#   #', ' ####', '    #'],
  r: ['     ', '     ', '# ## ', '##  #', '#    ', '#    ', '#    '],
  s: ['     ', '     ', ' ####', '#    ', ' ### ', '    #', '#### '],
  t: [' #   ', ' #   ', '#### ', ' #   ', ' #   ', ' #   ', '  ## '],
  u: ['     ', '     ', '#   #', '#   #', '#   #', '#  ##', ' ## #'],
  v: ['     ', '     ', '#   #', '#   #', '#   #', ' # # ', '  #  '],
  w: ['     ', '     ', '#   #', '# # #', '# # #', '# # #', ' # # '],
  x: ['     ', '     ', '#   #', ' # # ', '  #  ', ' # # ', '#   #'],
  y: ['     ', '#   #', '#   #', '#   #', ' ####', '    #', ' ### '],
  z: ['     ', '     ', '#####', '   # ', '  #  ', ' #   ', '#####'],
  '0': [' ### ', '#   #', '#  ##', '# # #', '##  #', '#   #', ' ### '],
  '1': ['  #  ', ' ##  ', '  #  ', '  #  ', '  #  ', '  #  ', ' ### '],
  '2': [' ### ', '#   #', '    #', '  ## ', ' #   ', '#    ', '#####'],
  '3': ['#####', '   # ', '  #  ', '   # ', '    #', '#   #', ' ### '],
  '4': ['   # ', '  ## ', ' # # ', '#  # ', '#####', '   # ', '   # '],
  '5': ['#####', '#    ', '#### ', '    #', '    #', '#   #', ' ### '],
  '6': ['  ## ', ' #   ', '#    ', '#### ', '#   #', '#   #', ' ### '],
  '7': ['#####', '    #', '   # ', '  #  ', ' #   ', ' #   ', ' #   '],
  '8': [' ### ', '#   #', '#   #', ' ### ', '#   #', '#   #', ' ### '],
  '9': [' ### ', '#   #', '#   #', ' ####', '    #', '   # ', ' ##  '],
  ' ': ['     ', '     ', '     ', '     ', '     ', '     ', '     '],
  '.': ['     ', '     ', '     ', '     ', '     ', ' ##  ', ' ##  '],
  ',': ['     ', '     ', '     ', '     ', ' ##  ', '  #  ', ' #   '],
  ':': ['     ', ' ##  ', ' ##  ', '     ', ' ##  ', ' ##  ', '     '],
  ';': ['     ', ' ##  ', ' ##  ', '     ', ' ##  ', '  #  ', ' #   '],
  '!': ['  #  ', '  #  ', '  #  ', '  #  ', '  #  ', '     ', '  #  '],
  '?': [' ### ', '#   #', '    #', '  ## ', '  #  ', '     ', '  #  '],
  "'": ['  #  ', '  #  ', ' #   ', '     ', '     ', '     ', '     '],
  '"': [' # # ', ' # # ', '     ', '     ', '     ', '     ', '     '],
  '-': ['     ', '     ', '     ', '#####', '     ', '     ', '     '],
  '(': ['   # ', '  #  ', ' #   ', ' #   ', ' #   ', '  #  ', '   # '],
  ')': [' #   ', '  #  ', '   # ', '   # ', '   # ', '  #  ', ' #   '],
  '/': ['    #', '   # ', '   # ', '  #  ', ' #   ', ' #   ', '#    '],
  '&': [' ##  ', '#  # ', '# #  ', ' #   ', '# # #', '#  # ', ' ## #'],
  '%': ['##  #', '## # ', '   # ', '  #  ', ' #   ', '# ## ', '#  ##'],
  '+': ['     ', '  #  ', '  #  ', '#####', '  #  ', '  #  ', '     '],
  '=': ['     ', '     ', '#####', '     ', '#####', '     ', '     '],
  $: ['  #  ', ' ####', '# #  ', ' ### ', '  # #', '#### ', '  #  '],
  '*': ['     ', '# # #', ' ### ', '#####', ' ### ', '# # #', '     '],
  '•': ['     ', '     ', ' ##  ', ' ##  ', '     ', '     ', '     '],
  _: ['     ', '     ', '     ', '     ', '     ', '     ', '#####'],
};
const GLYPH_W = 6; // 5 pixels + 1 spacing

function textWidth(s: string, scale: number): number {
  let w = 0;
  for (const ch of s) {
    w += GLYPH_W * scale;
  }
  return w - scale; // no trailing spacing
}
function drawText(x: number, y: number, s: string, scale: number, c: RGB): void {
  let cx = x;
  for (const ch of s) {
    const g = FONT[ch] ?? FONT['?']!;
    for (let r = 0; r < 7; r++) {
      const row = g[r]!;
      for (let col = 0; col < 5; col++) {
        if (row[col] === '#') fillRect(cx + col * scale, y + r * scale, scale, scale, c);
      }
    }
    cx += GLYPH_W * scale;
  }
}
function drawTextCentered(cx: number, y: number, s: string, scale: number, c: RGB): void {
  drawText(cx - Math.floor(textWidth(s, scale) / 2), y, s, scale, c);
}
function wrapText(s: string, maxW: number, scale: number): string[] {
  const words = s.split(' ');
  const lines: string[] = [];
  let cur = '';
  for (const word of words) {
    const trial = cur ? cur + ' ' + word : word;
    if (textWidth(trial, scale) <= maxW) {
      cur = trial;
    } else {
      if (cur) lines.push(cur);
      cur = word;
    }
  }
  if (cur) lines.push(cur);
  return lines;
}
function drawPara(x: number, y: number, s: string, maxW: number, scale: number, c: RGB, lh: number): number {
  const lines = wrapText(s, maxW, scale);
  let yy = y;
  for (const ln of lines) {
    drawText(x, yy, ln, scale, c);
    yy += lh;
  }
  return yy;
}

// ---------------------------------------------------------------- PNG encode
const CRC_TABLE: Uint32Array = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();
function crc32(buf: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]!) & 0xff]! ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function u32(n: number): Uint8Array {
  return Uint8Array.of((n >>> 24) & 0xff, (n >>> 16) & 0xff, (n >>> 8) & 0xff, n & 0xff);
}
function chunk(type: string, data: Uint8Array): Uint8Array {
  const out = new Uint8Array(12 + data.length);
  out.set(u32(data.length), 0);
  const tb = new TextEncoder().encode(type);
  out.set(tb, 4);
  out.set(data, 8);
  const crcIn = new Uint8Array(4 + data.length);
  crcIn.set(tb, 0);
  crcIn.set(data, 4);
  out.set(u32(crc32(crcIn)), 8 + data.length);
  return out;
}
function encodePng(): Uint8Array {
  const raw = new Uint8Array(H * (1 + W * 3));
  for (let y = 0; y < H; y++) {
    raw[y * (1 + W * 3)] = 0; // filter: none
    raw.set(px.subarray(y * W * 3, (y + 1) * W * 3), y * (1 + W * 3) + 1);
  }
  const ihdr = new Uint8Array(13);
  ihdr.set(u32(W), 0);
  ihdr.set(u32(H), 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // colour type RGB
  const idat = deflateSync(raw, { level: 9 });
  const sig = Uint8Array.of(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a);
  const parts = [sig, chunk('IHDR', ihdr), chunk('IDAT', idat), chunk('IEND', new Uint8Array(0))];
  const total = parts.reduce((a, p) => a + p.length, 0);
  const out = new Uint8Array(total);
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
}

// ---------------------------------------------------------------- scenes
function drawJetScene(x: number, y: number, w: number, h: number): void {
  fillRect(x, y, w, h, SKY);
  fillCircle(x + w - 52, y + 34, 22, [255, 214, 130]); // sun
  // clouds
  fillEllipse(x + 70, y + 30, 46, 12, WHITE);
  fillEllipse(x + 96, y + 24, 34, 10, WHITE);
  fillEllipse(x + w - 150, y + 96, 40, 10, WHITE);
  // sea
  const seaY = y + Math.floor(h * 0.62);
  fillRect(x, seaY, w, h - (seaY - y), SEA);
  for (let i = 0; i < 5; i++) {
    const wy = seaY + 14 + i * 16;
    for (let xx = x + 8; xx < x + w - 8; xx += 34) {
      hline(xx, wy, 18, [120, 170, 205], 2);
    }
  }
  // jet silhouette, nose to the right, banking up
  const jx = x + 40;
  const jy = y + 78;
  const jet: RGB = [30, 34, 40];
  fillTriangle(jx + 168, jy + 2, jx, jy - 10, jx, jy + 14, jet); // fuselage, nose right
  fillTriangle(jx + 66, jy + 8, jx + 92, jy + 48, jx + 114, jy + 8, jet); // main wing
  fillTriangle(jx + 6, jy - 6, jx + 20, jy - 36, jx + 40, jy - 6, jet); // tail fin
  fillTriangle(jx + 150, jy - 2, jx + 168, jy + 2, jx + 150, jy + 8, jet); // nose tip
  fillCircle(jx + 138, jy - 2, 5, [120, 170, 205]); // cockpit
  // drone boat on the water
  const bx = x + w - 120;
  const by = seaY + 44;
  fillRect(bx, by, 64, 10, [220, 60, 40]);
  fillTriangle(bx + 64, by, bx + 84, by + 5, bx + 64, by + 10, [220, 60, 40]);
  fillRect(bx + 22, by - 12, 20, 12, [40, 40, 44]);
  line(bx + 32, by - 12, bx + 32, by - 26, [40, 40, 44]);
  // dashed rescue wake
  for (let i = 0; i < 4; i++) hline(bx - 16 - i * 22, by + 4, 12, WHITE, 2);
}
function drawBallotScene(x: number, y: number, w: number, h: number): void {
  fillRect(x, y, w, h, TILE);
  // Gambia flag stripes on the wall
  fillRect(x, y, w, 12, [206, 17, 38]);
  fillRect(x, y + 12, w, 8, WHITE);
  fillRect(x, y + 20, w, 12, [0, 40, 104]);
  fillRect(x, y + 32, w, 8, WHITE);
  fillRect(x, y + 40, w, 12, [0, 122, 61]);
  // ballot drum
  const cx = x + Math.floor(w / 2);
  const top = y + 66;
  fillRect(cx - 34, top, 68, 62, [0, 122, 61]);
  fillEllipse(cx, top, 34, 10, [0, 150, 75]);
  fillEllipse(cx, top, 20, 6, [20, 20, 24]);
  fillRect(cx - 34, top + 52, 68, 6, [0, 90, 45]);
  // marbles dropping in
  fillCircle(cx - 8, top - 22, 7, [206, 17, 38]);
  fillCircle(cx + 12, top - 34, 7, [255, 200, 40]);
  fillCircle(cx + 2, top - 48, 6, [0, 40, 104]);
  // queue of marbles at the base
  const my = y + h - 22;
  const cols: RGB[] = [[206, 17, 38], [255, 200, 40], [0, 40, 104], [0, 122, 61]];
  for (let i = 0; i < 8; i++) fillCircle(x + 14 + i * 12, my, 5, cols[i % 4]!);
}
function drawScalesScene(x: number, y: number, w: number, h: number): void {
  fillRect(x, y, w, h, TILE);
  const cx = x + Math.floor(w / 2);
  const cy = y + Math.floor(h / 2) + 6;
  const s = 30;
  const col: RGB = NAVY;
  vline(cx - 2, cy - s - 8, 2 * s + 8, col, 5);
  hline(cx - s, cy - s, 2 * s, col, 4);
  fillCircle(cx, cy - s - 6, 6, col);
  for (const sx of [cx - s, cx + s]) {
    vline(sx - 1, cy - s + 2, 26, col, 3);
    fillTriangle(sx - 18, cy + 24, sx + 18, cy + 24, sx, cy + 44, col);
  }
  hline(cx - 26, cy + 46, 52, col, 4);
}
function drawWhiteHouseScene(x: number, y: number, w: number, h: number): void {
  fillRect(x, y, w, h, TILE);
  const cx = x + Math.floor(w / 2);
  const base = y + h - 14;
  const col: RGB = NAVY;
  // main block + dome
  fillRect(cx - 40, base - 46, 80, 46, col);
  fillCircle(cx, base - 46, 24, col);
  // columns
  for (const off of [-30, -10, 10, 30]) fillRect(cx + off - 3, base - 38, 6, 38, WHITE);
  // flag
  vline(cx, base - 84, 26, col, 3);
  fillTriangle(cx + 2, base - 84, cx + 2, base - 70, cx + 20, base - 77, RED);
  // wings
  fillRect(cx - 62, base - 30, 22, 30, col);
  fillRect(cx + 40, base - 30, 22, 30, col);
}
function drawTunnelScene(x: number, y: number, w: number, h: number): void {
  fillRect(x, y, w, h, [52, 52, 56]);
  // tunnel mouth
  const cx = x + Math.floor(w / 2);
  const base = y + h - 10;
  fillRect(cx - 42, base - 58, 84, 58, [20, 20, 24]);
  fillCircle(cx, base - 58, 42, [20, 20, 24]);
  fillRect(cx - 42, base - 58, 84, 10, [20, 20, 24]);
  // road
  fillRect(x, base - 6, w, 6, [120, 120, 124]);
  hline(x + 8, base - 3, 10, [255, 220, 60], 2);
  hline(x + w - 18, base - 3, 10, [255, 220, 60], 2);
  // flames
  const fy = base - 52;
  fillTriangle(cx - 22, fy + 34, cx - 8, fy - 6, cx + 2, fy + 34, [224, 90, 20]);
  fillTriangle(cx - 6, fy + 34, cx + 10, fy - 16, cx + 24, fy + 34, [240, 150, 30]);
  fillTriangle(cx + 2, fy + 34, cx + 12, fy + 4, cx + 22, fy + 34, [255, 214, 90]);
  // smoke
  fillCircle(cx - 30, fy - 12, 8, [150, 150, 152]);
  fillCircle(cx + 26, fy - 22, 10, [170, 170, 172]);
}

// ---------------------------------------------------------------- stories
type Story = {
  cat: string;
  color: RGB;
  scene: (x: number, y: number, w: number, h: number) => void;
  head: string;
  body: string;
  source: string;
};

const LEAD: Story = {
  cat: 'STRAIT OF HORMUZ',
  color: NAVY,
  scene: drawJetScene,
  head: 'F-16 DOWN NEAR HORMUZ; PILOT RESCUED',
  body: 'A US Air Force F-16 went down near the Strait of Hormuz on Friday and its pilot was rescued from the sea by an unmanned drone boat, US Central Command said. The cause is under investigation. Early indications point to a possible shoot-down, while Iran\'s state broadcaster said early on Saturday the jet was hit by friendly fire.',
  source: 'CNN / Wall Street Journal',
};

const GRID: Story[] = [
  {
    cat: 'THE GAMBIA',
    color: [0, 122, 61],
    scene: drawBallotScene,
    head: 'BARROW SEEKS THIRD TERM IN GAMBIA',
    body: 'Gambians voted on Saturday, with Barrow favoured to win a third term. Results due Sunday night.',
    source: 'Reuters',
  },
  {
    cat: 'UNITED STATES',
    color: NAVY,
    scene: drawScalesScene,
    head: 'HASAN EXECUTED BY FIRING SQUAD',
    body: 'Nidal Hasan, who killed 13 at Fort Hood in 2009, was put to death on Saturday.',
    source: 'USA TODAY',
  },
  {
    cat: 'WHITE HOUSE',
    color: [120, 40, 40],
    scene: drawWhiteHouseScene,
    head: 'TRUMP NAMES WALTZ PRESS SECRETARY',
    body: 'Trump has picked UN Ambassador Mike Waltz as his next press secretary, starting 1 January 2027.',
    source: 'Associated Press',
  },
  {
    cat: 'CHINA',
    color: [140, 60, 20],
    scene: drawTunnelScene,
    head: 'TUNNEL FIRE IN CHINA KILLS 26',
    body: 'A lorry caught fire inside a highway tunnel in Guangdong, killing 26 people, Chinese state media reported.',
    source: 'Xinhua',
  },
];

const ALSO =
  'ALSO ON 6 DECEMBER:  US economy shed 6,000 jobs in November  •  Ex-Trump adviser John Bolton jailed for six months  •  MI6 chief: Russian war deaths pass 600,000  •  King Charles hosts AI leaders at Dumfries House';

// ---------------------------------------------------------------- layout
function drawCard(x: number, y: number, w: number, h: number, st: Story, big: boolean): void {
  fillRect(x, y, w, h, CARD);
  rect(x, y, w, h, RULE, 2);
  // category bar (source line only when the bar is wide enough)
  fillRect(x, y, w, 30, st.color);
  drawText(x + 12, y + 9, st.cat, 2, WHITE);
  if (big) {
    const src = `Source: ${st.source} - 6 December 2026`;
    const srcW = textWidth(src, 2);
    drawText(x + w - 12 - srcW, y + 9, src, 2, [220, 225, 235]);
  }
}

function main(): void {
  fill(PAPER);

  // ---- masthead ----
  fillRect(0, 0, W, 140, NAVY);
  drawTextCentered(512, 16, 'THE WORLD IN ONE DAY', 3, GOLD);
  drawTextCentered(512, 52, 'SUNDAY, 6 DECEMBER 2026', 5, WHITE);
  drawTextCentered(512, 108, 'World news - one day, one image', 2, [200, 205, 220]);
  fillRect(0, 140, W, 5, RED);

  // ---- lead story ----
  const lx = 24;
  const ly = 162;
  const lw = 976;
  const lh = 246;
  drawCard(lx, ly, lw, lh, LEAD, true);
  const sceneW = 320;
  const sceneH = 196;
  LEAD.scene(lx + 12, ly + 38, sceneW, sceneH);
  const tx = lx + 12 + sceneW + 16;
  const tw = lw - 12 - sceneW - 16 - 14;
  const leadHead = wrapText(LEAD.head, tw, 4);
  let lhy = ly + 42;
  for (const ln of leadHead) {
    drawText(tx, lhy, ln, 4, INK);
    lhy += 34;
  }
  drawPara(tx, lhy + 8, LEAD.body, tw, 2, BODY, 17);

  // ---- grid: 2 cols x 2 rows ----
  const gx = 24;
  const gy = 424;
  const pw = 480;
  const ph = 204;
  const gap = 16;
  for (let i = 0; i < GRID.length; i++) {
    const st = GRID[i]!;
    const x = gx + (i % 2) * (pw + gap);
    const y = gy + Math.floor(i / 2) * (ph + gap);
    drawCard(x, y, pw, ph, st, false);
    const ix = x + 12;
    const iy = y + 42;
    st.scene(ix, iy, 96, 96);
    const tx2 = x + 122;
    const tw2 = pw - 122 - 14;
    const headLines = wrapText(st.head, tw2, 3);
    if (headLines.length > 2) console.error(`WARN headline wraps to ${headLines.length} lines: ${st.head}`);
    let hy = y + 44;
    for (const ln of headLines.slice(0, 2)) {
      drawText(tx2, hy, ln, 3, INK);
      hy += 26;
    }
    const bodyEnd = drawPara(tx2, hy + 4, st.body, tw2, 2, BODY, 17);
    if (bodyEnd > y + ph - 26) console.error(`WARN body overflows card: ${st.head} (ends ${bodyEnd}, card ends ${y + ph})`);
    drawText(x + 12, y + ph - 22, `Source: ${st.source} - 6 Dec 2026`, 2, MUTED);
  }

  // ---- also strip ----
  const ay = 848;
  fillRect(24, ay, 976, 74, [232, 228, 218]);
  rect(24, ay, 976, 74, RULE, 2);
  drawPara(40, ay + 12, ALSO, 976 - 32, 2, BODY, 22);

  // ---- footer ----
  drawTextCentered(
    512,
    946,
    'Reported 5-6 December 2026  •  Sources: CNN, Reuters, USA TODAY, AP, Xinhua',
    2,
    MUTED,
  );
  drawTextCentered(512, 972, 'All stories dated Sunday, 6 December 2026', 2, MUTED);

  const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
  mkdirSync(outDir, { recursive: true });
  const png = encodePng();
  writeFileSync(join(outDir, 'entry.png'), png);
  console.error(`wrote ${join(outDir, 'entry.png')} (${png.length} bytes, ${W}x${H})`);
}

main();
