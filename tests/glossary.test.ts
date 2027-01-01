import { expect, it } from "vitest";
import { newGame, resolveTurn } from "../src/engine/game.ts";
import * as R from "../src/engine/rules.ts";
import { aiTurn } from "../src/ai/ai.ts";
import { lookUp, names, TERMS } from "../src/ui/glossary.ts";

it("every tooltip a long match can offer opens and has no broken values", () => {
  let s = newGame({ seed: 4242, players: (["builder", "raider", "balanced"] as const).map((personality, i) => ({ human: i === 0, personality })) });
  for (let t = 0; t < 70; t++) { for (const i of [0, 1, 2]) s = aiTurn(s, i); s = resolveTurn(s); }
  const keys = [...Object.keys(TERMS).map((k) => `term:${k}`), ...names(s).values(), "calc:score:", ...["grain", "materials", "gold"].map((g) => `calc:good:${g}`)];
  for (const x of Object.values(s.sites)) keys.push(...(x.tier === "city" ? ["culture", "bill"] : ["output"]).concat("growth", "defence").map((c) => `calc:${c}:${x.key}`));
  for (const a of s.armies) keys.push(`calc:strength:${a.id}`);
  for (const [k, h] of Object.entries(s.map.hexes)) if (h.spot && !s.sites[k] && !R.hidden(s, 0, k)) keys.push(`spot:${k}`);
  for (const k of keys) {
    const t = lookUp(s, k);
    expect(t, k).not.toBeNull();
    expect(t!.title + t!.body, k).not.toMatch(/undefined|NaN|null|Infinity/);
  }
});
it("no two living armies share a name", () => {
  let s = newGame({ seed: 5, players: (["raider", "raider", "raider"] as const).map((personality) => ({ human: false, personality })) });
  for (let t = 0; t < 60; t++) { for (const i of [0, 1, 2]) s = aiTurn(s, i); s = resolveTurn(s); }
  expect(new Set(s.armies.map((a) => a.name)).size).toBe(s.armies.length);
});
