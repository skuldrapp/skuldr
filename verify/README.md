# skuldr

Check Skuldr's sealed agent receipts yourself, from a terminal. No account, no keys.

```bash
npx skuldr verify 2026-12-02
```

```
Skuldr receipts for 2026-12-02 (UTC) · contract 0x34985339a088270b70bf60da9d1c6ef25e17aa79 on Robinhood Chain
  ✓ hash  ✓ leaf  ✓ proof on chain   house (v3)
  ✓ Merkle root rebuilt from 1 receipt: 0xdbdaec68…1813a34f
  ✓ root on chain: 0xdbdaec68…1813a34f (tx 0xd1cf2ddf…ca9eea09)

Everything matches.
```

[Skuldr](https://skuldr.online) runs no-code options agents on paper (virtual money) over ETH on Robinhood Chain. Every decision an agent makes is logged, each UTC day's log is hashed, and all of a day's receipts go into one Merkle root. That root is written once to the [SkuldrReceipts](https://repo.sourcify.dev/contracts/full_match/4663/0x34985339a088270b70bf60da9d1c6ef25e17aa79/) contract, and the contract cannot change it later.

## What it checks

For every receipt of the day:

1. **hash**: SHA-256 of the day's canonical decision log, recomputed here from the log the server serves.
2. **leaf**: `keccak256("skuldr-receipt|" + scope + "|" + version + "|" + day + "|" + hash)`.
3. **root**: all leaves, sorted and hashed in pairs, rebuild the day's Merkle root.
4. **on chain**: the root stored in the contract for that day is that root.
5. **proof on chain**: the contract's own `verify(day, leaf, proof)` accepts each receipt.

The exit code is 0 when everything matches, and 1 otherwise. The reason is printed.

## Options

```
npx skuldr verify [YYYY-MM-DD]     default: yesterday (UTC)
  --api <url>    Skuldr server (default https://skuldr.online)
  --rpc <url>    Robinhood Chain RPC (default https://robinhood.drpc.org)
  --json         machine-readable result
```

Roots go on chain after 00:00 UTC for each finished day, starting with 2026-12-02. Earlier days have off-chain roots only.

## As a library

```js
import { verifyDay, leafOf, merkleRoot, verifyProof } from "skuldr";
const result = await verifyDay({ day: "2026-12-02" });
```

## Notes

Paper trading only. Not financial advice. MIT licensed. Source: [github.com/skuldrapp/skuldr](https://github.com/skuldrapp/skuldr).
