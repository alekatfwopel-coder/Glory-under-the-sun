import { describe, expect, it } from "vitest";
import { CONFIG as C } from "../src/config.ts";
import { act, newGame, resolveTurn, whyNot } from "../src/engine/game.ts";
import { distance, neighbours } from "../src/engine/hex.ts";
import * as R from "../src/engine/rules.ts";
import type { Army, GameState, Site } from "../src/engine/types.ts";

/** A match with one of player 1's sites turned into a City, and player 0's armies beside it. */
function scene(armies = 1, patch: Partial<Site> = {}): { s: GameState; city: string } {
  const s = newGame({ seed: 7, players: [{ human: true, personality: "balanced" }, { human: true, personality: "balanced" }] });
  const home = R.sitesOf(s, 0)[0], city = R.sitesOf(s, 1).sort((a, b) => neighbours(b.key).length - neighbours(a.key).length)[0];
  Object.assign(home, { tier: "community", bar: 80 });
  Object.assign(city, { tier: "city", bar: 40, debt: 0, traits: [], ...patch });
  const free = neighbours(city.key).filter((k) => s.map.hexes[k] && s.map.hexes[k].terrain !== "mountain" && !s.sites[k]);
  for (let i = 0; i < armies; i++) s.armies.push({ id: 90 + i, name: `Test ${i}`, owner: 0, home: home.key, hex: free[i], health: 1, unity: 100, moves: 2 } as Army);
  s.players[0].goods.grain = s.players[1].goods.grain = 500; s.players[1].goods.gold = 500;
  return { s, city: city.key };
}
const army = (s: GameState, id = 90) => s.armies.find((a) => a.id === id)!;

describe("war", () => {
  it("a siege empties the stores, tires the besiegers and weakens the walls", () => {
    let { s, city } = scene();
    const before = R.defenceAt(s, city);
    s = act(s, 0, { type: "besiege", army: 90, to: city });
    const eaten = R.storesEaten(s, s.sites[city], [army(s)]);
    s = resolveTurn(s);
    expect(s.sites[city].stores).toBeCloseTo(1 - eaten);
    expect(army(s).unity).toBeCloseTo(100 - C.war.siegeUnity);
    expect(R.defenceAt(s, city)).toBeLessThan(before);
    for (let i = 0; i < 12; i++) s = resolveTurn(s);
    expect(s.sites[city].stores).toBe(0);
  });
  it("the forecast is what happens when nobody interferes", () => {
    let { s, city } = scene();
    s = act(s, 0, { type: "besiege", army: 90, to: city });
    const f = R.siegeForecast(s, [army(s)], s.sites[city], 6);
    for (let t = 1; t <= 5; t++) {
      s = resolveTurn(s);
      s.sites[city].bar = 40; // Luxury creeps up; the forecast holds it still
      expect(R.previewBattle(s, army(s), city)!.chance).toBeCloseTo(f[t], 1);
    }
  });
  it("a besieged place sends nothing out, and refills once it is free", () => {
    let { s, city } = scene(1, { tier: "community", bar: 50 });
    const open = R.ledger(s, 1).income.some((l) => l.hex === city);
    s = act(s, 0, { type: "besiege", army: 90, to: city });
    expect(open).toBe(true);
    expect(R.ledger(s, 1).income.some((l) => l.hex === city)).toBe(false);
    s = resolveTurn(s);
    const low = s.sites[city].stores!;
    s = act(s, 0, { type: "disband", army: 90 });
    expect(resolveTurn(s).sites[city].stores).toBeGreaterThan(low);
  });
  it("armies beside the target join the attack, unless told not to", () => {
    const { s, city } = scene(2);
    const one = R.previewBattle(s, army(s), city, { alone: true })!, two = R.previewBattle(s, army(s), city)!;
    expect(two.attack).toBeCloseTo(2 * one.attack * C.war.hostOrder, 0);
    s.sites[city].stores = 0;
    const after = act(s, 0, { type: "attack", army: 90, to: city, choice: "sack" });
    expect(army(after, 91).spent).toBe("host");
    expect(army(after, 91).unity).toBe(100 - C.war.hostQuarrel);
  });
  it("a raid takes goods and leaves the place standing", () => {
    const { s, city } = scene(1, { stores: 0 }), gold = s.players[1].goods.gold;
    const t = act(s, 0, { type: "attack", army: 90, to: city, choice: "raid" });
    expect(t.sites[city].owner).toBe(1);
    expect(t.players[1].goods.gold).toBeCloseTo(gold - 40 * C.war.raidCityGold);
    expect(whyNot({ ...t, armies: t.armies.map((a) => ({ ...a, moves: 2 })) }, 0, { type: "attack", army: 90, to: city, choice: "raid" })).toMatch(/picked clean/);
  });
  it("a beaten army limps home and must rest before it fights again", () => {
    const { s, city } = scene();
    s.sites[city].bar = 0; army(s).health = 0.9; army(s).unity = 0;
    const t = act(s, 0, { type: "attack", army: 90, to: city, choice: "occupy" });
    const a = army(t);
    if (a) { expect(a.spent).toBe("beaten"); expect(a.hex).toBe(a.home); expect(a.health).toBeLessThan(0.9 * (1 - C.war.beatenLoss)); }
    else expect(0.9 * (1 - C.war.beatenLoss - C.war.beatenPerHex * distance(army(s).hex, army(s).home))).toBeLessThan(C.war.scatterBelow);
  });
  it("a place taken and left goes back, and one held stays", () => {
    const { s, city } = scene(1, { stores: 0 });
    const won = act(s, 0, { type: "attack", army: 90, to: city, choice: "occupy" });
    expect(won.sites[city].owner).toBe(0);
    const gone = { ...won, armies: [] };
    expect(resolveTurn(gone).sites[city].owner).toBe(1);
    let t = won;
    for (let i = 0; i < C.war.holdTurns; i++) t = resolveTurn(t);
    expect(t.sites[city].owner).toBe(0);
    expect(t.sites[city].held).toBeNull();
  });
  it("tribute buys a truce, and yielding hands the City over whole", () => {
    let { s, city } = scene();
    s = act(s, 0, { type: "besiege", army: 90, to: city });
    const due = R.tributeOf(s, s.sites[city]), mine = s.players[0].goods.gold;
    const paid = act(act(s, 0, { type: "terms", army: 90, kind: "tribute" }), 1, { type: "reply", site: city, yes: true });
    expect(paid.players[0].goods.gold).toBeCloseTo(mine + due);
    expect(army(paid).siege).toBeNull();
    expect(whyNot({ ...paid, armies: paid.armies.map((a) => ({ ...a, moves: 2 })) }, 0, { type: "besiege", army: 90, to: city })).toMatch(/Peace/);
    const open = act(act(s, 0, { type: "terms", army: 90, kind: "yield" }), 1, { type: "reply", site: city, yes: true });
    expect(open.sites[city]).toMatchObject({ owner: 0, bar: 40 });
    expect(army(open).hex).toBe(city);
  });
});
