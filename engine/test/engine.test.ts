/**
 * The stave engine on synthetic candles: the four runes added for ETH behave as described, and
 * every rune in the library has settings, a sentence and a note on how it is computed.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { marketFromBars, type Bar } from "../src/engine/market";
import { planEntry, simulate, type StaveConfig } from "../src/engine/sim";
import { checkStave } from "../src/engine/validate";
import { RUNES } from "../src/data/runes";
import { RUNE_NOTES, RUNE_PARAMS, describe, defaultsFor } from "../src/data/runeParams";
import { STAVES, STRATEGY_OF } from "../src/data/staves";

const H = 3_600_000;
const T0 = Date.UTC(2026, 10, 2); // a Monday

/** Hourly bars around 1,700 with a small deterministic wiggle; `shape(i)` can override the close. */
function bars(n: number, shape?: (i: number, prev: number) => number): Bar[] {
  const out: Bar[] = [];
  let price = 1700;
  for (let i = 0; i < n; i++) {
    const o = price;
    price = shape ? shape(i, o) : o * (1 + 0.002 * Math.sin(i / 3));
    out.push({ t: T0 + (i + 1) * H, o, h: Math.max(o, price) * 1.001, l: Math.min(o, price) * 0.999, c: price });
  }
  return out;
}

const stave = (steps: Partial<Record<string, { rune: string; params: Record<string, number | string> }>>): StaveConfig => {
  const base = STAVES.vordr.map((s) => ({ ...s, params: { ...s.params } }));
  for (const s of base) if (steps[s.stage]) Object.assign(s, steps[s.stage]);
  return { id: "t", name: "test", strategy: "cash-secured-put", steps: base };
};

test("every rune has settings, a sentence and a note on how it is computed", () => {
  assert.equal(RUNES.length, 22);
  for (const r of RUNES) {
    assert.ok(RUNE_PARAMS[r.id], `${r.id} has no settings`);
    assert.ok(RUNE_NOTES[r.id]?.how, `${r.id} has no note`);
    assert.notEqual(describe(r.id, defaultsFor(r.id)), r.id, `${r.id} has no sentence`);
  }
  const glyphs = RUNES.map((r) => r.glyph);
  assert.equal(new Set(glyphs).size, glyphs.length, "two runes share a glyph");
});

test("move pause: no entry for N hours after a sharp hourly move", () => {
  const b = bars(24 * 40, (i, p) => (i === 24 * 32 ? p * 1.05 : p * (1 + 0.002 * Math.sin(i / 3))));
  const m = marketFromBars("ETH", b, "test");
  const s = stave({ ward: { rune: "move-pause", params: { pct: 3, hours: 6 } }, weave: { rune: "take-profit", params: { pct: 5 } } });
  // Start flat on the candle of the jump, so the Ward is asked at once
  const jump = 24 * 32;
  const r = simulate(m, s, jump, b.length - 1);
  const first = r.decisions[0];
  assert.equal(first.stage, "ward");
  assert.equal(first.tone, "block");
  assert.match(first.reason, /\+5\.0% in the hour/);
  assert.ok(r.trades.length > 0, "never entered after the pause");
  assert.ok(r.trades[0].openI >= jump + 6, `opened inside the pause at ${r.trades[0].openI - jump} h`);
});

test("day filter: weekday-only agents never enter at weekends", () => {
  const b = bars(24 * 45);
  const m = marketFromBars("ETH", b, "test");
  const s = stave({ ward: { rune: "day-filter", params: { days: "weekdays" } }, weave: { rune: "take-profit", params: { pct: 5 } }, dusk: { rune: "exit-before-expiry", params: { dte: 2, days: 1 } } });
  const r = simulate(m, s, 24 * 31, b.length - 1);
  assert.ok(r.trades.length > 0, "never entered");
  for (const t of r.trades) {
    const wd = new Date(m.bars[t.openI].t - H).getUTCDay();
    assert.ok(wd >= 1 && wd <= 5, `entered on day ${wd}`);
  }
});

test("volatility-scaled size: smaller positions when volatility is higher", () => {
  const calm = marketFromBars("ETH", bars(24 * 40, (i, p) => p * (1 + 0.002 * Math.sin(i / 3))), "calm");
  const wild = marketFromBars("ETH", bars(24 * 40, (i, p) => p * (1 + 0.02 * Math.sin(i / 3))), "wild");
  const s = stave({ lot: { rune: "vol-target", params: { pct: 30, target: 60 } } });
  const i = 24 * 39;
  const a = planEntry(calm, s, i, 10_000);
  const b = planEntry(wild, s, i, 10_000);
  assert.ok(calm.iv[i] < wild.iv[i]);
  assert.ok(a.units > b.units, `calm ${a.units} vs wild ${b.units}`);
  assert.match(a.lotReason, /at 60% volatility/);
});

test("peak drawdown halt: a fall from the best equity closes the position and pauses entries", () => {
  // Price falls steadily from day 33, so a long-ETH covered call loses
  const b = bars(24 * 50, (i, p) => (i > 24 * 33 ? p * 0.997 : p * (1 + 0.002 * Math.sin(i / 3))));
  const m = marketFromBars("ETH", b, "test");
  const s: StaveConfig = {
    id: "cc",
    name: "cc",
    strategy: "covered-call",
    steps: STAVES.skattr.map((x) => (x.stage === "fetter" ? { stage: "fetter", rune: "peak-drawdown", params: { pct: 5, days: 3 } } : x.stage === "ward" ? { stage: "ward", rune: "iv-filter", params: { op: "above", threshold: 0 } } : x)),
  };
  const r = simulate(m, s, 24 * 31, b.length - 1);
  const halt = r.decisions.find((d) => d.stage === "fetter" && d.tone === "halt");
  assert.ok(halt, "never halted");
  assert.ok(!r.trades.some((t) => t.openI > halt.i && t.openI <= halt.i + 72), "opened during the pause");
});

test("the new runes pass the stave check and bad settings are refused", () => {
  const ok = checkStave({ ...stave({ ward: { rune: "move-pause", params: { pct: 2, hours: 6 } }, lot: { rune: "vol-target", params: { pct: 30, target: 60 } } }), name: "x" });
  assert.equal(ok.ok, true, ok.errors.join("; "));
  const bad = checkStave({ ...stave({ ward: { rune: "day-filter", params: { days: "fridays" } } }), name: "x" });
  assert.equal(bad.ok, false);
});

test("house agents decide exactly as recorded (fingerprint on synthetic candles)", () => {
  const m = marketFromBars("ETH", bars(24 * 50, (i, p) => p * (1 + 0.01 * Math.sin(i / 7) + 0.004 * Math.cos(i / 2))), "test");
  const h = createHash("sha256");
  let n = 0;
  for (const id of Object.keys(STAVES) as (keyof typeof STAVES)[]) {
    const r = simulate(m, { id, name: id, strategy: STRATEGY_OF[id], steps: STAVES[id] }, 24 * 31, m.bars.length - 1);
    n += r.decisions.length;
    h.update(JSON.stringify(r.decisions.map((d) => [d.i, d.stage, d.text, d.reason])));
  }
  // Recorded 2026-12-02 with the v3 house staves on engine 2 (trading costs). The v2 staves on
  // engine 1 gave 181 decisions and 8532c8cf0f82d894. If this changes, the house agents' receipts
  // would change too: give the staves a new STAVES_VERSION instead of only editing this value.
  assert.equal(n, 179);
  assert.equal(h.digest("hex").slice(0, 16), "46466c99caad228f");
});

test("costs: a round trip with no price move loses exactly its trading costs", async () => {
  const { COSTS, legCost } = await import("../src/engine/sim");
  // Flat price, so value changes come only from time decay; take-profit never fires and the
  // exit-before-expiry closes the position early, paying costs both ways
  const flat = bars(24 * 40, (_i, p) => p);
  const m = marketFromBars("ETH", flat, "flat");
  const s = stave({ ward: { rune: "iv-filter", params: { op: "above", threshold: 0 } }, weave: { rune: "take-profit", params: { pct: 300 } }, dusk: { rune: "exit-before-expiry", params: { dte: 3, days: 1 } } });
  const r = simulate(m, s, 24 * 31, flat.length - 1);
  const t = r.trades.find((x) => x.closeI !== null)!;
  assert.ok(t, "no closed trade");
  const premiumIn = t.legs[0].entry;
  const inCost = legCost("put", 1700, premiumIn) * t.units;
  assert.ok(Math.abs(inCost - (premiumIn * COSTS.optionSpread + Math.min(1700 * COSTS.optionFee, premiumIn * COSTS.optionFeeCap)) * t.units) < 1e-9);
  assert.ok(t.costs > inCost, "the early close paid no cost");
  const closeLog = r.decisions.find((d) => d.text === "Closed")!;
  assert.match(closeLog.reason, /after .* costs/);
  // Stock legs pay 0.10% each way
  assert.ok(Math.abs(legCost("stock", 2000, 2000) - 2) < 1e-9);
  // A worthless option costs nothing to let go
  assert.equal(legCost("call", 2000, 0), 0);
});

test("recipe text: the name does not change it, a setting does, and it pins the engine version", async () => {
  const { canonicalStave } = await import("../src/engine/validate");
  const { ENGINE_VERSION } = await import("../src/engine/sim");
  const a = stave({});
  const b = { ...a, name: "another name", id: "x" };
  const c = stave({ weave: { rune: "take-profit", params: { pct: 70 } } });
  assert.equal(canonicalStave(a), canonicalStave(b));
  assert.notEqual(canonicalStave(a), canonicalStave(c));
  assert.match(canonicalStave(a), new RegExp(`"engine":"${ENGINE_VERSION}"`));
  // Defaults filled in: leaving a setting out is the same as writing its default
  const d = stave({ fetter: { rune: "daily-drawdown", params: {} } });
  const e = stave({ fetter: { rune: "daily-drawdown", params: { pct: 3 } } });
  assert.equal(canonicalStave(d), canonicalStave(e));
});

test("data check: too little history before the window, or long swap gaps, refuse the backtest", async () => {
  const { coverageOf, WARMUP_HOURS } = await import("../src/engine/coverage");
  const b = bars(24 * 60);
  const m = marketFromBars("ETH", b, "t");
  assert.equal(coverageOf(m, WARMUP_HOURS, b.length - 1).ok, true);
  assert.equal(coverageOf(m, 100, b.length - 1).ok, false);
  const gappy = bars(24 * 60).map((x, i) => (i > 24 * 40 && i <= 24 * 40 + 8 ? { ...x, src: "gap" as const } : x));
  const g = coverageOf(marketFromBars("ETH", gappy, "t"), WARMUP_HOURS, gappy.length - 1);
  assert.equal(g.ok, false);
  assert.match(g.problems.join(" "), /in a row/);
});
