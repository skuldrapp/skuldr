#!/usr/bin/env node
// skuldr: check Skuldr's receipts and daily seals yourself, against the contract on Robinhood Chain.
//   npx skuldr verify [YYYY-MM-DD] [--api https://skuldr.online] [--rpc https://robinhood.drpc.org] [--json]
//   npx skuldr --help
import { verifyDay } from "../src/verify.mjs";

const args = process.argv.slice(2);
const flag = (name, fallback) => {
  const i = args.indexOf(name);
  return i >= 0 && args[i + 1] ? args[i + 1] : fallback;
};
const help = `skuldr — verify Skuldr's sealed receipts yourself

Usage:
  npx skuldr verify [YYYY-MM-DD]   check one UTC day (default: yesterday)

Options:
  --api <url>   Skuldr server to read receipts from (default https://skuldr.online)
  --rpc <url>   Robinhood Chain RPC to read the contract from (default https://robinhood.drpc.org)
  --json        print the result as JSON

What it checks, for every receipt of the day:
  1. its hash is SHA-256 of the day's canonical decision log, recomputed here
  2. its leaf is keccak256("skuldr-receipt|scope|version|day|hash")
  3. all leaves rebuild the day's Merkle root
  4. the root stored on chain in the SkuldrReceipts contract is that root
  5. the contract itself accepts each leaf's proof (verify())
Exit code 0 when everything matches, 1 when anything does not.

Paper trading only. Not financial advice.`;

const cmd = args.find((a) => !a.startsWith("--") && !/^https?:/.test(a));
if (!cmd || args.includes("--help") || args.includes("-h")) {
  console.log(help);
  process.exit(cmd || args.length ? 0 : 1);
}
if (cmd !== "verify") {
  console.error(`Unknown command "${cmd}". Try: npx skuldr verify`);
  process.exit(1);
}

const dayArg = args.find((a) => /^\d{4}-\d{2}-\d{2}$/.test(a));
const day = dayArg ?? new Date(Date.now() - 86_400_000).toISOString().slice(0, 10);
const api = flag("--api", "https://skuldr.online").replace(/\/$/, "");
const rpc = flag("--rpc", "https://robinhood.drpc.org");

try {
  const r = await verifyDay({ day, api, rpc });
  if (args.includes("--json")) console.log(JSON.stringify(r, null, 2));
  else {
    const mark = (ok) => (ok === true ? "✓" : ok === false ? "✗" : "·");
    console.log(`Skuldr receipts for ${r.day} (UTC) · contract ${r.contract} on Robinhood Chain`);
    for (const x of r.receipts) {
      console.log(`  ${mark(x.hashOk)} hash  ${mark(x.leafOk)} leaf  ${mark(x.proofOnChain)} proof on chain   ${x.scope} (${x.version})${x.note ? ` · ${x.note}` : ""}`);
    }
    console.log(`  ${mark(r.rootOk)} Merkle root rebuilt from ${r.receipts.length} receipt${r.receipts.length === 1 ? "" : "s"}: ${r.root}`);
    console.log(`  ${mark(r.onChainOk)} root on chain: ${r.onChainRoot ?? "not sealed yet"}${r.tx ? ` (tx ${r.tx})` : ""}`);
    console.log(r.ok ? "\nEverything matches." : `\nNot verified: ${r.problems.join("; ")}`);
  }
  process.exit(r.ok ? 0 : 1);
} catch (e) {
  console.error(`skuldr: ${e.message}`);
  process.exit(1);
}
