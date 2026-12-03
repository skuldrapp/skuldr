/**
 * Charts drawn with text characters: braille for line charts (2×4 dots per character)
 * and block characters for candles. Output is plain data; components decide how to color it.
 */

export type Tone = "gain" | "loss" | "axis" | "mark" | "cursor" | "up" | "down" | "blank";
export interface Segment {
  text: string;
  tone: Tone;
}

const BRAILLE_BASE = 0x2800;
// BITS[dy][dx] for the dot at column dx (0..1), row dy (0..3) inside one character.
const BITS = [
  [0x01, 0x08],
  [0x02, 0x10],
  [0x04, 0x20],
  [0x40, 0x80],
];

function mergeRow(chars: string[], tones: Tone[]): Segment[] {
  const out: Segment[] = [];
  for (let i = 0; i < chars.length; i++) {
    const last = out[out.length - 1];
    if (last && last.tone === tones[i]) last.text += chars[i];
    else out.push({ text: chars[i], tone: tones[i] });
  }
  return out;
}

export interface BrailleOptions {
  width: number;
  height: number;
  xMin: number;
  xMax: number;
  fn: (x: number) => number;
  /** x values that get a dotted vertical marker, e.g. strikes */
  marks?: number[];
  /** x value that gets a solid vertical line, e.g. a price the reader picked */
  cursor?: number;
  /** Extra headroom above and below the curve, as a share of its range */
  pad?: number;
}

export interface BrailleChart {
  rows: Segment[][];
  yMin: number;
  yMax: number;
  /** Text row (0 = top) that holds the zero line, or -1 when zero is off-chart */
  zeroRow: number;
}

export function brailleChart(o: BrailleOptions): BrailleChart {
  const W = o.width * 2;
  const H = o.height * 4;
  const xs = Array.from({ length: W }, (_, c) => o.xMin + ((c + 0.5) / W) * (o.xMax - o.xMin));
  const ys = xs.map(o.fn);

  let yMin = Math.min(...ys, 0);
  let yMax = Math.max(...ys, 0);
  const pad = (yMax - yMin || 1) * (o.pad ?? 0.08);
  yMin -= pad;
  yMax += pad;

  const toRow = (y: number) => Math.round(((yMax - y) / (yMax - yMin)) * (H - 1));
  const curve = new Uint8Array(o.width * o.height);
  const axis = new Uint8Array(o.width * o.height);
  const mark = new Uint8Array(o.width * o.height);
  const cursor = new Uint8Array(o.width * o.height);

  const set = (buf: Uint8Array, dotCol: number, dotRow: number) => {
    if (dotCol < 0 || dotCol >= W || dotRow < 0 || dotRow >= H) return;
    const idx = Math.floor(dotRow / 4) * o.width + Math.floor(dotCol / 2);
    buf[idx] |= BITS[dotRow % 4][dotCol % 2];
  };

  // Zero line, dotted on every other dot column
  const zr = toRow(0);
  for (let c = 0; c < W; c += 2) set(axis, c, zr);

  // Vertical markers, dotted on every other dot row
  for (const mx of o.marks ?? []) {
    const c = Math.round(((mx - o.xMin) / (o.xMax - o.xMin)) * W - 0.5);
    for (let r = 0; r < H; r += 2) set(mark, c, r);
  }

  if (o.cursor != null) {
    const c = Math.round(((o.cursor - o.xMin) / (o.xMax - o.xMin)) * W - 0.5);
    for (let r = 0; r < H; r++) set(cursor, c, r);
  }

  // Curve, with vertical fill between neighbours so steep parts stay connected
  let prev = toRow(ys[0]);
  for (let c = 0; c < W; c++) {
    const r = toRow(ys[c]);
    const a = Math.min(prev, r);
    const b = Math.max(prev, r);
    for (let k = a; k <= b; k++) set(curve, c, k);
    prev = r;
  }

  const rows: Segment[][] = [];
  for (let row = 0; row < o.height; row++) {
    const chars: string[] = [];
    const tones: Tone[] = [];
    for (let col = 0; col < o.width; col++) {
      const i = row * o.width + col;
      const bits = curve[i] | axis[i] | mark[i] | cursor[i];
      chars.push(String.fromCharCode(BRAILLE_BASE + bits));
      if (curve[i]) {
        const xMid = o.xMin + ((col + 0.5) / o.width) * (o.xMax - o.xMin);
        tones.push(o.fn(xMid) >= 0 ? "gain" : "loss");
      } else if (cursor[i]) tones.push("cursor");
      else if (mark[i]) tones.push("mark");
      else if (axis[i]) tones.push("axis");
      else tones.push("blank");
    }
    rows.push(mergeRow(chars, tones));
  }

  return { rows, yMin, yMax, zeroRow: Math.floor(zr / 4) };
}

export interface Candle {
  o: number;
  h: number;
  l: number;
  c: number;
}

/** Candles as text: one column per candle with a gap column between them. */
export function candleRows(candles: Candle[], height: number) {
  const hi = Math.max(...candles.map((k) => k.h));
  const lo = Math.min(...candles.map((k) => k.l));
  const step = (hi - lo) / height || 1;
  const rows: Segment[][] = [];
  for (let r = 0; r < height; r++) {
    const top = hi - r * step;
    const bottom = top - step;
    const chars: string[] = [];
    const tones: Tone[] = [];
    candles.forEach((k, i) => {
      const bodyTop = Math.max(k.o, k.c);
      const bodyBottom = Math.min(k.o, k.c);
      const tone: Tone = k.c >= k.o ? "up" : "down";
      const overlaps = (a: number, b: number) => a >= bottom && b <= top;
      if (bodyTop >= bottom && bodyBottom <= top) {
        chars.push("█");
        tones.push(tone);
      } else if (overlaps(k.h, k.l) || (k.h >= bottom && k.l <= top)) {
        chars.push("│");
        tones.push(tone);
      } else {
        chars.push(" ");
        tones.push("blank");
      }
      if (i < candles.length - 1) {
        chars.push(" ");
        tones.push("blank");
      }
    });
    rows.push(mergeRow(chars, tones));
  }
  return { rows, hi, lo };
}

/** Small deterministic PRNG so mock data is identical on every load. */
export function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Mock hourly candles from a seeded random walk. Not market data. */
export function mockCandles(count: number, seed: number, start = 100, hourlyVol = 0.012): Candle[] {
  const rnd = mulberry32(seed);
  const gauss = () => {
    const u = Math.max(rnd(), 1e-9);
    const v = rnd();
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
  };
  const out: Candle[] = [];
  let price = start;
  for (let i = 0; i < count; i++) {
    const o = price;
    const c = o * (1 + hourlyVol * gauss());
    const h = Math.max(o, c) * (1 + Math.abs(hourlyVol * 0.6 * gauss()));
    const l = Math.min(o, c) * (1 - Math.abs(hourlyVol * 0.6 * gauss()));
    out.push({ o, h, l, c });
    price = c;
  }
  return out;
}
