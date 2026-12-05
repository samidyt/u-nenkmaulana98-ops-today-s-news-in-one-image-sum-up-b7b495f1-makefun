// THE SUNDAY PAGE — Today's News in One Image, Sunday 6 December 2026.
// Node 22 stdlib only. Reads font.json + content.json shipped in this repo,
// draws a 1024x1024 newspaper page, writes $MAKEFUN_OUTPUT_DIR/entry.png
// (default /output/entry.png). No network at run time.
import * as fs from "node:fs";
import * as path from "node:path";
import * as zlib from "node:zlib";
import { fileURLToPath } from "node:url";

const DIR = path.dirname(fileURLToPath(import.meta.url));
const W = 1024;
const H = 1024;

type RGB = [number, number, number];
type Pt = [number, number];

const PAPER: RGB = [247, 242, 231];
const INK: RGB = [20, 20, 20];
const RED: RGB = [179, 32, 44];
const MUTED: RGB = [92, 85, 73];
const FAINT: RGB = [214, 205, 188];

// ---------------------------------------------------------------- canvas
const buf = new Uint8Array(W * H * 3);
for (let i = 0; i < W * H; i++) {
  buf[i * 3] = PAPER[0];
  buf[i * 3 + 1] = PAPER[1];
  buf[i * 3 + 2] = PAPER[2];
}

function px(x: number, y: number, c: RGB): void {
  const xi = Math.round(x);
  const yi = Math.round(y);
  if (xi < 0 || yi < 0 || xi >= W || yi >= H) return;
  const o = (yi * W + xi) * 3;
  buf[o] = c[0];
  buf[o + 1] = c[1];
  buf[o + 2] = c[2];
}

function rect(x: number, y: number, w: number, h: number, c: RGB): void {
  const x0 = Math.max(0, Math.round(x));
  const y0 = Math.max(0, Math.round(y));
  const x1 = Math.min(W, Math.round(x + w));
  const y1 = Math.min(H, Math.round(y + h));
  for (let yy = y0; yy < y1; yy++) {
    let o = (yy * W + x0) * 3;
    for (let xx = x0; xx < x1; xx++) {
      buf[o] = c[0];
      buf[o + 1] = c[1];
      buf[o + 2] = c[2];
      o += 3;
    }
  }
}

function vgrad(x: number, y: number, w: number, h: number, top: RGB, bottom: RGB): void {
  for (let yy = 0; yy < h; yy++) {
    const t = h <= 1 ? 0 : yy / (h - 1);
    const c: RGB = [
      Math.round(top[0] + (bottom[0] - top[0]) * t),
      Math.round(top[1] + (bottom[1] - top[1]) * t),
      Math.round(top[2] + (bottom[2] - top[2]) * t),
    ];
    rect(x, y + yy, w, 1, c);
  }
}

function hspan(y: number, x0: number, x1: number, c: RGB): void {
  if (y < 0 || y >= H) return;
  const a = Math.max(0, Math.round(Math.min(x0, x1)));
  const b = Math.min(W - 1, Math.round(Math.max(x0, x1)));
  for (let xx = a; xx <= b; xx++) {
    const o = (y * W + xx) * 3;
    buf[o] = c[0];
    buf[o + 1] = c[1];
    buf[o + 2] = c[2];
  }
}

function circle(cx: number, cy: number, r: number, c: RGB): void {
  const ri = Math.round(r);
  for (let dy = -ri; dy <= ri; dy++) {
    const dx = Math.floor(Math.sqrt(Math.max(0, ri * ri - dy * dy)));
    hspan(Math.round(cy) + dy, cx - dx, cx + dx, c);
  }
}

function ring(cx: number, cy: number, r: number, t: number, c: RGB): void {
  const ro = Math.round(r);
  const ri = Math.max(0, ro - Math.round(t));
  for (let dy = -ro; dy <= ro; dy++) {
    const yo = Math.floor(Math.sqrt(Math.max(0, ro * ro - dy * dy)));
    const yi = dy * dy <= ri * ri ? Math.floor(Math.sqrt(ri * ri - dy * dy)) : -1;
    if (yi >= 0) {
      hspan(Math.round(cy) + dy, cx - yo, cx - yi - 1, c);
      hspan(Math.round(cy) + dy, cx + yi + 1, cx + yo, c);
    } else {
      hspan(Math.round(cy) + dy, cx - yo, cx + yo, c);
    }
  }
}

function ellipse(cx: number, cy: number, rx: number, ry: number, c: RGB): void {
  const ryi = Math.round(ry);
  for (let dy = -ryi; dy <= ryi; dy++) {
    const t = 1 - (dy * dy) / (ry * ry);
    if (t < 0) continue;
    const dx = Math.floor(rx * Math.sqrt(t));
    hspan(Math.round(cy) + dy, cx - dx, cx + dx, c);
  }
}

function line(x0: number, y0: number, x1: number, y1: number, c: RGB, th = 1): void {
  const dx = x1 - x0;
  const dy = y1 - y0;
  const steps = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dy))));
  const r = Math.max(0.5, th / 2);
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    circle(x0 + dx * t, y0 + dy * t, r, c);
  }
}

function poly(points: Pt[], c: RGB): void {
  if (points.length < 3) return;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const [, y] of points) {
    minY = Math.min(minY, y);
    maxY = Math.max(maxY, y);
  }
  for (let y = Math.max(0, Math.ceil(minY)); y <= Math.min(H - 1, Math.floor(maxY)); y++) {
    const xs: number[] = [];
    for (let i = 0; i < points.length; i++) {
      const [ax, ay] = points[i];
      const [bx, by] = points[(i + 1) % points.length];
      if ((ay <= y && by > y) || (by <= y && ay > y)) {
        xs.push(ax + ((y - ay) * (bx - ax)) / (by - ay));
      }
    }
    xs.sort((a, b) => a - b);
    for (let i = 0; i + 1 < xs.length; i += 2) {
      hspan(y, xs[i], xs[i + 1], c);
    }
  }
}

// Deterministic pseudo-random for stars / texture.
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------------------------------------------------------------- PNG
const CRC_TABLE = ((): Uint32Array => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

function crc32(data: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < data.length; i++) c = CRC_TABLE[(c ^ data[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type: string, data: Buffer): Buffer {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type, "ascii"), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}

function encodePNG(): Buffer {
  const raw = Buffer.alloc(H * (1 + W * 3));
  const prev = Buffer.alloc(W * 3);
  for (let y = 0; y < H; y++) {
    const row = Buffer.from(buf.subarray(y * W * 3, (y + 1) * W * 3));
    let sumNone = 0;
    let sumUp = 0;
    const up = Buffer.alloc(W * 3);
    for (let i = 0; i < W * 3; i++) {
      const d = (row[i] - prev[i]) & 0xff;
      up[i] = d;
      sumNone += row[i] < 128 ? row[i] : 256 - row[i];
      sumUp += d < 128 ? d : 256 - d;
    }
    const off = y * (1 + W * 3);
    if (sumUp < sumNone) {
      raw[off] = 2;
      up.copy(raw, off + 1);
    } else {
      raw[off] = 0;
      row.copy(raw, off + 1);
    }
    row.copy(prev);
  }
  const idat = zlib.deflateSync(raw, { level: 9 });
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(W, 0);
  ihdr.writeUInt32BE(H, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // colour type RGB
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    pngChunk("IHDR", ihdr),
    pngChunk("IDAT", idat),
    pngChunk("IEND", Buffer.alloc(0)),
  ]);
}

// ---------------------------------------------------------------- font
interface Glyph {
  a: number;
  dx: number;
  dy: number;
  w: number;
  h: number;
  rows: string[];
}
interface FontFace {
  ascent: number;
  descent: number;
  glyphs: Record<string, Glyph>;
}
const FONT = JSON.parse(fs.readFileSync(path.join(DIR, "font.json"), "utf-8")) as Record<
  string,
  FontFace
>;

function glyphFor(key: string, ch: string): Glyph {
  const f = FONT[key];
  return f.glyphs[ch] ?? f.glyphs["?"];
}

function textWidth(key: string, text: string): number {
  let w = 0;
  for (const ch of text) w += glyphFor(key, ch).a;
  return w;
}

function drawGlyph(key: string, ch: string, penX: number, topY: number, c: RGB): void {
  const g = glyphFor(key, ch);
  if (g.w === 0 || g.h === 0) return;
  const gx = Math.round(penX) + g.dx;
  const gy = Math.round(topY) + g.dy;
  for (let yy = 0; yy < g.h; yy++) {
    const row = g.rows[yy];
    for (let xx = 0; xx < g.w; xx++) {
      if (row[xx] === "1") px(gx + xx, gy + yy, c);
    }
  }
}

function drawLine(key: string, text: string, x: number, topY: number, c: RGB, align: "left" | "center" | "right" = "left", boxW = 0): void {
  let startX = x;
  if (align === "center") startX = x + (boxW - textWidth(key, text)) / 2;
  if (align === "right") startX = x + boxW - textWidth(key, text);
  let pen = startX;
  for (const ch of text) {
    drawGlyph(key, ch, pen, topY, c);
    pen += glyphFor(key, ch).a;
  }
}

function wrapText(key: string, text: string, maxWidth: number): string[] {
  const words = text.split(/\s+/).filter((w) => w.length > 0);
  const lines: string[] = [];
  let cur = "";
  for (const word of words) {
    const trial = cur ? cur + " " + word : word;
    if (textWidth(key, trial) <= maxWidth || cur === "") {
      cur = trial;
    } else {
      lines.push(cur);
      cur = word;
    }
  }
  if (cur) lines.push(cur);
  return lines;
}

function drawWrapped(
  key: string,
  text: string,
  x: number,
  topY: number,
  maxWidth: number,
  lineHeight: number,
  c: RGB,
  align: "left" | "center" | "right" = "left",
): number {
  const lines = wrapText(key, text, maxWidth);
  lines.forEach((ln, i) => drawLine(key, ln, x, topY + i * lineHeight, c, align, maxWidth));
  return topY + lines.length * lineHeight;
}

function drawDiamond(cx: number, cy: number, r: number, c: RGB): void {
  poly(
    [
      [cx, cy - r],
      [cx + r, cy],
      [cx, cy + r],
      [cx - r, cy],
    ],
    c,
  );
}

// ---------------------------------------------------------------- scenes
// Each scene draws inside (x, y, w, h). Flat illustration, no text.

function sceneF1(x: number, y: number, w: number, h: number): void {
  vgrad(x, y, w, h, [11, 16, 48], [27, 42, 94]);
  const rnd = mulberry32(606);
  for (let i = 0; i < 70; i++) {
    const sx = x + rnd() * w;
    const sy = y + rnd() * h * 0.45;
    const s = rnd();
    px(sx, sy, s > 0.85 ? [255, 255, 220] : [200, 205, 235]);
    if (s > 0.92) px(sx + 1, sy, [200, 205, 235]);
  }
  // Floodlight towers.
  const tower = (tx: number): void => {
    rect(tx - 2, y + 8, 4, h * 0.42, [18, 18, 18]);
    rect(tx - 26, y + 4, 52, 12, [24, 24, 24]);
    for (let i = 0; i < 4; i++) circle(tx - 18 + i * 12, y + 10, 4, [255, 244, 200]);
    poly(
      [
        [tx - 24, y + 16],
        [tx + 24, y + 16],
        [tx + 55, y + h * 0.72],
        [tx - 55, y + h * 0.72],
      ],
      [255, 244, 190],
    );
  };
  // Light cones first (under the towers), drawn as pale wedges.
  tower(x + w * 0.16);
  tower(x + w * 0.84);
  // Grandstand silhouette.
  rect(x + w * 0.62, y + h * 0.30, w * 0.30, h * 0.16, [16, 20, 44]);
  for (let i = 0; i < 8; i++) {
    rect(x + w * 0.63 + i * ((w * 0.28) / 8), y + h * 0.33, 8, 6, [120, 130, 170]);
  }
  // Track: dark asphalt band with a sweeping curve.
  poly(
    [
      [x, y + h * 0.78],
      [x + w * 0.35, y + h * 0.62],
      [x + w, y + h * 0.66],
      [x + w, y + h],
      [x, y + h],
    ],
    [38, 38, 44],
  );
  // Red-white kerb along the track edge.
  for (let i = 0; i < 24; i++) {
    const t0 = i / 24;
    const t1 = (i + 1) / 24;
    const kx0 = x + w * t0;
    const ky0 = y + h * (0.78 - 0.16 * t0 + 0.04 * t0 * t0);
    const kx1 = x + w * t1;
    const ky1 = y + h * (0.78 - 0.16 * t1 + 0.04 * t1 * t1);
    line(kx0, ky0, kx1, ky1, i % 2 === 0 ? [200, 16, 46] : [240, 240, 240], 5);
  }
  // Race car, low and sleek, nose to the right.
  const cy = y + h * 0.80;
  const cx = x + w * 0.42;
  poly(
    [
      [cx - 150, cy + 2],
      [cx - 120, cy - 16],
      [cx - 40, cy - 22],
      [cx + 30, cy - 18],
      [cx + 130, cy - 8],
      [cx + 150, cy + 2],
      [cx + 130, cy + 8],
      [cx - 130, cy + 8],
    ],
    [200, 16, 46],
  );
  poly(
    [
      [cx - 30, cy - 20],
      [cx + 10, cy - 34],
      [cx + 45, cy - 34],
      [cx + 55, cy - 20],
    ],
    [20, 22, 30],
  );
  rect(cx - 150, cy - 6, 26, 14, [20, 20, 26]);
  circle(cx - 88, cy + 4, 13, [12, 12, 14]);
  circle(cx - 88, cy + 4, 6, [150, 150, 160]);
  circle(cx + 88, cy + 4, 13, [12, 12, 14]);
  circle(cx + 88, cy + 4, 6, [150, 150, 160]);
  // Speed lines.
  for (let i = 0; i < 5; i++) {
    const ly = cy - 26 - i * 7;
    line(cx - 190 - i * 14, ly, cx - 120 - i * 8, ly, [255, 255, 255], 2);
  }
  // Checkered flag on a pole at the right, inside the scene.
  line(x + w - 56, y + h * 0.42, x + w - 56, y + h * 0.78, [220, 220, 220], 2);
  for (let r2 = 0; r2 < 3; r2++) {
    for (let c2 = 0; c2 < 5; c2++) {
      if ((r2 + c2) % 2 === 0) rect(x + w - 54 + c2 * 9, y + h * 0.42 + r2 * 9, 9, 9, [18, 18, 18]);
      else rect(x + w - 54 + c2 * 9, y + h * 0.42 + r2 * 9, 9, 9, [245, 245, 245]);
    }
  }
}

function sceneMine(x: number, y: number, w: number, h: number): void {
  vgrad(x, y, w, h, [232, 201, 138], [198, 155, 90]);
  circle(x + w * 0.82, y + h * 0.22, Math.round(h * 0.20), [255, 236, 170]);
  // Dunes, kept inside the scene rect.
  ellipse(x + w * 0.30, y + h * 0.78, w * 0.30, h * 0.22, [214, 178, 110]);
  ellipse(x + w * 0.80, y + h * 0.82, w * 0.20, h * 0.18, [190, 150, 84]);
  // Open pit: stepped terraces.
  poly(
    [
      [x + w * 0.30, y + h * 0.34],
      [x + w * 0.72, y + h * 0.34],
      [x + w * 0.78, y + h],
      [x + w * 0.24, y + h],
    ],
    [146, 104, 62],
  );
  poly(
    [
      [x + w * 0.36, y + h * 0.34],
      [x + w * 0.66, y + h * 0.34],
      [x + w * 0.70, y + h * 0.62],
      [x + w * 0.32, y + h * 0.62],
    ],
    [120, 82, 46],
  );
  poly(
    [
      [x + w * 0.40, y + h * 0.62],
      [x + w * 0.64, y + h * 0.62],
      [x + w * 0.68, y + h * 0.86],
      [x + w * 0.36, y + h * 0.86],
    ],
    [96, 64, 36],
  );
  // Haul truck on the pit floor.
  const tx = x + w * 0.47;
  const ty = y + h * 0.86;
  rect(tx, ty - 12, 34, 12, [250, 200, 60]);
  rect(tx + 26, ty - 20, 12, 8, [250, 200, 60]);
  circle(tx + 8, ty, 5, [20, 20, 20]);
  circle(tx + 28, ty, 5, [20, 20, 20]);
  // Camp tents, left.
  poly(
    [
      [x + w * 0.06, y + h * 0.78],
      [x + w * 0.10, y + h * 0.58],
      [x + w * 0.14, y + h * 0.78],
    ],
    [240, 235, 220],
  );
  poly(
    [
      [x + w * 0.15, y + h * 0.78],
      [x + w * 0.19, y + h * 0.60],
      [x + w * 0.23, y + h * 0.78],
    ],
    [225, 218, 200],
  );
}

function sceneStrait(x: number, y: number, w: number, h: number): void {
  vgrad(x, y, w, h * 0.55, [245, 214, 150], [232, 180, 110]);
  circle(x + w * 0.76, y + h * 0.24, Math.round(h * 0.18), [255, 240, 190]);
  // Distant headland.
  poly(
    [
      [x, y + h * 0.48],
      [x + w * 0.22, y + h * 0.30],
      [x + w * 0.42, y + h * 0.48],
    ],
    [120, 96, 70],
  );
  vgrad(x, y + h * 0.5, w, h * 0.5, [46, 111, 142], [23, 69, 94]);
  // Sun glitter on the water.
  const rnd = mulberry32(1206);
  for (let i = 0; i < 26; i++) {
    const gx = x + w * 0.55 + rnd() * w * 0.4;
    const gy = y + h * 0.55 + rnd() * h * 0.4;
    rect(gx, gy, 10 + rnd() * 18, 2, [255, 220, 150]);
  }
  // Tanker, mid-distance.
  const sx = x + w * 0.12;
  const sy = y + h * 0.66;
  rect(sx, sy - 8, w * 0.30, 10, [30, 32, 38]);
  rect(sx + w * 0.20, sy - 20, 14, 12, [240, 240, 240]);
  rect(sx + w * 0.02, sy - 14, 6, 6, [200, 60, 50]);
  line(sx, sy + 2, sx + w * 0.30, sy + 2, [18, 24, 30], 2);
  // Jet silhouette diving, right.
  const jx = x + w * 0.66;
  const jy = y + h * 0.30;
  poly(
    [
      [jx, jy - 4],
      [jx + 46, jy + 2],
      [jx, jy + 6],
      [jx - 6, jy + 16],
      [jx - 12, jy + 2],
      [jx - 34, jy + 10],
      [jx - 30, jy - 2],
    ],
    [24, 26, 34],
  );
  // Drone boat, small white hull with a mast.
  const bx = x + w * 0.55;
  const by = y + h * 0.82;
  poly(
    [
      [bx, by],
      [bx + 44, by],
      [bx + 36, by + 7],
      [bx + 8, by + 7],
    ],
    [235, 235, 235],
  );
  line(bx + 22, by, bx + 22, by - 12, [40, 40, 40], 2);
  circle(bx + 22, by - 13, 3, [200, 40, 50]);
}

function sceneGambia(x: number, y: number, w: number, h: number): void {
  vgrad(x, y, w, h, [214, 232, 220], [168, 196, 150]);
  // Ground.
  rect(x, y + h * 0.72, w, h * 0.28, [104, 150, 88]);
  // Ballot drum: big cylinder, flag stripes.
  const dx = x + w * 0.30;
  const dy = y + h * 0.16;
  const dw = w * 0.34;
  const dh = h * 0.58;
  rect(dx, dy, dw, dh, [206, 32, 44]);
  rect(dx, dy + dh / 3, dw, dh / 3, [30, 60, 160]);
  rect(dx, dy + (2 * dh) / 3, dw, dh / 3, [16, 120, 60]);
  ellipse(dx + dw / 2, dy, dw / 2, h * 0.07, [240, 240, 235]);
  ellipse(dx + dw / 2, dy + dh, dw / 2, h * 0.07, [120, 30, 40]);
  // Marbles dropping into the drum.
  const rnd = mulberry32(512);
  const marbleCols: RGB[] = [
    [206, 32, 44],
    [30, 60, 160],
    [16, 120, 60],
    [240, 200, 40],
    [240, 240, 240],
  ];
  for (let i = 0; i < 14; i++) {
    const mx = dx + dw * 0.15 + rnd() * dw * 0.7;
    const my = dy - h * 0.02 - rnd() * h * 0.10;
    circle(mx, my, 4, marbleCols[i % marbleCols.length]);
  }
  // Marbles already cast, in a row on the ground.
  for (let i = 0; i < 6; i++) {
    circle(x + w * 0.68 + i * 14, y + h * 0.84, 6, marbleCols[i % marbleCols.length]);
  }
  // Ballot box with a slot, right.
  const bx = x + w * 0.70;
  const by = y + h * 0.42;
  rect(bx, by, w * 0.16, h * 0.30, [245, 240, 225]);
  rect(bx + w * 0.04, by - 4, w * 0.08, 5, [40, 40, 40]);
  poly(
    [
      [bx + w * 0.08, by - 4],
      [bx + w * 0.11, by - 16],
      [bx + w * 0.14, by - 4],
    ],
    [240, 240, 240],
  );
  // A hand dropping a marble (simple sleeve + hand).
  rect(bx + w * 0.055, by - 34, 10, 20, [120, 70, 40]);
  circle(bx + w * 0.075, by - 16, 7, [190, 140, 100]);
}

function sceneDerby(x: number, y: number, w: number, h: number): void {
  // Pitch with mowing stripes.
  vgrad(x, y, w, h, [38, 122, 50], [28, 96, 38]);
  for (let i = 0; i < 6; i++) {
    if (i % 2 === 0) rect(x + (w / 6) * i, y, w / 6, h, [46, 134, 58]);
  }
  // Floodlight towers at the corners.
  const tower = (tx: number): void => {
    rect(tx - 2, y + 2, 4, h * 0.30, [22, 22, 22]);
    rect(tx - 14, y, 28, 8, [28, 28, 28]);
    for (let i = 0; i < 3; i++) circle(tx - 9 + i * 9, y + 4, 2, [255, 244, 200]);
  };
  tower(x + w * 0.08);
  tower(x + w * 0.92);
  // Pitch markings: border, halfway line, centre circle, penalty boxes.
  const cx = x + w / 2;
  const cy = y + h / 2;
  line(x + 4, y + 4, x + w - 4, y + 4, [245, 245, 245], 2);
  line(x + 4, y + h - 4, x + w - 4, y + h - 4, [245, 245, 245], 2);
  line(x + 4, y + 4, x + 4, y + h - 4, [245, 245, 245], 2);
  line(x + w - 4, y + 4, x + w - 4, y + h - 4, [245, 245, 245], 2);
  line(cx, y + 4, cx, y + h - 4, [245, 245, 245], 2);
  ring(cx, cy, Math.min(w, h) * 0.22, 2, [245, 245, 245]);
  const boxW = w * 0.10;
  const boxH = h * 0.44;
  line(x + 4, cy - boxH / 2, x + 4 + boxW, cy - boxH / 2, [245, 245, 245], 2);
  line(x + 4, cy + boxH / 2, x + 4 + boxW, cy + boxH / 2, [245, 245, 245], 2);
  line(x + 4 + boxW, cy - boxH / 2, x + 4 + boxW, cy + boxH / 2, [245, 245, 245], 2);
  line(x + w - 4 - boxW, cy - boxH / 2, x + w - 4, cy - boxH / 2, [245, 245, 245], 2);
  line(x + w - 4 - boxW, cy + boxH / 2, x + w - 4, cy + boxH / 2, [245, 245, 245], 2);
  line(x + w - 4 - boxW, cy - boxH / 2, x + w - 4 - boxW, cy + boxH / 2, [245, 245, 245], 2);
  // Ball at the centre spot.
  circle(cx, cy, 7, [245, 245, 245]);
  circle(cx - 2, cy - 2, 2, [20, 20, 20]);
  circle(cx + 3, cy + 2, 1, [20, 20, 20]);
}

// ---------------------------------------------------------------- layout
interface Story {
  kicker: string;
  headline: string;
  body: string;
  source: string;
}
interface Content {
  masthead: string;
  dateline: string;
  lead: Story;
  cards: Story[];
  alsoToday: { label: string; items: string };
  footer: string;
}
const CONTENT = JSON.parse(
  fs.readFileSync(path.join(DIR, "content.json"), "utf-8"),
) as Content;

const MX = 30;
const CW = W - 2 * MX; // 964

// Masthead.
drawLine("b56", CONTENT.masthead, MX, 20, INK, "center", CW);
rect(MX, 86, CW, 3, INK);
rect(MX, 91, CW, 1, INK);
const dlW = textWidth("b15", CONTENT.dateline);
const dlX = MX + (CW - dlW) / 2;
drawLine("b15", CONTENT.dateline, MX, 100, INK, "center", CW);
drawDiamond(dlX - 22, 107, 5, RED);
drawDiamond(dlX + dlW + 22, 107, 5, RED);

// Lead story.
drawLine("b15", CONTENT.lead.kicker, MX, 128, RED);
const leadHead = wrapText("b40", CONTENT.lead.headline, CW);
if (leadHead.length > 2) throw new Error(`lead headline wraps to ${leadHead.length} lines`);
let y = drawWrapped("b40", CONTENT.lead.headline, MX, 150, CW, 46, INK);
sceneF1(MX, y + 8, CW, 120);
y = y + 8 + 120 + 8;
const leadBody = wrapText("r19", CONTENT.lead.body, CW);
if (leadBody.length > 3) throw new Error(`lead body wraps to ${leadBody.length} lines`);
y = drawWrapped("r19", CONTENT.lead.body, MX, y, CW, 24, INK);
drawLine("r15", CONTENT.lead.source, MX, y + 6, MUTED);
y = y + 6 + 15;
rect(MX, y + 8, CW, 1, INK);

// 2x2 cards.
const cardW = (CW - 16) / 2; // 474
const cardH = 227;
const cardY0 = 492;
const cardScenes = [sceneMine, sceneStrait, sceneGambia, sceneDerby];
for (let i = 0; i < 4; i++) {
  const col = i % 2;
  const row = Math.floor(i / 2);
  const cx = MX + col * (cardW + 16);
  const cy = cardY0 + row * (cardH + 8);
  const s = CONTENT.cards[i];
  cardScenes[i](cx + 12, cy, cardW - 24, 58);
  drawLine("b15", s.kicker, cx + 12, cy + 63, RED);
  const head = wrapText("b26", s.headline, cardW - 24);
  if (head.length > 2) throw new Error(`card ${i} headline wraps to ${head.length} lines`);
  drawWrapped("b26", s.headline, cx + 12, cy + 81, cardW - 24, 30, INK);
  const body = wrapText("r17", s.body, cardW - 24);
  if (body.length > 3) throw new Error(`card ${i} body wraps to ${body.length} lines`);
  drawWrapped("r17", s.body, cx + 12, cy + 144, cardW - 24, 21, INK);
  drawLine("r15", s.source, cx + 12, cy + 210, MUTED);
}
// Column divider + row divider.
rect(MX + cardW + 8, cardY0, 1, cardH * 2 + 8, FAINT);
rect(MX, cardY0 + cardH + 4, CW, 1, FAINT);

// ALSO TODAY strip: red label, items flowing to its right.
const atY = 962;
const labelW = textWidth("b15", CONTENT.alsoToday.label);
drawLine("b15", CONTENT.alsoToday.label, MX, atY, RED);
const atLines = wrapText("r15", CONTENT.alsoToday.items, CW - labelW - 16);
if (atLines.length > 2) throw new Error(`also-today wraps to ${atLines.length} lines`);
atLines.forEach((ln, i) =>
  drawLine("r15", ln, MX + labelW + 16, atY + i * 19, INK),
);

// Footer note.
drawLine("r15", CONTENT.footer, MX, 1004, MUTED, "center", CW);

// ---------------------------------------------------------------- main
const outDir = process.env.MAKEFUN_OUTPUT_DIR || "/output";
fs.mkdirSync(outDir, { recursive: true });
const png = encodePNG();
if (png.length > 1048576) throw new Error(`entry.png too large: ${png.length} bytes`);
fs.writeFileSync(path.join(outDir, "entry.png"), png);
console.log(`entry.png ${W}x${H} ${png.length} bytes -> ${path.join(outDir, "entry.png")}`);
