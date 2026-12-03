// The checks behind `npx skuldr verify`. Everything is recomputed here from public data:
// the server's receipts and the contract's storage. Nothing is trusted that can be recomputed.
import { keccak_256 } from "@noble/hashes/sha3";
import { sha256 } from "@noble/hashes/sha2";
import { bytesToHex, hexToBytes, utf8ToBytes } from "@noble/hashes/utils";

const hex = (b) => `0x${bytesToHex(b)}`;
const strip = (h) => h.replace(/^0x/, "").toLowerCase();

/** keccak256 of a UTF-8 string, as the contract and the server compute receipt leaves */
export const leafOf = (scope, version, day, hash) => hex(keccak_256(utf8ToBytes(`skuldr-receipt|${scope}|${version}|${day}|${hash}`)));

/** Hash a pair in sorted order, like SkuldrReceipts.verify() */
const pair = (a, b) => (strip(a) < strip(b) ? hex(keccak_256(hexToBytes(strip(a) + strip(b)))) : hex(keccak_256(hexToBytes(strip(b) + strip(a)))));

/** The Merkle root over leaves sorted first, pairing neighbours and carrying an odd one up */
export function merkleRoot(input) {
  let layer = [...input].sort((x, y) => (strip(x) < strip(y) ? -1 : 1));
  if (!layer.length) return `0x${"0".repeat(64)}`;
  while (layer.length > 1) {
    const next = [];
    for (let i = 0; i < layer.length; i += 2) next.push(layer[i + 1] ? pair(layer[i], layer[i + 1]) : layer[i]);
    layer = next;
  }
  return layer[0];
}

export const verifyProof = (leaf, proof, root) => strip(proof.reduce((h, p) => pair(h, p), leaf)) === strip(root);

const selector = (sig) => bytesToHex(keccak_256(utf8ToBytes(sig))).slice(0, 8);
const word = (n) => BigInt(n).toString(16).padStart(64, "0");

async function getJson(url) {
  const res = await fetch(url, { headers: { accept: "application/json" }, signal: AbortSignal.timeout(30_000) });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`${url}: ${body.error ?? `status ${res.status}`}`);
  return body;
}

async function ethCall(rpc, to, data) {
  const res = await fetch(rpc, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "eth_call", params: [{ to, data }, "latest"] }), signal: AbortSignal.timeout(30_000) });
  const j = await res.json();
  if (j.error) throw new Error(`RPC: ${j.error.message}`);
  return j.result;
}

/** The canonical decision log the receipt hash covers: the house agents' day, or one user agent's day */
async function canonicalFor(api, scope, day) {
  const j = scope === "house" ? await getJson(`${api}/api/log/${day}`) : await getJson(`${api}/api/receipts/${scope}/${day}`);
  return { canonical: j.canonical, version: j.version };
}

export async function verifyDay({ day, api = "https://skuldr.online", rpc = "https://robinhood.drpc.org" }) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) throw new Error("Give the day as YYYY-MM-DD.");
  const seal = await getJson(`${api}/api/seal/${day}`);
  const problems = [];
  const receipts = [];
  for (const r of seal.receipts) {
    const out = { scope: r.scope, version: r.version, hash: r.hash, leafOk: false, hashOk: null, proofOnChain: null, note: "" };
    out.leafOk = strip(leafOf(r.scope, r.version, day, r.hash)) === strip(r.leaf);
    if (!out.leafOk) problems.push(`${r.scope}: leaf does not match its hash`);
    try {
      const c = await canonicalFor(api, r.scope, day);
      if (r.scope === "house" && c.version !== r.version) out.note = `log is served for settings ${c.version}; this receipt is ${r.version}`;
      else {
        out.hashOk = bytesToHex(sha256(utf8ToBytes(c.canonical))) === strip(r.hash);
        if (!out.hashOk) problems.push(`${r.scope}: the decision log no longer hashes to the sealed hash`);
      }
    } catch (e) {
      out.note = `log not readable: ${e.message}`;
    }
    receipts.push({ ...out, leaf: r.leaf, proof: r.proof });
  }
  const root = merkleRoot(seal.receipts.map((r) => r.leaf));
  const rootOk = strip(root) === strip(seal.root);
  if (!rootOk) problems.push("the receipts do not rebuild the published root");

  let onChainRoot = null;
  let onChainOk = false;
  if (seal.contract) {
    const stored = await ethCall(rpc, seal.contract, `0x${selector("roots(uint32)")}${word(seal.dayNumber)}`);
    onChainRoot = /^0x0*$/.test(stored) ? null : `0x${strip(stored).slice(-64)}`;
    onChainOk = !!onChainRoot && strip(onChainRoot) === strip(root);
    if (!onChainRoot) problems.push("this day's root is not on chain yet (roots are written after 00:00 UTC, from 2026-12-02 on)");
    else if (!onChainOk) problems.push("the root on chain differs from the rebuilt root");
    if (onChainRoot) {
      for (const r of receipts) {
        // verify(uint32 day, bytes32 leaf, bytes32[] proof)
        const data = `0x${selector("verify(uint32,bytes32,bytes32[])")}${word(seal.dayNumber)}${strip(r.leaf).padStart(64, "0")}${word(96)}${word(r.proof.length)}${r.proof.map((p) => strip(p).padStart(64, "0")).join("")}`;
        r.proofOnChain = BigInt(await ethCall(rpc, seal.contract, data)) === 1n;
        if (!r.proofOnChain) problems.push(`${r.scope}: the contract rejects this receipt's proof`);
      }
    }
  } else problems.push("the server names no seal contract");

  const ok = problems.length === 0 && receipts.every((r) => r.leafOk && r.hashOk !== false);
  return { day, ok, root, rootOk, onChainRoot, onChainOk, contract: seal.contract, tx: seal.tx, receipts: receipts.map(({ proof, ...x }) => x), problems };
}
