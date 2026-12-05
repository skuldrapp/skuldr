# Skuldr

**No-code options agents, on paper.** Build an agent from plain-language rules, backtest it on hourly ETH candles from Robinhood Chain, and run it with virtual capital. Every decision it makes shows its reason, and every day of decisions is sealed on chain.

- Site and app: **[skuldr.online](https://skuldr.online)**
- Proof, computed live from the server: [skuldr.online/app.html#/proof](https://skuldr.online/app.html#/proof)
- npm: [skuldr](https://www.npmjs.com/package/skuldr) (`npx skuldr verify <day>`)
- X: [@Skuldrapp](https://x.com/Skuldrapp)
- Telegram: [t.me/skuldrapp](https://t.me/skuldrapp)

Paper trading only: no real-money orders, no deposits, and no funds held. Option prices are modeled, because Robinhood Chain has no ETH option market. Not financial advice.

## What is in this repo

This repo holds the parts of Skuldr anyone should be able to audit:

| Folder | What | Check it |
| --- | --- | --- |
| [`verify/`](verify/) | The `skuldr` npm package: recomputes a day's receipts and Merkle root, and checks them against the contract | `npx skuldr verify 2026-12-02` |
| [`engine/`](engine/) | The agent engine as the app and the server run it: 22 rules ("runes") across six stages, the four house agents, the simulator with trading costs | `cd engine && npm install && npm test` |
| [`contracts/`](contracts/) | `SkuldrReceipts`, the contract that stores one root per day, written once | `cd contracts && forge test` |

The server (sign-in, holder credit ledger, AI calls) and the web app are not in this repo.

## How a decision becomes a proof

1. Each hourly candle, an agent runs its six stages in order: Ward (may it enter?), Mark (which strike), Lot (how big), Weave (managing the open position), Dusk (expiry) and Fetter (the account's risk brake). Every step is logged with its reason.
2. After a UTC day ends, that day's log is written in a canonical form and hashed with SHA-256. This is the receipt.
3. Every receipt of the day becomes a leaf: `keccak256("skuldr-receipt|scope|version|day|hash")`. The leaves build one Merkle root.
4. The root is written to [`0x34985339a088270b70bf60da9d1c6ef25e17aa79`](https://repo.sourcify.dev/contracts/full_match/4663/0x34985339a088270b70bf60da9d1c6ef25e17aa79/) on Robinhood Chain (chain 4663). The contract's source is verified on Sourcify, and a day's root can never be changed.
5. Anyone can recompute it: `npx skuldr verify <day>`.

## Tokens

Skuldr has one token on two chains. It launches on Pons on Robinhood Chain, and the same token comes to Elysium through Montra; a balance on both chains counts as one. Its contract addresses (one per chain) are posted only on skuldr.online, x.com/Skuldrapp and t.me/skuldrapp. Treat any other address as fake.

## License

MIT, see [LICENSE](LICENSE).
