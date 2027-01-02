import { expect, it } from "vitest";
import { act, newGame, resolveTurn } from "../src/engine/game.ts";
import * as R from "../src/engine/rules.ts";
import type { GameState } from "../src/engine/types.ts";
import { aiTurn } from "../src/ai/ai.ts";
import { lookUp } from "../src/ui/glossary.ts";
import { ideasPanel } from "../src/ui/ideas.ts";
import { faithPanel } from "../src/ui/faith.ts";
import * as P from "../src/ui/panels.ts";
import { LESSONS, AT } from "../src/ui/tutorial.ts";

/**
 * Every figure on screen that offers its working must open, hold no broken values,
 * and contain the very figure it explains.
 */
const plain = (h: string) => h.replace(/<[^>]*>/g, " ");
const nums = (t: string) => (plain(t).replace(/[,−]/g, (c) => (c === "−" ? "-" : "")).match(/\d+(?:\.\d+)?/g) ?? []).map(Number);
const seen = new Map<string, number>();
const wrong = new Map<string, string>();
function check(s: GameState, html: string) {
  for (const m of html.matchAll(/data-tip="(calc:[^"]+)"[^>]*>([^<]*)</g)) {
    const t = lookUp(s, m[1]);
    expect(t, m[1]).not.toBeNull();
    expect(t!.title + t!.body, m[1]).not.toMatch(/undefined|NaN|Infinity|null/);
    const what = m[1].split(":")[1], all = nums(m[2]), want = /calc:(sell|buy):/.test(m[1]) ? all[all.length - 1] : all[0];
    seen.set(what, (seen.get(what) ?? 0) + 1);
    if (want === undefined) continue;
    const got = nums(t!.body);
    if (!got.some((g) => Math.abs(g - want) <= 0.06 || Math.abs(Math.abs(g - 1) * 100 - want) <= 0.11)) wrong.set(what, `turn ${s.turn}, ${m[1]} shows "${m[2]}" but its working says ${plain(t!.body).replace(/\s+/g, " ")}`);
    for (const n of t!.body.matchAll(/data-tip="([^"]+)"/g)) expect(lookUp(s, n[1]), `${m[1]} > ${n[1]}`).not.toBeNull();
  }
}
it.each([[4242, "raider"], [77, "builder"], [9, "balanced"], [12, "balanced"]] as const)("map %i: every figure shows working that adds up to it", (seed, me) => {
  let s = newGame({ seed, players: ([me, "raider", "builder"] as const).map((personality, i) => ({ human: i === 0, personality, people: seed === 12 ? (["zahrenid", "toghrani", "farhavid"] as const)[i] : (["azgharid", "jundari", "kuhrazi", "temeshti", "qorridim", "ashuvari"] as const)[i + (seed % 2 ? 3 : 0)] })) });
  for (let t = 0; t < 99 && !s.over; t++) {
    if (t % 6 === 0) {
      check(s, P.topBar(s, 0) + P.overview(s, 0, []) + P.ledgerPanel(s, 0) + ideasPanel(s, 0) + faithPanel(s, 0));
      for (const [k, h] of Object.entries(s.map.hexes)) if (h.spot || R.armyAt(s, k)) check(s, P.hexPanel(s, 0, k, null, {}));
    }
    for (const a of R.armiesOf(s, 0)) for (const to of R.targets(s, a).keys()) check(s, P.battleDialog(s, a, to) + P.battleDialog(s, a, to, true));
    for (const p of s.players) if (p.alive) s = aiTurn(s, p.id);
    s = resolveTurn(s);
  }
  for (const e of s.events) for (const [words, key] of e.marks ?? []) check(s, `<b data-tip="${key}">${words}</b>`);
});
it("every figure of a siege, a relief and an offer shows its working", () => {
  const { setup, steps } = LESSONS.find((l) => l.id === "siege")!, k = AT.farOasis2, panel = (s: GameState) => check(s, P.hexPanel(s, 0, k, null, {}) + P.overview(s, 0, []) + P.topBar(s, 0));
  let s = setup();
  check(s, P.battleDialog(s, s.armies[0], k));
  s = act(s, 0, { type: "besiege", army: s.armies[0].id, to: k });
  for (let t = 0; t < 4; t++) { panel(s); check(s, (t ? P.battleDialog(s, s.armies[0], k) : "") + P.hexPanel(s, 0, s.armies[0].hex, s.armies[0], {})); s = resolveTurn(s); }
  s = steps.find((x) => x.title.startsWith("Now it's"))!.enter!(s);
  panel(s);
  check(s, P.battleDialog(s, s.armies[0], s.armies[1].hex));
  s = act(s, 1, { type: "terms", army: s.armies[1].id, kind: "tribute" });
  panel(s);
  expect(P.band(s, 0).join()).toContain("offered terms");
  for (const w of ["force", "limp", "haul", "wait", "stores", "camp", "tribute", "relief"]) expect(seen.get(w), w).toBeGreaterThan(0);
});
it("covers the figures of the fork between occupying and sacking", () => {
  expect([...wrong.values()]).toEqual([]);
  for (const w of ["take", "spend", "cultureafter", "billafter", "fall", "ruin", "chance", "keep", "won", "path", "gap", "ideas", "faith", "faithat", "hear", "belief", "fame", "creedprice"]) expect(seen.get(w), w).toBeGreaterThan(0);
});
