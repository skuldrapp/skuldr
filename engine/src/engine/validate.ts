/**
 * Checks a stave before it runs anywhere: in the builder, on the server, or after an AI model
 * wrote it from a description. A stave is valid when it has one rune for each of the six
 * stages, each rune belongs to its stage, and every setting is inside the range the builder
 * allows. Anything else is reported as a list of plain sentences.
 */
import { RUNES } from "../data/runes";
import { RUNE_PARAMS, defaultsFor, type Params } from "../data/runeParams";
import type { StaveStep, StrategyId } from "../data/staves";
import { STAGES } from "../lib/runes";
import { ENGINE_VERSION, STRATEGY_IDS, type StaveConfig } from "./sim";

export interface Checked {
  ok: boolean;
  errors: string[];
  /** The stave with defaults filled in and numbers rounded to each setting's step; only when ok */
  stave?: StaveConfig;
}

const roundTo = (v: number, step: number) => Math.round(Math.round(v / step) * step * 1e6) / 1e6;

/**
 * The text a recipe hash is taken over: what the stave does, not what it is called. Strategy,
 * each stage's rune and settings (keys sorted), and the engine version. Two staves with the same
 * text decide exactly alike on the same candles.
 */
export function canonicalStave(s: Pick<StaveConfig, "strategy" | "steps">): string {
  const steps = STAGES.map((st) => {
    const step = s.steps.find((x) => x.stage === st.id);
    if (!step) return [st.id, null, null];
    const p = { ...defaultsFor(step.rune), ...step.params };
    return [st.id, step.rune, Object.keys(p).sort().map((k) => [k, p[k]])];
  });
  return JSON.stringify({ skuldr: "stave", engine: ENGINE_VERSION, strategy: s.strategy, steps });
}

export function checkStave(input: unknown): Checked {
  const errors: string[] = [];
  const s = (input ?? {}) as Partial<StaveConfig> & { steps?: Partial<StaveStep>[] };
  const name = typeof s.name === "string" ? s.name.trim().slice(0, 60) : "";
  if (!name) errors.push("Give the stave a name.");
  const strategy = s.strategy as StrategyId;
  if (!STRATEGY_IDS.includes(strategy)) errors.push(`Strategy must be one of: ${STRATEGY_IDS.join(", ")}.`);
  const steps: StaveStep[] = [];
  const given = Array.isArray(s.steps) ? s.steps : [];
  for (const stage of STAGES) {
    const matches = given.filter((g) => g?.stage === stage.id);
    if (matches.length !== 1) {
      errors.push(`${stage.name} needs exactly one rune (found ${matches.length}).`);
      continue;
    }
    const g = matches[0];
    const rune = RUNES.find((r) => r.id === g.rune);
    if (!rune || rune.stage !== stage.id) {
      const allowed = RUNES.filter((r) => r.stage === stage.id).map((r) => r.id);
      errors.push(`${stage.name}: "${String(g.rune)}" is not a ${stage.name} rune. Use one of: ${allowed.join(", ")}.`);
      continue;
    }
    const params: Params = defaultsFor(rune.id);
    const raw = (g.params ?? {}) as Record<string, unknown>;
    for (const p of RUNE_PARAMS[rune.id] ?? []) {
      if (!(p.key in raw)) continue;
      const v = raw[p.key];
      if (p.type === "select") {
        if (!p.options!.some((o) => o.value === v)) errors.push(`${stage.name} ${p.label}: use ${p.options!.map((o) => o.value).join(" or ")}.`);
        else params[p.key] = v as string;
      } else {
        const n = typeof v === "number" ? v : Number(v);
        if (!Number.isFinite(n) || n < p.min! || n > p.max!) errors.push(`${stage.name} ${p.label}: must be between ${p.min} and ${p.max}${p.unit ? ` ${p.unit}` : ""}.`);
        else params[p.key] = roundTo(n, p.step ?? 1);
      }
    }
    for (const k of Object.keys(raw)) if (!(RUNE_PARAMS[rune.id] ?? []).some((p) => p.key === k)) errors.push(`${stage.name}: "${k}" is not a setting of ${rune.id}.`);
    steps.push({ stage: stage.id, rune: rune.id, params });
  }
  if (given.length > STAGES.length) errors.push("A stave has six stages, no more.");

  // Settings that cannot work together
  const step = (id: string) => steps.find((x) => x.stage === id);
  const weave = step("weave");
  const dusk = step("dusk");
  if (weave?.rune === "roll" && dusk) {
    const expiry = Number(dusk.rune === "exit-before-expiry" ? dusk.params.dte : dusk.params.days);
    if (Number(weave.params.days) * 2 > expiry) errors.push(`Weave: rolling ${weave.params.days} days before a ${expiry}-day expiry would roll almost at once. Roll at most ${Math.floor(expiry / 2)} days before.`);
  }
  if (dusk?.rune === "exit-before-expiry" && Number(dusk.params.days) >= Number(dusk.params.dte)) errors.push("Dusk: the exit must come before the expiry.");
  const ward = step("ward");
  if (ward?.rune === "session-window" && Number(ward.params.from) >= Number(ward.params.to)) errors.push("Ward: the session must start before it ends.");

  if (errors.length) return { ok: false, errors };
  return { ok: true, errors, stave: { id: typeof s.id === "string" ? s.id : "", name, strategy, steps } };
}
