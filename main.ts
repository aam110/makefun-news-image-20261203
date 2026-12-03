// Thursday 3 December 2026 — the world on one page.
// One 1024x1024 PNG, drawn in code from embedded story data.
// Node stdlib only. Own PNG encoder. No network, no clock, no chance.
import { writeFileSync, mkdirSync } from "node:fs";
import { deflateSync } from "node:zlib";
import { GLYPHS, KERN, ASCENT } from "./glyphs.ts";

const W = 1024;
const H = 1024;
const OUT = (process.env.MAKEFUN_OUTPUT_DIR || "/tmp/news-out") + "/entry.png";

// ---------- palette ----------
const PAPER = [247, 243, 234];
const INK = [26, 26, 26];
const NAVY = [20, 38, 77];
const RED = [179, 32, 44];
const GREEN = [30, 122, 52];
const AMBER = [146, 96, 0];
const GOLD = [201, 162, 39];
const GREY = [90, 86, 78];
const LINE = [120, 112, 96];
const SKY = [214, 228, 238];
const CREAM2 = [255, 252, 244];

// ---------- canvas ----------
const buf = Buffer.alloc(W * H * 4, 255);
function px(x: number, y: number, c: number[]): void {
  if (x < 0 || y < 0 || x >= W || y >= H) return;
  const o = (y * W + x) * 4;
  buf[o] = c[0]; buf[o + 1] = c[1]; buf[o + 2] = c[2]; buf[o + 3] = 255;
}
function rect(x: number, y: number, w: number, h: number, c: number[]): void {
  const x0 = Math.max(0, Math.round(x)), y0 = Math.max(0, Math.round(y));
  const x1 = Math.min(W, Math.round(x + w)), y1 = Math.min(H, Math.round(y + h));
  for (let yy = y0; yy < y1; yy++) {
    let o = (yy * W + x0) * 4;
    for (let xx = x0; xx < x1; xx++) {
      buf[o] = c[0]; buf[o + 1] = c[1]; buf[o + 2] = c[2]; buf[o + 3] = 255;
      o += 4;
    }
  }
}
function hline(x: number, y: number, w: number, c: number[]): void { rect(x, y, w, 1, c); }
function vline(x: number, y: number, h: number, c: number[]): void { rect(x, y, 1, h, c); }
function frame(x: number, y: number, w: number, h: number, c: number[], t = 1): void {
  rect(x, y, w, t, c); rect(x, y + h - t, w, t, c);
  rect(x, y, t, h, c); rect(x + w - t, y, t, h, c);
}
// even-odd scanline fill of one flat polygon [x0,y0,x1,y1,...]
function fillPoly(poly: number[], c: number[]): void {
  const n = poly.length / 2;
  if (n < 3) return;
  let minY = 1e9, maxY = -1e9;
  for (let i = 0; i < n; i++) { const y = poly[i * 2 + 1]; if (y < minY) minY = y; if (y > maxY) maxY = y; }
  const y0 = Math.max(0, Math.ceil(minY)), y1 = Math.min(H - 1, Math.floor(maxY));
  for (let y = y0; y <= y1; y++) {
    const yc = y + 0.5;
    const xs: number[] = [];
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      const x0 = poly[i * 2], y0b = poly[i * 2 + 1];
      const x1 = poly[j * 2], y1b = poly[j * 2 + 1];
      if ((y0b <= yc && y1b > yc) || (y1b <= yc && y0b > yc)) {
        xs.push(x0 + (yc - y0b) * (x1 - x0) / (y1b - y0b));
      }
    }
    xs.sort((a, b) => a - b);
    for (let k = 0; k + 1 < xs.length; k += 2) {
      const xa = Math.max(0, Math.ceil(xs[k])), xb = Math.min(W - 1, Math.floor(xs[k + 1]));
      for (let x = xa; x <= xb; x++) px(x, y, c);
    }
  }
}
function poly(pts: [number, number][], c: number[]): void {
  const flat: number[] = [];
  for (const p of pts) flat.push(p[0], p[1]);
  fillPoly(flat, c);
}
function circle(cx: number, cy: number, r: number, c: number[]): void {
  const pts: [number, number][] = [];
  const steps = Math.max(16, Math.round(r * 2.4));
  for (let i = 0; i < steps; i++) {
    const a = (i / steps) * Math.PI * 2;
    pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]);
  }
  poly(pts, c);
}
function ring(cx: number, cy: number, r: number, t: number, c: number[]): void {
  circle(cx, cy, r, c);
  circle(cx, cy, Math.max(0, r - t), PAPER);
}
function thickLine(x0: number, y0: number, x1: number, y1: number, t: number, c: number[]): void {
  const dx = x1 - x0, dy = y1 - y0;
  const len = Math.hypot(dx, dy) || 1;
  const nx = (-dy / len) * t / 2, ny = (dx / len) * t / 2;
  poly([[x0 + nx, y0 + ny], [x1 + nx, y1 + ny], [x1 - nx, y1 - ny], [x0 - nx, y0 - ny]], c);
}
function shade(c: number[], f: number): number[] {
  return [Math.round(c[0] * f), Math.round(c[1] * f), Math.round(c[2] * f)];
}
function blend(a: number[], b: number[], t: number): number[] {
  return [Math.round(a[0] + (b[0] - a[0]) * t), Math.round(a[1] + (b[1] - a[1]) * t), Math.round(a[2] + (b[2] - a[2]) * t)];
}

// ---------- text (real embedded font outlines, with kerning) ----------
type FontName = "serif" | "serifBold" | "serifItalic" | "display" | "sans" | "sansBold";
function glyphFor(font: FontName, ch: string) {
  return GLYPHS[font][ch] || GLYPHS[font]["?"] || null;
}
function textW(font: FontName, size: number, s: string): number {
  let w = 0;
  for (let i = 0; i < s.length; i++) {
    const g = glyphFor(font, s[i]);
    if (!g) continue;
    w += (g.a * size) / 1000;
    if (i + 1 < s.length) {
      const k = (KERN[font] || {})[s[i] + s[i + 1]];
      if (k) w += (k * size) / 1000;
    }
  }
  return w;
}
function drawGlyph(font: FontName, ch: string, x: number, yTop: number, size: number, c: number[]): number {
  const g = glyphFor(font, ch);
  if (!g) return 0;
  const s = size / 1000;
  // gather all polygon edges, fill even-odd per scanline; every contour
  // closes back to its first vertex (the closing edge counts)
  const edges: [number, number, number, number][] = [];
  let minY = 1e9, maxY = -1e9;
  for (const p of g.p) {
    const nv = p.length / 2;
    for (let i = 0; i < nv; i++) {
      const j = (i + 1) % nv;
      const x0 = x + p[i * 2] * s, y0 = yTop + p[i * 2 + 1] * s;
      const x1 = x + p[j * 2] * s, y1 = yTop + p[j * 2 + 1] * s;
      edges.push([x0, y0, x1, y1]);
      if (y0 < minY) minY = y0; if (y0 > maxY) maxY = y0;
      if (y1 < minY) minY = y1; if (y1 > maxY) maxY = y1;
    }
  }
  const y0 = Math.max(0, Math.ceil(minY)), y1 = Math.min(H - 1, Math.floor(maxY));
  for (let y = y0; y <= y1; y++) {
    const yc = y + 0.5;
    const xs: number[] = [];
    for (const e of edges) {
      if ((e[1] <= yc && e[3] > yc) || (e[3] <= yc && e[1] > yc)) {
        xs.push(e[0] + (yc - e[1]) * (e[2] - e[0]) / (e[3] - e[1]));
      }
    }
    xs.sort((a, b) => a - b);
    for (let k = 0; k + 1 < xs.length; k += 2) {
      const xa = Math.max(0, Math.ceil(xs[k])), xb = Math.min(W - 1, Math.floor(xs[k + 1]));
      for (let xx = xa; xx <= xb; xx++) px(xx, y, c);
    }
  }
  return (g.a * size) / 1000;
}
function drawText(x: number, yTop: number, s: string, font: FontName, size: number, c: number[], align: "l" | "c" | "r" = "l", track = 0): number {
  const w = textW(font, size, s) + track * Math.max(0, s.length - 1);
  let cx = align === "c" ? x - w / 2 : align === "r" ? x - w : x;
  // glyph outlines are baseline-relative: the baseline sits one ascent
  // below the top of the line box
  const base = yTop + ((ASCENT[font] || 900) * size) / 1000;
  for (let i = 0; i < s.length; i++) {
    cx += drawGlyph(font, s[i], cx, base, size, c);
    if (i + 1 < s.length) {
      const k = (KERN[font] || {})[s[i] + s[i + 1]];
      if (k) cx += (k * size) / 1000;
    }
    cx += track;
  }
  return w;
}
function wrap(s: string, font: FontName, size: number, maxW: number): string[] {
  const words = s.split(" ");
  const lines: string[] = [];
  let cur = "";
  for (const w of words) {
    const test = cur ? cur + " " + w : w;
    if (textW(font, size, test) <= maxW || !cur) cur = test;
    else { lines.push(cur); cur = w; }
  }
  if (cur) lines.push(cur);
  return lines;
}
function block(x: number, yTop: number, s: string, font: FontName, size: number, c: number[], maxW: number, lh: number): number {
  const lines = wrap(s, font, size, maxW);
  for (let i = 0; i < lines.length; i++) drawText(x, yTop + i * lh, lines[i], font, size, c);
  return yTop + lines.length * lh;
}

// ---------- PNG encoder ----------
const CRC_TABLE = (() => {
  const t = new Int32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c;
  }
  return t;
})();
function crc32(b: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < b.length; i++) c = CRC_TABLE[(c ^ b[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type: string, data: Buffer): Buffer {
  const out = Buffer.alloc(12 + data.length);
  out.writeUInt32BE(data.length, 0);
  out.write(type, 4, "ascii");
  data.copy(out, 8);
  out.writeUInt32BE(crc32(Buffer.concat([Buffer.from(type, "ascii"), data])), 8 + data.length);
  return out;
}
function writePNG(): void {
  const raw = Buffer.alloc(H * (1 + W * 3));
  for (let y = 0; y < H; y++) {
    raw[y * (1 + W * 3)] = 0;
    for (let x = 0; x < W; x++) {
      const s = (y * W + x) * 4, d = y * (1 + W * 3) + 1 + x * 3;
      raw[d] = buf[s]; raw[d + 1] = buf[s + 1]; raw[d + 2] = buf[s + 2];
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(W, 0); ihdr.writeUInt32BE(H, 4);
  ihdr[8] = 8; ihdr[9] = 2; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  const png = Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr),
    chunk("IDAT", deflateSync(raw, { level: 9 })),
    chunk("IEND", Buffer.alloc(0)),
  ]);
  mkdirSync(process.env.MAKEFUN_OUTPUT_DIR || "/tmp/news-out", { recursive: true });
  writeFileSync(OUT, png);
}

// ---------- story data (all verified as 3 Dec 2026, see report) ----------
type Status = "OFFICIAL" | "CONFIRMED" | "REPORTED" | "CLAIM";
type Story = {
  n: number; region: string; tag: string; head: string; body: string;
  src: string; status: Status; art: string;
};
const HEROES: Story[] = [
  {
    n: 1, region: "East Asia", tag: "BEIJING \u00b7 EAST ASIA \u00b7 STATE VISIT",
    head: "Kim's Beijing visit winds down; return home expected today",
    body: "Seoul's spy agency expects Kim back in Pyongyang on Thu 3 Dec, after tea with Xi at Zhongnanhai on Wed. It is the first state visit by a North Korean leader since 1982.",
    src: "Yonhap via BBC \u00b7 Reuters \u00b7 Xinhua", status: "REPORTED", art: "train",
  },
  {
    n: 2, region: "South Asia", tag: "NEW DELHI \u00b7 SOUTH ASIA \u00b7 PARLIAMENT",
    head: "India votes on redrawing its parliament",
    body: "Rajya Sabha votes electronically today after a 16-hour debate. Lok Sabha passed the package 363-166 on 1 Dec; the government needs 163 of 244 and holds about 152.",
    src: "JagranJosh \u00b7 The Hindu \u00b7 LiveLaw", status: "CONFIRMED", art: "chart",
  },
  {
    n: 3, region: "North America", tag: "CALIFORNIA \u00b7 NORTH AMERICA \u00b7 STORM",
    head: "California counts the cost of the record storm",
    body: "Ventura County dries out after the 1 Dec storm: 190 homes evacuated in Camarillo Springs, 200+ rescues, one man presumed dead. Records set 1 Dec; clean-up 3 Dec.",
    src: "VC Star \u00b7 NWS \u00b7 Weatherboy", status: "CONFIRMED", art: "rain",
  },
];
const MEDIUMS: Story[] = [
  {
    n: 4, region: "North America", tag: "US \u00b7 SPORT",
    head: "Baseball locked out as salary-cap fight freezes the game",
    body: "Lockout began 00:01 ET Wed 2 Dec; day two, no talks set.",
    src: "NY Post \u00b7 ESPN", status: "CONFIRMED", art: "mlb",
  },
  {
    n: 5, region: "Culture", tag: "MIAMI \u00b7 CULTURE",
    head: "Pantone paints Miami aqua for 2027",
    body: "Colour of the Year opens at the Rubell Museum on 3 Dec; announced 1 Dec.",
    src: "Hypebeast \u00b7 People", status: "CONFIRMED", art: "pantone",
  },
  {
    n: 6, region: "Culture", tag: "TECH",
    head: "Meta's $299 Muse Charm reaches stores today",
    body: "Pocket AI companion for the Muse agent; orders opened 1 Dec, in Meta stores from Thu 3 Dec.",
    src: "MacRumors \u00b7 TechCrunch", status: "CONFIRMED", art: "charm",
  },
  {
    n: 7, region: "Middle East", tag: "GENEVA \u00b7 UN",
    head: "UN finds Israel committed war crimes in Lebanon",
    body: "Published Tue 1 Dec; reasonable grounds. Hezbollah attacks also war crimes.",
    src: "OHCHR \u00b7 Al Jazeera", status: "REPORTED", art: "un",
  },
  {
    n: 8, region: "Middle East", tag: "TEHRAN \u00b7 CLAIM",
    head: "Iran \u2018used Starlink in attacks on US forces\u2019",
    body: "Washington Post report in today's press; single-sourced and unverified.",
    src: "Washington Post via Air Media", status: "CLAIM", art: "starlink",
  },
  {
    n: 9, region: "Middle East", tag: "GAZA \u00b7 AID",
    head: "Two MSF staff killed in strike on Gaza clinic",
    body: "MSF says a drone hit its marked clinic; IDF calls the two men Hamas operatives.",
    src: "MSF \u00b7 America Mornings", status: "REPORTED", art: "msf",
  },
  {
    n: 10, region: "North America", tag: "TEXAS \u00b7 COURTS",
    head: "Judge halts Nidal Hasan firing-squad execution",
    body: "Federal judge temporarily blocks the execution, today's press reports.",
    src: "The Air Media", status: "REPORTED", art: "court",
  },
  {
    n: 11, region: "Latin America", tag: "SOUTH ATLANTIC",
    head: "Tribunal rejects bid to halt Falklands oil drilling",
    body: "Argentina's request against UK-led drilling is rejected, today's press reports.",
    src: "The Air Media", status: "REPORTED", art: "rig",
  },
  {
    n: 12, region: "Middle East", tag: "WEST BANK \u00b7 FAITH",
    head: "Settlers set fire to churches in the West Bank",
    body: "Attacks on Palestinian churches reported; Pope Leo XIV condemned them on 2 Dec.",
    src: "The Air Media \u00b7 WH News", status: "REPORTED", art: "church",
  },
  {
    n: 13, region: "South Asia", tag: "CRICKET",
    head: "India-New Zealand Test drawn; series ends 0-0",
    body: "Rain seals the draw; KL Rahul is Player of the Series. Sealed 2 Dec.",
    src: "JagranJosh", status: "REPORTED", art: "cricket",
  },
];
const LINERS: { n: number; text: string; src: string; status: Status }[] = [
  { n: 14, text: "Abu Dhabi Grand Prix concludes the 2026 Formula 1 season on 6 Dec; build-up runs on 3 Dec.", src: "news-world", status: "REPORTED" },
  { n: 15, text: "Sensex falls 852 points to 83,630 and Nifty to 25,670, a second straight day down.", src: "JagranJosh", status: "CONFIRMED" },
  { n: 16, text: "Ex-Israeli military chief Gadi Eisenkot is close to forming a new coalition government as prime minister.", src: "JagranJosh", status: "REPORTED" },
  { n: 17, text: "Canadian government networks suffer suspected AI-enabled cyberattacks; a foreign-affairs portal is breached.", src: "JagranJosh", status: "REPORTED" },
  { n: 18, text: "Tata Sons approves a Rs 11,500 crore infusion for Air India after a Rs 22,238 crore annual loss.", src: "JagranJosh", status: "CONFIRMED" },
  { n: 19, text: "Brent crude climbs above $96 a barrel on Hormuz shipping fears.", src: "JagranJosh", status: "REPORTED" },
  { n: 20, text: "Oxford names \u2018slopaganda\u2019 its Word of the Year 2026, for AI-made propaganda; the choice was announced 1 Dec.", src: "JagranJosh", status: "REPORTED" },
  { n: 21, text: "Duterte trial: relatives of slain Filipinos watch proceedings.", src: "NY Times", status: "REPORTED" },
  { n: 22, text: "Ukrainian women raped by Russian soldiers seek justice.", src: "NY Times", status: "REPORTED" },
  { n: 23, text: "Russian strikes, including on an opera house, kill civilians in Kyiv.", src: "NY Times", status: "REPORTED" },
  { n: 24, text: "Trump condemns the decision to strip John Wayne's name from a California airport.", src: "NY Times \u00b7 BBC", status: "REPORTED" },
  { n: 25, text: "US considers a new Arctic strategy pushing allies to raise security spending.", src: "BBC", status: "REPORTED" },
  { n: 26, text: "Hundreds feared dead in a boat incident off Mauritania.", src: "BBC", status: "REPORTED" },
  { n: 27, text: "Chinese cuisine gains UNESCO cultural heritage status.", src: "BBC", status: "REPORTED" },
  { n: 28, text: "Spotify Wrapped: this year's streaming stats land.", src: "BBC", status: "REPORTED" },
  { n: 29, text: "Ford recalls more than 700,000 cars over possible carbon-monoxide leaks.", src: "BBC", status: "REPORTED" },
  { n: 30, text: "Duke and Duchess of Sussex denied extra police protection.", src: "BBC", status: "REPORTED" },
  { n: 31, text: "Albania's capital erupts in clashes as protesters demand Rama's resignation.", src: "WH News", status: "REPORTED" },
  { n: 32, text: "Colombia: alias Jimmy Martinez surrenders to authorities after sustained pressure.", src: "news-world", status: "REPORTED" },
  { n: 33, text: "Sanctioned oil tankers list Batumi as destination but never enter Georgian waters \u2014 7 ships, Sep-Nov.", src: "news-world", status: "REPORTED" },
  { n: 34, text: "Oslo University Hospital turns away 50 pregnant women a week over capacity.", src: "news-world", status: "REPORTED" },
  { n: 35, text: "\u2018Hanuman Ansh\u2019 grosses over Rs 450 crore worldwide.", src: "news-world", status: "REPORTED" },
  { n: 36, text: "Student stabbed near Shalimar Bagh metro station after a school dispute.", src: "news-world", status: "REPORTED" },
  { n: 37, text: "PM Kisan 25th instalment expected Feb 2027 after the 24th on 30 Oct.", src: "news-world", status: "REPORTED" },
  { n: 38, text: "Indian equity markets fall as crude rises and the RBI decision looms.", src: "news-world", status: "REPORTED" },
  { n: 39, text: "US Justice Dept's preliminary comments on the Union Pacific-Norfolk Southern merger are due 3 Dec.", src: "Akros", status: "CONFIRMED" },
  { n: 40, text: "BNSF and Union Pacific must file a joint schedule by 3 Dec in the rail dispatching review.", src: "Akros", status: "CONFIRMED" },
  { n: 41, text: "US Supreme Court weighs state bans on assault-style rifles.", src: "BBC", status: "REPORTED" },
];
const REGIONS: { name: string; count: number; color: number[] }[] = [
  { name: "EAST ASIA", count: 1, color: [179, 32, 44] },
  { name: "SOUTH ASIA", count: 8, color: [217, 123, 0] },
  { name: "MIDDLE EAST", count: 5, color: [107, 63, 160] },
  { name: "EUROPE", count: 6, color: [31, 78, 121] },
  { name: "NORTH AMERICA", count: 10, color: [30, 122, 52] },
  { name: "LATIN AMERICA", count: 2, color: [14, 122, 107] },
  { name: "AFRICA", count: 1, color: [138, 90, 0] },
  { name: "SE ASIA", count: 1, color: [163, 62, 122] },
  { name: "CULTURE \u00b7 GLOBAL", count: 7, color: [68, 68, 68] },
];
const STATUS_COLOR: Record<Status, number[]> = {
  OFFICIAL: NAVY, CONFIRMED: GREEN, REPORTED: AMBER, CLAIM: RED,
};
const STATUS_BG: Record<Status, number[]> = {
  OFFICIAL: [20, 38, 77], CONFIRMED: [30, 122, 52], REPORTED: [245, 215, 110], CLAIM: [179, 32, 44],
};
function statusPill(x: number, y: number, s: Status): number {
  const w = textW("sansBold", 8, s) + 10;
  rect(x, y, w, 12, STATUS_BG[s]);
  drawText(x + 5, y - 4, s, "sansBold", 8, s === "REPORTED" ? [60, 45, 0] : [255, 255, 255]);
  return w;
}
function numBadge(x: number, y: number, n: number, r = 11): void {
  circle(x + r, y + r, r, NAVY);
  const t = String(n);
  drawText(x + r, y + r - 6, t, "sansBold", n < 10 ? 11 : 9, [255, 255, 255], "c");
}

// ---------- illustrations (one dominant subject per scene) ----------
// HERO 1 — SCENE: armoured train at the Great Hall, dusk
function artTrain(x: number, y: number, w: number, h: number): void {
  rect(x, y, w, h, [24, 42, 74]);
  for (let i = 0; i < 5; i++) rect(x, y + 8 + i * 7, w, 4, blend([24, 42, 74], [214, 122, 48], i / 5));
  circle(x + w - 42, y + 26, 15, [232, 178, 90]);
  // Great Hall silhouette, rising behind the train
  const gy = y + h - 88;
  rect(x + 18, gy, w - 36, 88, [232, 220, 196]);
  rect(x + 10, gy - 8, w - 20, 8, [179, 32, 44]);
  for (let i = 0; i < 8; i++) rect(x + 30 + i * 34, gy + 8, 10, 70, [200, 186, 158]);
  rect(x + 18, gy + 80, w - 36, 8, [200, 186, 158]);
  // flags
  for (const fx of [x + 26, x + w - 34]) {
    vline(fx, gy - 22, 22, INK);
    poly([[fx, gy - 22], [fx + 18, gy - 17], [fx, gy - 12]], RED);
  }
  // the armoured train — the dominant subject
  const ty = y + h - 44;
  rect(x + 6, ty, w - 12, 36, [26, 64, 44]);
  rect(x + 6, ty, w - 12, 5, [201, 162, 39]);
  rect(x + 6, ty + 10, w - 12, 3, [201, 162, 39]);
  for (let i = 0; i < 7; i++) rect(x + 22 + i * 40, ty + 16, 24, 11, [255, 214, 130]);
  poly([[x + w - 12, ty], [x + w - 12, ty + 36], [x + w - 34, ty + 36], [x + w - 34, ty + 6]], [18, 48, 32]);
  rect(x + w - 30, ty + 13, 16, 10, [255, 214, 130]);
  for (let i = 0; i < 6; i++) { circle(x + 30 + i * 50, ty + 40, 5, INK); circle(x + 30 + i * 50, ty + 40, 2, GREY); }
  rect(x, ty + 46, w, 3, [60, 56, 48]);
}
// HERO 2 — CHART: Lok Sabha bars + Rajya Sabha threshold
function artChart(x: number, y: number, w: number, h: number): void {
  rect(x, y, w, h, CREAM2);
  drawText(x + 8, y + 4, "LOK SABHA 1 DEC \u2014 VOTES CAST 529", "sansBold", 9, GREY);
  const bx = x + 66, bw = w - 150;
  const fW = Math.round(bw * 363 / 400), aW = Math.round(bw * 166 / 400);
  rect(bx, y + 18, fW, 16, GREEN);
  drawText(x + 8, y + 21, "FOR", "sansBold", 10, INK);
  drawText(bx + fW + 6, y + 21, "363", "serifBold", 13, GREEN);
  rect(bx, y + 36, aW, 16, RED);
  drawText(x + 8, y + 39, "AGAINST", "sansBold", 10, INK);
  drawText(bx + aW + 6, y + 39, "166", "serifBold", 13, RED);
  hline(x + 8, y + 58, w - 16, LINE);
  drawText(x + 8, y + 62, "RAJYA SABHA TODAY \u2014 NEEDS 163 OF 244", "sansBold", 9, GREY);
  const nW = Math.round(bw * 152 / 180), tX = bx + Math.round(bw * 163 / 180);
  rect(bx, y + 76, nW, 14, NAVY);
  drawText(x + 8, y + 78, "NDA 152", "sansBold", 10, INK);
  rect(tX - 1, y + 72, 3, 22, RED);
  drawText(tX + 5, y + 78, "163 \u00b7 GAP 11", "serifBold", 12, RED);
}
// HERO 3 — DIAGRAM: rainfall record bars + washed road
function artRain(x: number, y: number, w: number, h: number): void {
  rect(x, y, w, h, [216, 230, 240]);
  const bars: [string, number, number[]][] = [
    ["THOUSAND OAKS", 9.6, [20, 38, 77]],
    ["CAMARILLO", 3.9, [31, 78, 121]],
    ["DOWNTOWN LA", 2.5, [90, 130, 170]],
  ];
  const base = y + h - 30, maxH = 48;
  const bw = 52, gap = (w - 3 * bw - 32) / 2;
  bars.forEach((b, i) => {
    const bx = x + 16 + i * (bw + gap);
    const bh = Math.round(maxH * b[1] / 10);
    rect(bx, base - bh, bw, bh, b[2]);
    drawText(bx + bw / 2, base - bh - 15, String(b[1]), "serifBold", 13, b[2], "c");
    drawText(bx + bw / 2, base + 4, b[0], "sansBold", 8, INK, "c");
  });
  // old-record dashed line at 6.3 in
  const ry = base - Math.round(maxH * 6.3 / 10);
  for (let xx = x + 8; xx < x + w - 8; xx += 10) hline(xx, ry, 6, RED);
  drawText(x + w - 8, ry - 12, "OLD RECORD 6.3", "sansBold", 8, RED, "r");
  // washed-out road strip at the bottom
  rect(x, base + 18, w, 16, [90, 84, 72]);
  poly([[x + 40, base + 18], [x + 90, base + 18], [x + 60, base + 34], [x + 20, base + 34]], [60, 56, 48]);
  for (let i = 0; i < 8; i++) circle(x + 14 + i * 38, base + 26, 2, [120, 150, 180]);
}
// ---------- medium scenes ----------
function artMlb(x: number, y: number, w: number, h: number): void {
  rect(x, y, w, h, [20, 38, 77]);
  poly([[x, y + h], [x + w / 2, y + 6], [x + w, y + h]], [40, 64, 110]);
  rect(x + 8, y + h - 22, w - 16, 22, [30, 90, 50]);
  for (let i = 0; i < 5; i++) vline(x + 22 + i * 34, y + 14, h - 14, [200, 200, 200]);
  rect(x + w / 2 - 16, y + h - 34, 32, 20, [201, 162, 39]);
  circle(x + w / 2, y + h - 24, 7, [179, 32, 44]);
  circle(x + w - 18, y + 12, 9, [255, 255, 255]);
  thickLine(x + w - 24, y + 8, x + w - 12, y + 16, 1, RED);
}
function artPantone(x: number, y: number, w: number, h: number): void {
  rect(x, y, w, h, [24, 164, 170]);
  for (let i = 0; i < 4; i++) {
    poly([[x + i * 46, y + h], [x + 20 + i * 46, y + h - 26], [x + 46 + i * 46, y + h]], blend([24, 164, 170], [255, 255, 255], 0.25 + i * 0.12));
  }
  rect(x + 10, y + 8, 62, 18, [255, 255, 255]);
  drawText(x + 14, y + 11, "14-4812", "sansBold", 10, [24, 120, 126]);
  circle(x + w - 22, y + 14, 10, [255, 255, 255]);
}
function artCharm(x: number, y: number, w: number, h: number): void {
  rect(x, y, w, h, [236, 228, 250]);
  circle(x + w / 2, y + 8, 8, [120, 110, 130]);
  rect(x + w / 2 - 30, y + 12, 60, h - 20, [36, 36, 44]);
  rect(x + w / 2 - 24, y + 18, 48, h - 32, [90, 200, 210]);
  circle(x + w / 2 - 10, y + h / 2 - 4, 5, INK);
  circle(x + w / 2 + 10, y + h / 2 - 4, 5, INK);
  poly([[x + w / 2 - 12, y + h / 2 + 6], [x + w / 2 + 12, y + h / 2 + 6], [x + w / 2, y + h / 2 + 14]], INK);
  drawText(x + w / 2, y + h - 13, "$299", "sansBold", 9, [255, 255, 255], "c");
}
function artUn(x: number, y: number, w: number, h: number): void {
  rect(x, y, w, h, [200, 214, 228]);
  rect(x + 14, y + h - 26, w - 28, 26, [240, 236, 224]);
  rect(x + 8, y + h - 32, w - 16, 6, [180, 172, 150]);
  for (let i = 0; i < 6; i++) rect(x + 22 + i * 26, y + h - 26, 8, 22, [200, 192, 168]);
  vline(x + w / 2, y + 4, 16, INK);
  poly([[x + w / 2, y + 4], [x + w / 2 + 22, y + 8], [x + w / 2, y + 12]], [0, 90, 160]);
  circle(x + w / 2 + 9, y + 8, 3, [255, 255, 255]);
}
function artStarlink(x: number, y: number, w: number, h: number): void {
  rect(x, y, w, h, [12, 16, 34]);
  for (const [sx, sy] of [[14, 10], [60, 6], [120, 12], [160, 8], [40, 26], [150, 30]] as const) circle(x + sx, y + sy, 1, [255, 255, 255]);
  rect(x + w / 2 - 34, y + 12, 68, 8, [160, 170, 190]);
  rect(x + w / 2 - 8, y + 20, 16, 10, [220, 226, 236]);
  thickLine(x + w / 2 - 30, y + 34, x + w / 2 - 52, y + h - 8, 1, [90, 200, 210]);
  thickLine(x + w / 2 + 30, y + 34, x + w / 2 + 52, y + h - 8, 1, [90, 200, 210]);
  circle(x + w / 2, y + h - 8, 6, [90, 200, 210]);
}
function artMsf(x: number, y: number, w: number, h: number): void {
  rect(x, y, w, h, [226, 232, 236]);
  rect(x + 16, y + 14, w - 32, h - 20, [255, 255, 255]);
  frame(x + 16, y + 14, w - 32, h - 20, [150, 150, 150], 1);
  rect(x + 16, y + 14, w - 32, 8, [179, 32, 44]);
  rect(x + w / 2 - 14, y + 28, 28, 8, RED);
  rect(x + w / 2 - 4, y + 22, 8, 20, RED);
  rect(x + 22, y + h - 14, w - 44, 4, [120, 116, 108]);
}
function artCourt(x: number, y: number, w: number, h: number): void {
  rect(x, y, w, h, [232, 226, 214]);
  rect(x + 10, y + 8, w - 20, 6, [90, 80, 64]);
  for (let i = 0; i < 4; i++) rect(x + 20 + i * 40, y + 14, 10, h - 24, [200, 190, 168]);
  rect(x + 10, y + h - 12, w - 20, 6, [90, 80, 64]);
  // gavel: head + handle, lower right
  rect(x + w - 58, y + h - 30, 40, 9, [120, 90, 50]);
  thickLine(x + w - 38, y + h - 21, x + w - 22, y + h - 6, 4, [120, 90, 50]);
}
function artRig(x: number, y: number, w: number, h: number): void {
  rect(x, y, w, h, [180, 205, 225]);
  for (let i = 0; i < 3; i++) {
    poly([[x + i * 60, y + h], [x + 24 + i * 60, y + h - 12], [x + 48 + i * 60, y + h]], blend([180, 205, 225], [255, 255, 255], 0.4));
  }
  rect(x + w / 2 - 26, y + 8, 52, 12, [60, 60, 66]);
  // derrick tower on the platform
  poly([[x + w / 2 - 6, y + 8], [x + w / 2 + 6, y + 8], [x + w / 2, y + 1]], [40, 40, 46]);
  thickLine(x + w / 2 - 20, y + 20, x + w / 2 - 30, y + h - 14, 3, [40, 40, 46]);
  thickLine(x + w / 2 + 20, y + 20, x + w / 2 + 30, y + h - 14, 3, [40, 40, 46]);
  hline(x + w / 2 - 34, y + h - 14, 68, [40, 40, 46]);
  circle(x + 18, y + 12, 8, [232, 178, 90]);
}
function artChurch(x: number, y: number, w: number, h: number): void {
  rect(x, y, w, h, [238, 228, 210]);
  poly([[x + 30, y + h - 18], [x + w / 2, y + 8], [x + w - 30, y + h - 18]], [180, 164, 140]);
  rect(x + 34, y + h - 18, w - 68, 18, [214, 200, 178]);
  rect(x + w / 2 - 3, y + 2, 6, 12, [120, 100, 80]);
  poly([[x + w / 2 + 12, y + 12], [x + w / 2 + 26, y + 2], [x + w / 2 + 34, y + 14]], [150, 150, 150]);
  circle(x + w / 2 + 22, y + 4, 4, [120, 120, 120]);
  rect(x + w / 2 - 6, y + h - 14, 12, 14, [90, 70, 50]);
}
function artCricket(x: number, y: number, w: number, h: number): void {
  rect(x, y, w, h, [34, 110, 58]);
  rect(x + 8, y + h - 12, w - 16, 12, [24, 84, 44]);
  for (const sx of [x + 40, x + 52, x + 64]) rect(sx, y + h - 34, 4, 22, [232, 200, 120]);
  circle(x + w - 40, y + 16, 10, [200, 40, 40]);
  drawText(x + w - 6, y + h - 22, "0-0", "sansBold", 13, [255, 255, 255], "r");
}
const MEDIUM_ART: Record<string, (x: number, y: number, w: number, h: number) => void> = {
  mlb: artMlb, pantone: artPantone, charm: artCharm, un: artUn, starlink: artStarlink,
  msf: artMsf, court: artCourt, rig: artRig, church: artChurch, cricket: artCricket,
};
// ---------- world map with numbered pins ----------
const CONTINENTS: [number, number][][] = [
  [[-168, 66], [-140, 70], [-120, 72], [-95, 80], [-80, 73], [-75, 62], [-65, 60], [-55, 52], [-60, 46], [-70, 42], [-75, 35], [-80, 32], [-85, 30], [-90, 21], [-97, 16], [-105, 20], [-115, 28], [-125, 40], [-125, 48], [-135, 58], [-155, 58], [-165, 60]],
  [[-80, 10], [-72, 12], [-62, 10], [-52, 5], [-40, -5], [-35, -8], [-40, -20], [-48, -28], [-58, -38], [-65, -45], [-70, -54], [-73, -50], [-73, -30], [-70, -18], [-77, -12], [-81, -5]],
  [[-10, 36], [-9, 43], [-2, 48], [0, 50], [5, 53], [8, 57], [10, 59], [18, 56], [21, 55], [24, 58], [28, 60], [30, 62], [30, 70], [25, 71], [18, 69], [12, 65], [5, 60], [5, 58], [-2, 55], [-5, 50], [-9, 43], [-10, 36]],
  [[-17, 15], [-10, 30], [0, 36], [10, 37], [20, 32], [32, 31], [35, 28], [43, 12], [51, 11], [48, 0], [40, -10], [35, -18], [32, -26], [26, -33], [20, -35], [15, -27], [12, -18], [9, -1], [9, 4], [-8, 4], [-13, 8], [-17, 15]],
  [[30, 70], [40, 68], [50, 70], [60, 70], [70, 72], [80, 73], [90, 75], [100, 77], [110, 76], [120, 73], [130, 72], [140, 72], [150, 70], [158, 66], [162, 60], [158, 55], [142, 50], [140, 40], [135, 35], [130, 33], [127, 35], [122, 38], [120, 30], [110, 20], [105, 10], [100, 8], [95, 15], [90, 22], [85, 20], [80, 13], [75, 10], [70, 20], [65, 25], [60, 25], [55, 26], [50, 29], [45, 30], [40, 32], [35, 36], [30, 36], [30, 42], [28, 45], [30, 50], [30, 55], [30, 62]],
  [[113, -22], [114, -30], [115, -35], [120, -34], [129, -32], [132, -32], [137, -35], [140, -38], [145, -38], [150, -37], [153, -32], [153, -27], [150, -22], [146, -19], [142, -15], [142, -11], [137, -12], [135, -15], [132, -12], [130, -13], [126, -14], [122, -17], [118, -20], [113, -22]],
];
const PINS: [number, number, number][] = [
  [1, 116, 40], [2, 77, 28], [3, -119, 34], [4, -74, 41], [5, -80, 26], [6, -122, 40],
  [7, 6, 46], [8, 53, 37], [9, 33, 31], [10, -97, 31], [11, -59, -52], [12, 38, 34], [13, 92, 26],
];
function drawMap(x: number, y: number, w: number, h: number): void {
  rect(x, y, w, h, [214, 228, 238]);
  frame(x, y, w, h, INK, 1);
  for (const cont of CONTINENTS) {
    const pts: [number, number][] = cont.map(([lo, la]) => [
      x + ((lo + 180) / 360) * w,
      y + ((90 - la) / 180) * h,
    ]);
    poly(pts, [196, 206, 198]);
  }
  for (const [n, lo, la] of PINS) {
    const px0 = x + ((lo + 180) / 360) * w;
    const py0 = y + ((90 - la) / 180) * h;
    circle(px0, py0, 6.5, NAVY);
    drawText(px0, py0 - 4.5, String(n), "sansBold", n < 10 ? 8 : 7, [255, 255, 255], "c");
  }
  drawText(x + 6, y + 4, "WHERE IT HAPPENED", "sansBold", 8, NAVY);
  drawText(x + w - 6, y + 4, "pins = story numbers", "sans", 8, GREY, "r");
}

// ---------- layout ----------
function drawHero(s: Story, x: number, y: number, w: number, h: number): void {
  rect(x, y, w, h, CREAM2);
  frame(x, y, w, h, INK, 1);
  numBadge(x + 8, y + 6, s.n, 10);
  drawText(x + 32, y + 9, s.tag, "sansBold", 8.5, NAVY);
  statusPill(x + w - 8 - (textW("sansBold", 8, s.status) + 10), y + 7, s.status);
  const lines = wrap(s.head, "serifBold", 16, w - 16);
  let cy = y + 28;
  for (const ln of lines.slice(0, 2)) { drawText(x + 8, cy, ln, "serifBold", 16, INK); cy += 19; }
  const ay = cy + 4, ah = 96;
  if (s.art === "train") artTrain(x + 8, ay, w - 16, ah);
  else if (s.art === "chart") artChart(x + 8, ay, w - 16, ah);
  else artRain(x + 8, ay, w - 16, ah);
  const blines = wrap(s.body, "sans", 9.5, w - 16);
  let by = ay + ah + 6;
  for (const ln of blines.slice(0, 3)) { drawText(x + 8, by, ln, "sans", 9.5, INK); by += 12.5; }
  drawText(x + 8, y + h - 13, s.src, "sans", 8, GREY);
  drawText(x + w - 8, y + h - 13, "THU 3 DEC", "sansBold", 8, GREY, "r");
}
function drawMedium(s: Story, x: number, y: number, w: number, h: number): void {
  rect(x, y, w, h, CREAM2);
  frame(x, y, w, h, INK, 1);
  const art = MEDIUM_ART[s.art];
  if (art) art(x + 1, y + 1, w - 2, 44);
  numBadge(x + 5, y + 49, s.n, 8);
  drawText(x + 24, y + 51, s.tag, "sansBold", 7.5, NAVY);
  statusPill(x + w - 5 - (textW("sansBold", 8, s.status) + 10), y + 50, s.status);
  const lines = wrap(s.head, "serifBold", 12, w - 12);
  let cy = y + 60;
  for (const ln of lines.slice(0, 2)) { drawText(x + 6, cy, ln, "serifBold", 12, INK); cy += 14; }
  const blines = wrap(s.body, "sans", 8.5, w - 12);
  let by = y + 90;
  for (const ln of blines.slice(0, 2)) { drawText(x + 6, by, ln, "sans", 8.5, INK); by += 11; }
  drawText(x + 6, y + h - 11, s.src, "sans", 7.5, GREY);
}
function main(): void {
  rect(0, 0, W, H, PAPER);
  frame(3, 3, W - 6, H - 6, INK, 2);
  // top bar
  rect(8, 8, W - 16, 16, NAVY);
  drawText(14, 11, "THE WORLD ON ONE PAGE", "sansBold", 9, [255, 255, 255]);
  drawText(W - 14, 11, "41 DATED STORIES \u00b7 9 REGIONS \u00b7 EVERY ONE FROM THURSDAY 3 DEC 2026, UTC", "sansBold", 9, [255, 255, 255], "r");
  // masthead
  drawText(W / 2, 22, "Thursday 3 December 2026", "display", 46, INK, "c");
  drawText(W / 2, 84, "Kim winds down his Beijing visit; India votes on redrawing parliament; California counts the cost of the record storm", "serifItalic", 15, RED, "c");
  // timeline strip
  rect(8, 104, W - 16, 16, NAVY);
  drawText(W / 2, 106, "00:01 ET \u00b7 MLB lockout, day two      06:00 UTC \u00b7 Kim expected home      11:00 IST \u00b7 Rajya Sabha debate resumes      11:00 ET \u00b7 Pantone opens in Miami      16:00 IST \u00b7 Lok Sabha sits again", "sansBold", 9.5, [255, 255, 255], "c");
  // heroes
  const hw = 324;
  HEROES.forEach((s, i) => drawHero(s, 12 + i * (hw + 14), 126, hw, 226));
  // region bar
  let rx = 12;
  const total = REGIONS.reduce((a, r) => a + r.count, 0);
  for (const r of REGIONS) {
    const rw = Math.round((r.count / total) * 1000);
    rect(rx, 358, rw, 16, r.color);
    if (rw >= 110) drawText(rx + 6, 361, r.name + " " + r.count, "sansBold", 8, [255, 255, 255]);
    else drawText(rx + rw / 2, 361, String(r.count), "sansBold", 8, [255, 255, 255], "c");
    rx += rw;
  }
  // mediums 5 x 2
  const mw = 192;
  MEDIUMS.forEach((s, i) => {
    const col = i % 5, row = Math.floor(i / 5);
    drawMedium(s, 12 + col * (mw + 10), 380 + row * 128, mw, 124);
  });
  // one-liners
  drawText(12, 640, "ALSO ON THURSDAY 3 DECEMBER", "serifBold", 13, INK);
  drawText(W - 12, 642, "28 more dated stories, each with its outlet", "sans", 9, GREY, "r");
  hline(12, 656, 1000, INK);
  // distribute 10 / 9 / 9 by index order
  const ordered: { n: number; text: string; src: string; status: Status }[][] = [
    LINERS.slice(0, 10), LINERS.slice(10, 19), LINERS.slice(19, 28),
  ];
  ordered.forEach((list, ci) => {
    const cx = 12 + ci * 338;
    list.forEach((l, ri) => {
      const y0 = 660 + ri * 23;
      drawText(cx, y0, String(l.n), "sansBold", 10, STATUS_COLOR[l.status]);
      const full = l.text + " (" + l.src + ")";
      const lines = wrap(full, "sans", 10, 300);
      let ly = y0;
      for (const ln of lines.slice(0, 2)) { drawText(cx + 24, ly, ln, "sans", 10, INK); ly += 11.5; }
    });
  });
  // map + date check
  drawMap(12, 896, 330, 88);
  const dx = 352, dy = 896, dw = 660, dh = 88;
  rect(dx, dy, dw, dh, [255, 246, 240]);
  frame(dx, dy, dw, dh, RED, 2);
  drawText(dx + 8, dy + 5, "DATE CHECK \u2014 NOT 3 DEC NEWS, SO LEFT OUT", "sansBold", 10, RED);
  const dc = [
    "Buffett dies 96 and Caine dies 93 (both 1 Dec) \u00b7 Kim ARRIVES in Beijing (1 Dec) \u00b7 Alaska 7.5 quake (29 Nov)",
    "Mexico 6.8 quake (1 Dec) \u00b7 Lok Sabha vote 363-166 (1 Dec) \u00b7 SoCal storm landfall (1 Dec) \u00b7 Pantone announced (1 Dec)",
    "Schumer re-elected 38-12 (1 Dec) \u00b7 Gaza tents flood, Kyiv embassy hit, Chameleone dies (all 2 Dec) \u00b7 US jobs report due 4 Dec, not yet out",
  ];
  dc.forEach((ln, i) => drawText(dx + 8, dy + 22 + i * 13, ln, "sans", 9, INK));
  drawText(dx + 8, dy + 65, "Corrections: the MLB lockout began 00:01 ET Wed 2 Dec, not 3 Dec. Sensex -852 is the 3 Dec press close; intraday lows ran deeper.", "serifItalic", 8.5, GREY);
  drawText(dx + 8, dy + 77, "The Rajya Sabha vote is due today \u2014 no result is claimed.", "serifItalic", 8.5, GREY);
  // footer legend + sources
  let fx = 12;
  const legend: [Status, string][] = [
    ["OFFICIAL", "an authority's word or count"],
    ["CONFIRMED", "two or more outlets"],
    ["REPORTED", "one outlet or monitor"],
    ["CLAIM", "one side's word, unverified"],
  ];
  for (const [s, desc] of legend) {
    fx += statusPill(fx, 988, s) + 4;
    const wdesc = drawText(fx, 990, desc, "sans", 8, GREY);
    fx += wdesc + 14;
  }
  drawText(12, 1002, "Sources: Reuters \u00b7 BBC \u00b7 NY Times \u00b7 JagranJosh \u00b7 OHCHR \u00b7 MSF \u00b7 NWS \u00b7 VC Star \u00b7 AP \u00b7 Xinhua \u00b7 Yonhap \u00b7 TechCrunch \u00b7 MacRumors \u00b7 Hypebeast \u00b7 The Hindu \u00b7 LiveLaw. Drawings made in code. Times UTC unless stated.", "sans", 8, GREY);
  writePNG();
}
main();



