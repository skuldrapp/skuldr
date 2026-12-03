/**
 * The stave engine: walks hourly bars and runs one stave through its six stages.
 *
 *   Ward    may it open a position now?      (only while flat and not halted)
 *   Mark    which strike?                    (at entry)
 *   Lot     how many units?                  (at entry)
 *   Weave   manage the open position          (every bar)
 *   Dusk    which expiry, and when to leave  (at entry, then every bar)
 *   Fetter  account-wide brakes              (every bar)
 *
 * Options are priced with Black–Scholes on the market's modeled IV. Sizes are in units of the
 * underlying token (one option covers one unit). Since engine version 2, every open and early
 * close pays trading costs (see COSTS). Every decision is written to the log with its reason,
 * in the words the landing page uses for the same settings.
 */
import { blackScholes } from "../lib/payoff";
import { defaultsFor, describe, type Params } from "../data/runeParams";
import type { StaveStep, StrategyId } from "../data/staves";
import type { Stage } from "../lib/runes";
import { fmtDay, type Market } from "./market";
import { num as fmtNum } from "../lib/format";

export interface StaveConfig {
  id: string;
  name: string;
  strategy: StrategyId;
  steps: StaveStep[];
}

export type Tone = "pass" | "block" | "open" | "hold" | "close" | "halt";

export interface Decision {
  i: number;
  t: number;
  stage: Stage["id"];
  rune: string;
  tone: Tone;
  text: string;
  reason: string;
  pnl?: number;
}

type LegKind = "stock" | "call" | "put";
export interface Leg {
  kind: LegKind;
  side: 1 | -1;
  strike?: number;
  /** Entry price per unit: the stock price, or the option premium */
  entry: number;
}

export interface Trade {
  id: number;
  openI: number;
  closeI: number | null;
  legs: Leg[];
  units: number;
  expiryI: number;
  basis: number;
  /** Net of costs */
  pnl: number;
  /** Trading costs paid so far: at the open, and at the close once closed */
  costs: number;
  exit: string;
}

export interface SimResult {
  capital: number;
  from: number;
  to: number;
  equity: number[];
  trades: Trade[];
  decisions: Decision[];
  open: Trade | null;
  stats: { finalEquity: number; ret: number; maxDrawdown: number; closed: number; winRate: number };
}

export const RATE = 0.04;
export const DEFAULT_CAPITAL = 10_000;

/**
 * Engine versions change what a stave does with the same candles, so they are part of every
 * recipe hash. 1: no trading costs. 2 (2026-12-02): costs per COSTS.
 */
export const ENGINE_VERSION = "2";

/**
 * Trading costs, charged on every open and every close before expiry (settlement at expiry pays
 * none on its options). Set from common practice, not from a venue, since Robinhood Chain has no
 * ETH option market:
 * - options pay half the bid–ask spread, 3% of the premium, plus a fee of 0.03% of the ETH price
 *   per option, capped at 12.5% of the premium (the usual option-exchange fee shape);
 * - ETH bought or sold pays 0.10%: the pool fee plus price impact on Uniswap v4.
 */
export const COSTS = {
  optionSpread: 0.03,
  optionFee: 0.0003,
  optionFeeCap: 0.125,
  spot: 0.001,
};

/** Cost per unit to trade one leg at underlying price S, the leg's price being `price`. */
export function legCost(kind: LegKind, S: number, price: number): number {
  if (kind === "stock") return S * COSTS.spot;
  if (price <= 1e-9) return 0;
  return price * COSTS.optionSpread + Math.min(S * COSTS.optionFee, price * COSTS.optionFeeCap);
}

export const STRATEGY_IDS: StrategyId[] = ["protective-put", "covered-call", "cash-secured-put", "straddle"];

export const STRATEGIES: Record<StrategyId, { label: string; primary: "call" | "put"; legs: { kind: LegKind; side: 1 | -1 }[] }> = {
  "protective-put": { label: "Protective put", primary: "put", legs: [{ kind: "stock", side: 1 }, { kind: "put", side: 1 }] },
  "covered-call": { label: "Covered call", primary: "call", legs: [{ kind: "stock", side: 1 }, { kind: "call", side: -1 }] },
  "cash-secured-put": { label: "Cash-secured put", primary: "put", legs: [{ kind: "put", side: -1 }] },
  straddle: { label: "Straddle", primary: "call", legs: [{ kind: "call", side: 1 }, { kind: "put", side: 1 }] },
};

export const money = (v: number) => v.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const signedMoney = (v: number) => `${v >= 0 ? "+" : "−"}${money(Math.abs(v))}`;

export function legsText(legs: Leg[], units: number, symbol: string): string {
  return legs
    .map((l) =>
      l.kind === "stock"
        ? `${l.side > 0 ? "+" : "\u2212"}${fmtUnits(units)} ${symbol} at ${money(l.entry)}`
        : `${l.side > 0 ? "+" : "\u2212"}${fmtUnits(units)} ${l.kind} ${l.strike} at ${money(l.entry)}`,
    )
    .join(", ");
}

function optionPrice(kind: "call" | "put", S: number, K: number, daysLeft: number, iv: number): number {
  if (daysLeft <= 1e-6) return kind === "call" ? Math.max(S - K, 0) : Math.max(K - S, 0);
  return blackScholes(kind, { spot: S, iv, days: daysLeft, rate: RATE }, K).price;
}

function optionDelta(kind: "call" | "put", S: number, K: number, daysLeft: number, iv: number): number {
  return blackScholes(kind, { spot: S, iv, days: Math.max(daysLeft, 1 / 24), rate: RATE }, K).delta;
}

/** Strike grid: 5 apart above 1,000 (ETH), 1 apart above 50, else 0.50 apart */
const strikeStep = (S: number) => (S >= 1000 ? 5 : S >= 50 ? 1 : 0.5);
const roundStrike = (S: number, x: number) => Math.round(x / strikeStep(S)) * strikeStep(S);
/** Size grid: hundredths of a unit for a high-priced underlying (one ETH is well over 1,000), whole units otherwise */
export const unitStep = (S: number) => (S >= 500 ? 0.01 : 1);
const floorUnits = (x: number, S: number) => {
  const st = unitStep(S);
  return Math.max(0, Math.round(Math.floor(x / st + 1e-9) * st * 100) / 100);
};
export const fmtUnits = (u: number) => (Number.isInteger(u) ? String(u) : u.toFixed(2));

function sma(m: Market, i: number, window: number): number {
  const from = Math.max(0, i - window + 1);
  let sum = 0;
  for (let k = from; k <= i; k++) sum += m.bars[k].c;
  return sum / (i - from + 1);
}

export interface EntryPlan {
  S: number;
  K: number;
  days: number;
  expiryI: number;
  legs: Leg[];
  units: number;
  basis: number;
  maxLoss: number;
  notional: number;
  primary: "call" | "put";
  markReason: string;
  lotReason: string;
  fetterNote: string;
  /** Trading costs to open the position, in total */
  entryCost: number;
}

/** Mark, Dusk, Lot and the Fetter exposure cap for a new position at bar i. Units may be 0. */
export function planEntry(m: Market, stave: StaveConfig, i: number, equity: number): EntryPlan {
  const stepOf = (stage: Stage["id"]) => stave.steps.find((s) => s.stage === stage)!;
  const paramsOf = (stage: Stage["id"]): Params => ({ ...defaultsFor(stepOf(stage).rune), ...stepOf(stage).params });
  const num = (p: Params, k: string) => Number(p[k]);
  const strat = STRATEGIES[stave.strategy];
  const mark = stepOf("mark");
  const lot = stepOf("lot");
  const dusk = stepOf("dusk");
  const fetter = stepOf("fetter");
  const mp = paramsOf("mark");
  const lp = paramsOf("lot");
  const dp = paramsOf("dusk");
  const fp = paramsOf("fetter");

  const S = m.bars[i].c;
  const iv = m.iv[i];
  const days = dusk.rune === "exit-before-expiry" ? num(dp, "dte") : num(dp, "days");
  const primary = strat.primary;

  // Mark
  let K = S;
  let markReason = "";
  if (mark.rune === "strike-distance") {
    const pct = num(mp, "pct");
    K = roundStrike(S, primary === "put" ? S * (1 - pct / 100) : S * (1 + pct / 100));
    markReason = pct === 0 ? `At the money, price ${money(S)}` : `${pct}% ${primary === "put" ? "below" : "above"} ${money(S)}`;
  } else {
    let best = S;
    let bestErr = Infinity;
    for (let x = S * 0.6; x <= S * 1.4; x += strikeStep(S)) {
      const k = roundStrike(S, x);
      const err =
        mark.rune === "strike-delta"
          ? Math.abs(Math.abs(optionDelta(primary, S, k, days, iv)) - num(mp, "delta"))
          : Math.abs(optionPrice(primary, S, k, days, iv) - num(mp, "premium"));
      if (err < bestErr) {
        bestErr = err;
        best = k;
      }
    }
    K = best;
    markReason =
      mark.rune === "strike-delta"
        ? `Delta ${fmtNum(optionDelta(primary, S, K, days, iv))}, target ${fmtNum(num(mp, "delta"))}`
        : `Premium ${money(optionPrice(primary, S, K, days, iv))}, target ${money(num(mp, "premium"))}`;
  }

  const legs: Leg[] = strat.legs.map((l) =>
    l.kind === "stock" ? { kind: "stock", side: l.side, entry: S } : { kind: l.kind, side: l.side, strike: K, entry: optionPrice(l.kind, S, K, days, iv) },
  );
  const prem = (kind: LegKind) => legs.find((l) => l.kind === kind)?.entry ?? 0;

  // Risk, basis and notional per unit
  let maxLoss: number;
  let basis: number;
  let notional: number;
  switch (stave.strategy) {
    case "protective-put":
      maxLoss = S - K + prem("put");
      basis = maxLoss;
      notional = S;
      break;
    case "covered-call":
      maxLoss = S - prem("call");
      basis = prem("call");
      notional = S;
      break;
    case "cash-secured-put":
      maxLoss = K - prem("put");
      basis = prem("put");
      notional = K;
      break;
    case "straddle":
      maxLoss = prem("call") + prem("put");
      basis = maxLoss;
      notional = maxLoss;
      break;
  }

  // Lot
  let units: number;
  let lotReason: string;
  if (lot.rune === "risk-per-position") {
    units = floorUnits((equity * num(lp, "pct")) / 100 / Math.max(maxLoss, 1e-6), S);
    lotReason = `Risk ${num(lp, "pct")}% of ${money(equity)}, max loss ${money(maxLoss)} per unit`;
  } else if (lot.rune === "vol-target") {
    const scale = Math.min(2, num(lp, "target") / 100 / Math.max(iv, 1e-6));
    const alloc = (equity * num(lp, "pct")) / 100 * scale;
    units = floorUnits(alloc / notional, S);
    lotReason = `${num(lp, "pct")}% of ${money(equity)} at ${num(lp, "target")}% volatility, IV ${Math.round(iv * 100)}%: ${money(alloc)}`;
  } else if (lot.rune === "fixed-capital") {
    units = floorUnits(num(lp, "amount") / notional, S);
    lotReason = `${money(num(lp, "amount"))} at ${money(notional)} per unit`;
  } else {
    units = floorUnits(Math.min(num(lp, "max"), equity / notional), S);
    lotReason = `Cap ${num(lp, "max")} units, ${money(notional)} per unit`;
  }

  // Fetter: exposure cap trims the size
  let fetterNote = "";
  if (fetter.rune === "max-exposure") {
    const cap = floorUnits((equity * num(fp, "pct")) / 100 / notional, S);
    if (units > cap) {
      fetterNote = `Size cut from ${fmtUnits(units)} to ${fmtUnits(cap)} by the ${num(fp, "pct")}% exposure cap`;
      units = cap;
    }
  }

  const unitsOut = Math.max(0, units);
  const entryCost = legs.reduce((s, l) => s + legCost(l.kind, S, l.kind === "stock" ? S : l.entry), 0) * unitsOut;
  return { S, K, days, expiryI: i + days * 24, legs, units: unitsOut, basis, maxLoss, notional, primary, markReason, lotReason, fetterNote, entryCost };
}

export function simulate(m: Market, stave: StaveConfig, from: number, to: number, capital = DEFAULT_CAPITAL): SimResult {
  const stepOf = (stage: Stage["id"]) => stave.steps.find((s) => s.stage === stage)!;
  const paramsOf = (stage: Stage["id"]): Params => ({ ...defaultsFor(stepOf(stage).rune), ...stepOf(stage).params });
  const num = (p: Params, k: string) => Number(p[k]);
  const strat = STRATEGIES[stave.strategy];

  const ward = stepOf("ward");
  const mark = stepOf("mark");
  const lot = stepOf("lot");
  const weave = stepOf("weave");
  const dusk = stepOf("dusk");
  const fetter = stepOf("fetter");
  const wp = paramsOf("ward");
  const vp = paramsOf("weave");
  const dp = paramsOf("dusk");
  const fp = paramsOf("fetter");

  const decisions: Decision[] = [];
  const trades: Trade[] = [];
  const equity: number[] = [];
  const log = (i: number, stage: Stage["id"], rune: string, tone: Tone, text: string, reason: string, pnl?: number) =>
    decisions.push({ i, t: m.bars[i].t, stage, rune, tone, text, reason, pnl });

  let cash = capital;
  let open: Trade | null = null;
  let peakPnl = 0;
  let lastWard: "pass" | "block" | null = null;
  let cooldownUntil = -1;
  let haltedDay = "";
  let dayKeyNow = "";
  let dayStartEquity = capital;
  let lastLotBlock = "";
  let peakEq = capital;
  let pausedUntil = -1;

  const valuePerUnit = (t: Trade, i: number) => {
    const S = m.bars[i].c;
    const daysLeft = (t.expiryI - i) / 24;
    return t.legs.reduce((sum, leg) => {
      if (leg.kind === "stock") return sum + leg.side * (S - leg.entry);
      return sum + leg.side * (optionPrice(leg.kind, S, leg.strike!, daysLeft, m.iv[i]) - leg.entry);
    }, 0);
  };
  /** Change in the position's value since the open, before costs */
  const pnlOf = (t: Trade, i: number) => valuePerUnit(t, i) * t.units;
  /** Cost to close at bar i: options that expire settle for free, ETH is always sold through the pool */
  const exitCost = (t: Trade, i: number) => {
    const S = m.bars[i].c;
    const daysLeft = (t.expiryI - i) / 24;
    return (
      t.legs.reduce((sum, leg) => {
        if (leg.kind === "stock") return sum + legCost("stock", S, S);
        if (daysLeft <= 1e-6) return sum;
        return sum + legCost(leg.kind, S, optionPrice(leg.kind, S, leg.strike!, daysLeft, m.iv[i]));
      }, 0) * t.units
    );
  };

  const close = (i: number, stage: Stage["id"], rune: string, why: string, tone: Tone = "close") => {
    if (!open) return;
    const change = pnlOf(open, i);
    const out = exitCost(open, i);
    const pnl = change - open.costs - out;
    open.closeI = i;
    open.costs += out;
    open.pnl = pnl;
    open.exit = why;
    cash += change - out;
    log(i, stage, rune, tone, "Closed", `${why} · P/L ${signedMoney(pnl)} after ${money(open.costs)} costs`, pnl);
    open = null;
    peakPnl = 0;
    cooldownUntil = i + 24;
  };

  /** Ward: may the agent open now? */
  const wardCheck = (i: number): { ok: boolean; reason: string } => {
    const S = m.bars[i].c;
    switch (ward.rune) {
      case "iv-filter": {
        const rank = m.ivRank[i];
        const thr = num(wp, "threshold");
        const ok = wp.op === "above" ? rank >= thr : rank < thr;
        return { ok, reason: ok ? `IV rank ${rank} ${wp.op === "above" ? "≥" : "<"} ${thr}` : `IV rank ${rank}, needs ${wp.op === "above" ? "at least" : "below"} ${thr}` };
      }
      case "trend-filter": {
        const w = num(wp, "window");
        const avg = sma(m, i, w);
        const ok = wp.op === "above" ? S > avg : S < avg;
        return { ok, reason: `Price ${money(S)} ${S > avg ? "above" : "below"} its ${w}-hour average ${money(avg)}` };
      }
      case "earnings-pause": {
        const h = num(wp, "hours");
        const next = m.earnings.find((e) => e >= i);
        const ok = next === undefined || next - i > h;
        return { ok, reason: ok ? `No earnings in the next ${h} h` : `Earnings in ${next! - i} h` };
      }
      case "move-pause": {
        const thr = num(wp, "pct") / 100;
        const hours = num(wp, "hours");
        for (let k = i; k > i - hours && k >= 1; k--) {
          const mv = m.bars[k].c / m.bars[k - 1].c - 1;
          if (Math.abs(mv) >= thr) {
            const at = new Date(m.bars[k].t).getUTCHours();
            return { ok: false, reason: `${mv >= 0 ? "+" : "−"}${(Math.abs(mv) * 100).toFixed(1)}% in the hour to ${String(at).padStart(2, "0")}:00 UTC; out for ${hours} h after a ${num(wp, "pct")}% move` };
          }
        }
        return { ok: true, reason: `No hourly move of ${num(wp, "pct")}% in the last ${hours} h` };
      }
      case "day-filter": {
        const wd = new Date(m.bars[i].t - 3_600_000).getUTCDay();
        const weekend = wd === 0 || wd === 6;
        const ok = wp.days === "weekends" ? weekend : !weekend;
        const name = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"][wd];
        return { ok, reason: `${name} (UTC) is ${weekend ? "a weekend day" : "a weekday"}` };
      }
      case "session-window": {
        const hour = new Date(m.bars[i].t).getUTCHours();
        const f = num(wp, "from");
        const tt = num(wp, "to");
        const ok = hour >= f && hour < tt;
        return { ok, reason: `${String(hour).padStart(2, "0")}:00 UTC is ${ok ? "inside" : "outside"} ${f}:00–${tt}:00` };
      }
      default:
        return { ok: true, reason: "No filter" };
    }
  };

  /** Open a position from the plan, or log why it could not be sized. */
  const tryOpen = (i: number, why: "entry" | "roll") => {
    const plan = planEntry(m, stave, i, cash);
    const day = new Date(m.bars[i].t).toISOString().slice(0, 10);
    if (plan.units <= 0) {
      if (lastLotBlock !== day) {
        log(i, "lot", lot.rune, "block", "No position", `Size rounds to 0 units \u00b7 ${plan.fetterNote || plan.lotReason}`);
        lastLotBlock = day;
      }
      return;
    }
    const trade: Trade = { id: trades.length + 1, openI: i, closeI: null, legs: plan.legs, units: plan.units, expiryI: plan.expiryI, basis: plan.basis, pnl: -plan.entryCost, costs: plan.entryCost, exit: "" };
    trades.push(trade);
    open = trade;
    cash -= plan.entryCost;
    peakPnl = 0;

    log(i, "mark", mark.rune, "open", `${plan.primary === "put" ? "Put" : "Call"} ${plan.K}`, plan.markReason);
    log(i, "lot", lot.rune, "open", `${fmtUnits(plan.units)} units`, plan.lotReason);
    // Dated from the entry, not from a bar: the expiry may lie past the newest candle, and a
    // finished day's text must not change as later candles arrive
    log(i, "dusk", dusk.rune, "open", `Expiry ${fmtDay(m.bars[i].t + plan.days * 86_400_000)}`, describe(dusk.rune, dp));
    if (plan.fetterNote) log(i, "fetter", fetter.rune, "hold", "Size trimmed", plan.fetterNote);
    log(i, "weave", weave.rune, "open", why === "roll" ? "Rolled" : "Opened", `${strat.label}: ${legsText(plan.legs, plan.units, m.symbol)} · costs ${money(plan.entryCost)}`);
  };

  for (let i = from; i <= to; i++) {
    const bar = m.bars[i];
    const day = new Date(bar.t).toISOString().slice(0, 10);
    if (day !== dayKeyNow) {
      dayKeyNow = day;
      dayStartEquity = cash + (open ? pnlOf(open, i - 1 >= from ? i - 1 : i) : 0);
    }

    // Weave and Dusk on the open position
    if (open) {
      const trade: Trade = open;
      // Net of the opening costs: take-profit and stops act on what the position has really made
      const pnl = pnlOf(trade, i) - trade.costs;
      const daysLeft = (trade.expiryI - i) / 24;
      const basisTotal = trade.basis * trade.units;
      peakPnl = Math.max(peakPnl, pnl);

      if (i >= trade.expiryI) {
        close(i, "dusk", dusk.rune, "Expired and settled");
      } else if (dusk.rune === "exit-before-expiry" && daysLeft <= num(dp, "days")) {
        close(i, "dusk", dusk.rune, `Closed ${num(dp, "days")} day${num(dp, "days") === 1 ? "" : "s"} before expiry`);
      } else if (weave.rune === "take-profit" && pnl >= (num(vp, "pct") / 100) * basisTotal) {
        close(i, "weave", weave.rune, `Take profit at ${Math.round((pnl / basisTotal) * 100)}% of basis`);
      } else if (weave.rune === "stop-loss" && pnl <= -(num(vp, "pct") / 100) * basisTotal) {
        close(i, "weave", weave.rune, `Stop at ${Math.round((pnl / basisTotal) * 100)}% of basis`);
      } else if (weave.rune === "trailing-stop" && peakPnl > 0 && peakPnl - pnl >= (num(vp, "pct") / 100) * basisTotal) {
        close(i, "weave", weave.rune, `Gave back ${Math.round(((peakPnl - pnl) / basisTotal) * 100)}% from the peak`);
      } else if (weave.rune === "roll" && daysLeft <= num(vp, "days")) {
        close(i, "weave", weave.rune, `${Math.ceil(daysLeft)} days left, rolling`, "hold");
        cooldownUntil = i;
        tryOpen(i, "roll");
      }
    }

    // Fetter: daily loss brake
    const eqNow = cash + (open ? pnlOf(open, i) : 0);
    if (fetter.rune === "daily-drawdown" && haltedDay !== day) {
      const lossPct = ((dayStartEquity - eqNow) / dayStartEquity) * 100;
      if (lossPct >= num(fp, "pct")) {
        haltedDay = day;
        if (open) close(i, "fetter", fetter.rune, `Halted: daily loss ${lossPct.toFixed(1)}% ≥ ${num(fp, "pct")}%`, "halt");
        else log(i, "fetter", fetter.rune, "halt", "Halted", `Daily loss ${lossPct.toFixed(1)}% ≥ ${num(fp, "pct")}%, no entries until 00:00 UTC`);
      }
    }

    // Fetter: pause after a fall from the best equity so far
    if (fetter.rune === "peak-drawdown") {
      const eq = cash + (open ? pnlOf(open, i) : 0);
      if (i > pausedUntil) {
        peakEq = Math.max(peakEq, eq);
        const fall = ((peakEq - eq) / peakEq) * 100;
        if (fall >= num(fp, "pct")) {
          pausedUntil = i + num(fp, "days") * 24;
          const why = `Fell ${fall.toFixed(1)}% from the peak ${money(peakEq)}; paused ${num(fp, "days")} days`;
          if (open) close(i, "fetter", fetter.rune, why, "halt");
          else log(i, "fetter", fetter.rune, "halt", "Halted", why);
          peakEq = cash;
        }
      } else peakEq = Math.max(peakEq, eq);
    }

    // Ward and entry while flat
    if (!open && haltedDay !== day && i > cooldownUntil && i > pausedUntil && i < to) {
      const w = wardCheck(i);
      if (!w.ok) {
        if (lastWard !== "block") log(i, "ward", ward.rune, "block", "Held back", w.reason);
        lastWard = "block";
      } else {
        log(i, "ward", ward.rune, "pass", "Pass", w.reason);
        lastWard = "pass";
        tryOpen(i, "entry");
      }
    }

    equity.push(cash + (open ? pnlOf(open, i) : 0));
  }

  const finalEquity = equity[equity.length - 1] ?? capital;
  let peak = capital;
  let maxDrawdown = 0;
  for (const e of equity) {
    peak = Math.max(peak, e);
    maxDrawdown = Math.max(maxDrawdown, (peak - e) / peak);
  }
  const closedTrades = trades.filter((t) => t.closeI !== null);
  const wins = closedTrades.filter((t) => t.pnl > 0).length;
  if (open) {
    const t: Trade = open;
    t.pnl = pnlOf(t, to) - t.costs;
  }

  return {
    capital,
    from,
    to,
    equity,
    trades,
    decisions,
    open,
    stats: {
      finalEquity,
      ret: finalEquity / capital - 1,
      maxDrawdown,
      closed: closedTrades.length,
      winRate: closedTrades.length ? wins / closedTrades.length : 0,
    },
  };
}
