import { expect, it } from "vitest";
import { act, resolveTurn } from "../src/engine/game.ts";
import * as R from "../src/engine/rules.ts";
import { AT, LESSONS, recovery } from "../src/ui/tutorial.ts";

const lesson = (id: string) => LESSONS.find((l) => l.id === id)!.setup();

it("the tutorial map still has the sites the lessons name", () => {
  const g = lesson("settlement"), type = (k: string) => g.map.hexes[k].spot?.type;
  expect([AT.mine, AT.mine2, AT.canal, AT.canal2, AT.canal3, AT.oasis, AT.oasis2, AT.flood, AT.farOasis, AT.farOasis2].map(type))
    .toEqual(["mine", "mine", "canal", "canal", "canal", "oasis", "oasis", "floodplain", "oasis", "oasis"]);
  expect(g.sites[AT.mine].owner).toBe(0);
});
it("the forecast quoted in lesson two matches the anchor numbers", () => {
  expect(recovery(100)).toEqual({ clear: 18, army: 12 });
  expect(recovery(50)).toEqual({ clear: 8, army: 5 });
});
it("the City attack in the conquest lesson can't fail", () => {
  const g = lesson("conquest"), a = g.armies[0];
  expect(R.previewBattle(g, a, AT.farOasis2)!.chance).toBe(1);
});
it("the march lesson is winnable even after wearing down on the way", () => {
  const g = lesson("army"), a = { ...g.armies[0], health: 0.97 };
  expect(R.winChance(R.strengthOf(g, a), R.defenceAt(g, AT.farOasis))).toBe(1);
});
it("each lesson opens without a warning", () => {
  for (const l of LESSONS) expect(R.ledger(l.setup(), 0).unfedArmies).toEqual([]);
});
it("the siege lesson ends in a sure victory, and the relief can't fail", () => {
  const { steps } = LESSONS.find((l) => l.id === "siege")!, g = lesson("siege"), a = g.armies[0], best = (s: typeof g, b: typeof a) => R.previewBattle(s, b, AT.farOasis2)!.chance;
  expect(best(g, a)).toBeLessThan(0.2);
  const s = act(g, 0, { type: "besiege", army: a.id, to: AT.farOasis2 }), later = steps.find((x) => x.title === "The moment comes")!.enter!(resolveTurn(s));
  expect(best(later, later.armies[0])).toBe(1);
  const r = steps.find((x) => x.title.startsWith("Now it's"))!.enter!(later), [mine, theirs] = r.armies;
  expect(R.previewBattle(r, mine, theirs.hex)!.chance).toBeGreaterThan(0.99);
});
