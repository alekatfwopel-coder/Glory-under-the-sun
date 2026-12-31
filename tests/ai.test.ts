import { expect, it } from "vitest";
import { CONFIG as C } from "../src/config.ts";
import { aiTurn, playRound } from "../src/ai/ai.ts";
import { newGame } from "../src/engine/game.ts";
import * as R from "../src/engine/rules.ts";

const setup = (seed: number) => newGame({ seed, players: (["builder", "raider", "balanced"] as const).map((personality) => ({ human: false, personality })) });

it("three rivals play a full match, repeatably, and the books always balance", () => {
  const run = () => {
    let s = setup(11);
    while (!s.over) {
      s = playRound(s, [0, 1, 2]);
      for (const p of s.players) for (const v of Object.values(p.goods)) expect(v).toBeGreaterThanOrEqual(0);
      for (const a of s.armies) expect(s.sites[a.home].owner).toBe(a.owner);
      expect(new Set(s.armies.map((a) => a.hex)).size).toBe(s.armies.length);
      for (const x of Object.values(s.sites)) if (x.tier !== "city") expect(x.bar).toBeLessThanOrEqual(100);
    }
    return s;
  };
  const a = run();
  expect(run()).toEqual(a);
  expect(a.stats.advances.length).toBeGreaterThan(5);
  for (const adv of a.stats.advances) expect(adv.bar).toBeGreaterThanOrEqual(C.advance.minimumBar);
});
it("a rival only changes its own holdings, short of conquest", () => {
  const s = setup(3), n = aiTurn(s, 1);
  expect(n.players[0]).toEqual(s.players[0]);
  expect(R.sitesOf(n, 0)).toEqual(R.sitesOf(s, 0));
});
