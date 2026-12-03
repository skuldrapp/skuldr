const MINUS = "−";

/** 2 decimals, typographic minus. */
export function num(n: number, digits = 2): string {
  const s = Math.abs(n).toFixed(digits);
  return n < 0 && Number(s) !== 0 ? `${MINUS}${s}` : s;
}

/** Always signed: +1.20 / −0.85. */
export function signed(n: number, digits = 2): string {
  const s = Math.abs(n).toFixed(digits);
  if (Number(s) === 0) return s;
  return n < 0 ? `${MINUS}${s}` : `+${s}`;
}

export function pct(n: number, digits = 0): string {
  return `${(n * 100).toFixed(digits)}%`;
}

/** Bayer matrix of size n (2, 4 or 8), thresholds in (0, 1). */
export function bayerMatrix(n: 2 | 4 | 8): number[][] {
  let m = [
    [0, 2],
    [3, 1],
  ];
  while (m.length < n) {
    const s = m.length;
    const next = Array.from({ length: s * 2 }, () => Array<number>(s * 2).fill(0));
    for (let y = 0; y < s; y++) {
      for (let x = 0; x < s; x++) {
        const v = m[y][x] * 4;
        next[y][x] = v;
        next[y][x + s] = v + 2;
        next[y + s][x] = v + 3;
        next[y + s][x + s] = v + 1;
      }
    }
    m = next;
  }
  return m.map((row) => row.map((v) => (v + 0.5) / (n * n)));
}
