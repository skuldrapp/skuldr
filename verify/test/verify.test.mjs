// Offline checks of the verifier's hashing. They match the server and the contract:
// the leaf of the first on-chain seal (house, v3, 2026-12-02) is its root, since that day had one receipt.
import { test } from "node:test";
import assert from "node:assert/strict";
import { leafOf, merkleRoot, verifyProof } from "../src/verify.mjs";

const HOUSE_HASH_2026_12_02 = "e13aef74926ff580b6b8957309cdbf4fe89e00586fc2d54f94e769a4654f9bb1";
const ROOT_2026_12_02 = "0xdbdaec68a69938effc42906aaf96864e34e70485c7bbc980913156cf1813a34f";

test("the leaf of 2026-12-02's only receipt is the root sealed on chain that day", () => {
  const leaf = leafOf("house", "v3", "2026-12-02", HOUSE_HASH_2026_12_02);
  assert.equal(leaf, ROOT_2026_12_02);
  assert.equal(merkleRoot([leaf]), ROOT_2026_12_02);
  assert.equal(verifyProof(leaf, [], ROOT_2026_12_02), true);
});

test("the root does not depend on the order of the leaves, and every proof checks", () => {
  const leaves = ["a", "b", "c", "d", "e"].map((s, i) => leafOf(`ag-${s}`, "1", "2026-12-03", String(i).repeat(64)));
  const root = merkleRoot(leaves);
  assert.equal(merkleRoot([...leaves].reverse()), root);
  // Rebuild each proof the way the server does: sorted leaves, sibling at each level, odd one carried up
  const sorted = [...leaves].sort((x, y) => (x.toLowerCase() < y.toLowerCase() ? -1 : 1));
  const proofs = sorted.map(() => []);
  let layer = sorted.map((h, i) => ({ h, members: [i] }));
  while (layer.length > 1) {
    const next = [];
    for (let i = 0; i < layer.length; i += 2) {
      const a = layer[i];
      const b = layer[i + 1];
      if (!b) {
        next.push(a);
        continue;
      }
      for (const m of a.members) proofs[m].push(b.h);
      for (const m of b.members) proofs[m].push(a.h);
      next.push({ h: merkleRoot([a.h, b.h]), members: [...a.members, ...b.members] });
    }
    layer = next;
  }
  sorted.forEach((leaf, i) => assert.equal(verifyProof(leaf, proofs[i], root), true));
  assert.equal(verifyProof(sorted[0], proofs[1], root), false, "a wrong proof fails");
});
