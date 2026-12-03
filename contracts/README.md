# SkuldrReceipts

One contract, [`src/SkuldrReceipts.sol`](src/SkuldrReceipts.sol). It stores one Merkle root per UTC day over every receipt the Skuldr agents produce that day.

- Only the `sealer` address set at deploy can write a root, and it is immutable.
- Each day can be written once and never changed.
- `verify(day, leaf, proof)` checks a receipt against its day's root. Pairs are hashed in sorted order.
- There is no payable function, receive or fallback, so it cannot hold funds.

## On Robinhood Chain

| | |
| --- | --- |
| Contract | `0x34985339a088270b70bf60da9d1c6ef25e17aa79` |
| Chain | Robinhood Chain, id 4663 |
| Deployed | 2026-12-02, block 128,300,856 |
| Sealer | `0x8A7F842895ae78D550Cb7e73e6A06275FE7a2644` |
| Source | [Sourcify, exact match](https://repo.sourcify.dev/contracts/full_match/4663/0x34985339a088270b70bf60da9d1c6ef25e17aa79/) |
| Record | [`deployments/4663.json`](deployments/4663.json) |

The first root on chain is for 2026-12-02. It was written in block 128,587,032, and one seal costs about 0.0000009 ETH. Earlier days kept off-chain roots.

## Leaf format

```
keccak256(utf8("skuldr-receipt|" + scope + "|" + version + "|" + day + "|" + sha256OfTheDay))
```

`scope` is `house` for the four house agents (with `version` = their settings, e.g. `v3`), or a user agent's id (`ag-…`, version `1`). Every leaf and proof is served at `https://skuldr.online/api/seal/YYYY-MM-DD`.

## Test

```bash
forge test   # 5 tests: written once, only the sealer, no empty root, proofs, no funds
```
