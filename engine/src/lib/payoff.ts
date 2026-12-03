import type { L10n } from "./lang";

/**
 * Option pricing and payoff-at-expiry for the house strategies.
 * Prices use Black–Scholes on a single underlying; payoffs are per one share.
 */

/** Standard normal CDF via the Abramowitz–Stegun 7.1.26 erf approximation (|error| < 1.5e-7). */
export function normCdf(x: number): number {
  const sign = x < 0 ? -1 : 1;
  const z = Math.abs(x) / Math.SQRT2;
  const t = 1 / (1 + 0.3275911 * z);
  const y =
    1 -
    ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) *
      t *
      Math.exp(-z * z);
  return 0.5 * (1 + sign * y);
}

export interface Market {
  spot: number;
  /** Annualised implied volatility, e.g. 0.35 */
  iv: number;
  /** Days to expiry */
  days: number;
  /** Annual risk-free rate, e.g. 0.04 */
  rate: number;
}

export type OptionKind = "call" | "put";

export function blackScholes(kind: OptionKind, m: Market, strike: number) {
  const T = m.days / 365;
  const sq = m.iv * Math.sqrt(T);
  const d1 = (Math.log(m.spot / strike) + (m.rate + (m.iv * m.iv) / 2) * T) / sq;
  const d2 = d1 - sq;
  const disc = Math.exp(-m.rate * T);
  if (kind === "call") {
    return { price: m.spot * normCdf(d1) - strike * disc * normCdf(d2), delta: normCdf(d1) };
  }
  return { price: strike * disc * normCdf(-d2) - m.spot * normCdf(-d1), delta: normCdf(d1) - 1 };
}

export type Leg =
  | { type: "stock"; side: 1 | -1; entry: number }
  | { type: OptionKind; side: 1 | -1; strike: number; premium: number };

export function legPayoff(leg: Leg, price: number): number {
  if (leg.type === "stock") return leg.side * (price - leg.entry);
  const intrinsic = leg.type === "call" ? Math.max(price - leg.strike, 0) : Math.max(leg.strike - price, 0);
  return leg.side * (intrinsic - leg.premium);
}

export function payoff(legs: Leg[], price: number): number {
  return legs.reduce((sum, leg) => sum + legPayoff(leg, price), 0);
}

export interface PayoffStats {
  breakEvens: number[];
  maxGain: number | "unbounded";
  maxLoss: number | "unbounded";
  /** Net premium paid (positive) or received (negative) per share */
  netPremium: number;
}

/** Stats measured from the payoff curve itself, not from closed-form formulas. */
export function payoffStats(legs: Leg[], lo: number, hi: number, steps = 2000): PayoffStats {
  const xs: number[] = [];
  const ys: number[] = [];
  for (let i = 0; i <= steps; i++) {
    const x = lo + ((hi - lo) * i) / steps;
    xs.push(x);
    ys.push(payoff(legs, x));
  }

  const breakEvens: number[] = [];
  for (let i = 1; i < xs.length; i++) {
    if (Math.sign(ys[i - 1]) !== Math.sign(ys[i]) && ys[i] !== 0) {
      let a = xs[i - 1];
      let b = xs[i];
      for (let k = 0; k < 60; k++) {
        const mid = (a + b) / 2;
        if (Math.sign(payoff(legs, mid)) === Math.sign(payoff(legs, a))) a = mid;
        else b = mid;
      }
      breakEvens.push((a + b) / 2);
    }
  }

  // Slope beyond the right edge decides whether gain or loss keeps growing.
  const slopeHi = payoff(legs, hi * 2) - payoff(legs, hi);
  // Payoffs are piecewise linear with kinks at the strikes, so extremes sit at a strike or an end.
  const kinks = [0, ...strikesOf(legs)].map((k) => payoff(legs, k));
  const max = Math.max(...ys, ...kinks);
  const min = Math.min(...ys, ...kinks);

  const netPremium = legs.reduce((s, l) => (l.type === "stock" ? s : s + l.side * l.premium), 0);

  return {
    breakEvens,
    maxGain: slopeHi > 1e-9 ? "unbounded" : max,
    maxLoss: slopeHi < -1e-9 ? "unbounded" : min,
    netPremium,
  };
}

/** Assumptions shared by every example on the design-system page. Labelled as an example in the UI. */
export const EXAMPLE_MARKET: Market = { spot: 100, iv: 0.35, days: 14, rate: 0.04 };

export interface HouseAgent {
  id: "skjold" | "skattr" | "vordr" | "ratatoskr";
  norse: string;
  plain: string;
  /** One-line description */
  line: L10n;
  legs: Leg[];
}

export function houseAgents(m: Market = EXAMPLE_MARKET): HouseAgent[] {
  const put95 = blackScholes("put", m, 95).price;
  const call105 = blackScholes("call", m, 105).price;
  const call100 = blackScholes("call", m, 100).price;
  const put100 = blackScholes("put", m, 100).price;
  return [
    {
      id: "skjold",
      norse: "Skjold",
      plain: "Protective put",
      line: { id: "Pegang saham, beli put sebagai perisai saat harga jatuh.", en: "Hold the shares and buy a put as a shield against a fall." },
      legs: [
        { type: "stock", side: 1, entry: m.spot },
        { type: "put", side: 1, strike: 95, premium: put95 },
      ],
    },
    {
      id: "skattr",
      norse: "Skattr",
      plain: "Covered call",
      line: { id: "Pegang saham, jual call, pungut premi seperti upeti.", en: "Hold the shares, sell a call and collect the premium like a tribute." },
      legs: [
        { type: "stock", side: 1, entry: m.spot },
        { type: "call", side: -1, strike: 105, premium: call105 },
      ],
    },
    {
      id: "vordr",
      norse: "Vörðr",
      plain: "Cash-secured put",
      line: { id: "Jual put dengan kas siaga, menunggu harga turun ke strike.", en: "Sell a put with cash set aside and wait for price to reach the strike." },
      legs: [{ type: "put", side: -1, strike: 95, premium: put95 }],
    },
    {
      id: "ratatoskr",
      norse: "Ratatoskr",
      plain: "Straddle",
      line: { id: "Beli call dan put di strike sama. Untung kalau harga lari jauh, ke mana pun.", en: "Buy a call and a put at one strike. It gains when price runs far, either way." },
      legs: [
        { type: "call", side: 1, strike: 100, premium: call100 },
        { type: "put", side: 1, strike: 100, premium: put100 },
      ],
    },
  ];
}

export const strikesOf = (legs: Leg[]): number[] =>
  [...new Set(legs.flatMap((l) => (l.type === "stock" ? [] : [l.strike])))].sort((a, b) => a - b);
