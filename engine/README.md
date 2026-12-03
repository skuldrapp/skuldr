# Skuldr engine

The code that decides what a Skuldr agent does. It is the same files the app runs in your browser and the server runs every hour, kept at the same paths.

| Path | What |
| --- | --- |
| `src/engine/sim.ts` | The simulator. It walks hourly candles, runs the six stages, opens and closes option positions, and charges trading costs (`COSTS`). |
| `src/engine/validate.ts` | `checkStave`, which rejects a recipe that cannot run, and `canonicalStave`, whose SHA-256 is the recipe hash. |
| `src/engine/coverage.ts` | The data check before a backtest: enough history, and not too many hours without a swap. |
| `src/engine/assumptions.ts` | What the model assumes, in plain words. |
| `src/data/runes.ts`, `runeParams.ts` | The 22 rules ("runes"), their settings and ranges, and the sentence each setting reads as. |
| `src/data/staves.ts` | The four house agents' recipes: Skjold (protective put), Skattr (covered call), Vörðr (cash-secured put) and Ratatoskr (straddle). |

## How an agent decides, every hourly candle

1. **Ward**: may it enter? For example, a volatility or trend filter.
2. **Mark**: which strike. For example, by distance from the price or by delta.
3. **Lot**: how big. For example, a risk share of capital or a fixed amount.
4. **Weave**: managing the open position. For example, take profit or roll before expiry.
5. **Dusk**: the expiry to buy or sell.
6. **Fetter**: the account's risk brake. For example, halt for the day after a loss limit.

Option prices come from Black–Scholes on a modeled volatility (realized 168-hour volatility × 1.1), since Robinhood Chain has no ETH option market. Every open and close pays modeled costs: half the bid–ask spread and an exchange-style fee. Losses are shown as losses.

## Test

```bash
npm install
npm test
```

The tests include a fingerprint: the four house agents run on fixed synthetic candles must make exactly the recorded decisions. If the engine changes what an agent does, the fingerprint breaks.
