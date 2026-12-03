/**
 * What the engine assumes, in plain words. Shown on the Backtest, Proof and Rules pages and served
 * by the server's /api/verify, so every place says the same thing.
 */
export const MODEL_ASSUMPTIONS = [
  "Options are simulated, not traded: European Black–Scholes on a modeled volatility (168-hour realized × 1.1, kept between 10% and 150%), with a 4% rate.",
  "One option covers one ETH. Sizes go in steps of 0.01 ETH and strikes are 5 apart.",
  "Every open and every close before expiry pays trading costs: half the bid–ask spread (3% of an option's premium), an option fee of 0.03% of the ETH price capped at 12.5% of the premium, and 0.10% on ETH bought or sold. Settlement at expiry pays none on its options.",
  "An expiry settles at intrinsic value on the candle N × 24 hours after entry.",
  "Candles from before live indexing began are sampled (one 100-block window every 15 minutes), so their highs and lows can miss short spikes.",
  "Agents decide once per closed hourly candle, around the clock.",
];

/** One line per strategy: what the position is, in plain words. */
export const STRATEGY_LINES: Record<string, string> = {
  "protective-put": "Holds ETH with a put below the price as a floor",
  "covered-call": "Holds ETH and sells a call above the price for income",
  "cash-secured-put": "Sells a put below the price, backed by cash",
  straddle: "Buys a call and a put at the price, for a big move either way",
};
