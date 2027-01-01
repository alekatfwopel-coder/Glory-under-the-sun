import { describe, expect, it } from "vitest";
import { BUILDINGS, CARDS } from "../src/buildings.ts";
import { CONFIG as C } from "../src/config.ts";
import { IDS, advanced, offerFor, offerOf } from "../src/engine/build.ts";
import { causes, LEGACY } from "../src/engine/effects.ts";
import { act, newGame, resolveTurn, upgrade, whyNot } from "../src/engine/game.ts";
import * as R from "../src/engine/rules.ts";
import type { BuildingId, GameState, Site } from "../src/engine/types.ts";
import { buildingText, buildingTip, LEGACIES, legacyText } from "../src/ui/buildings.ts";

const start = () => newGame({ seed: 7, players: [{ human: true, personality: "balanced" }, { human: false, personality: "builder" }] });
const mine = (s: GameState) => R.sitesOf(s, 0).find((x) => x.type === "mine")!;
/** A match with the player's first mine changed, and plenty of everything. */
const given = (o: Partial<Site>): [GameState, string] => {
  const s = start(), x = mine(s);
  Object.assign(x, { traits: [], ...o });
  s.players[0].goods = { grain: 90, materials: 900, gold: 900 };
  return [s, x.key];
};

describe("buildings", () => {
  it("are paid for in equal parts and work once finished", () => {
    let [s, k] = given({ bar: 30, offer: ["timbered"] });
    s = act(s, 0, { type: "build", site: k, building: "timbered" });
    expect(s.players[0].goods.materials).toBe(900);
    for (let i = 0; i < 4; i++) {
      expect(R.ledger(s, 0).expenses.find((l) => l.key?.startsWith("calc:work"))!.amount).toBeCloseTo(BUILDINGS.timbered.cost / 4);
      expect(s.sites[k].buildings).toEqual([]);
      s = resolveTurn(s);
    }
    expect(s.sites[k].buildings).toEqual(["timbered"]);
    expect(s.sites[k].works).toEqual([]);
  });
  it("wait without losing anything when there is nothing to pay with", () => {
    let [s, k] = given({ bar: 30, offer: ["timbered"] });
    s = act(s, 0, { type: "build", site: k, building: "timbered" });
    s.players[0].goods = { grain: 0, materials: 0, gold: 0 };
    for (const x of Object.values(s.sites)) if (x.owner === 0 && x.key !== k) x.owner = 1;
    s.sites[k].trouble = 0; s.sites[k].bar = 0; s.sites[k].works![0].cost = 4000;
    const n = resolveTurn(s);
    expect(R.ledger(s, 0).waiting).toEqual([{ hex: k, id: "timbered" }]);
    expect(n.sites[k].works![0].paid).toBe(0);
  });
  it("leave gifts and scars as strong as the bar was", () => {
    const [s, k] = given({ bar: 60, buildings: ["timbered", "deepgalleries"] });
    const n = act(s, 0, { type: "advance", site: k }), x = n.sites[k];
    expect(x.buildings).toEqual([]);
    expect(x.legacies).toEqual([{ id: "timbered", at: 0.6 }, { id: "deepgalleries", at: 0.6 }]);
    expect(causes("unityGrowth", x, [])[0].times).toBeCloseTo(1.18);
    expect(x.byname).toBe("of the Tunnels");
    const city = advanced({ ...x, bar: 50 });
    expect(causes("defence", city, [])[0].times).toBeCloseTo(0.82);
  });
  it("offer the same short list before and after advancing", () => {
    const [s, k] = given({ bar: 60, buildings: ["timbered"] }), seen = offerFor(s, advanced(s.sites[k]));
    const n = act(s, 0, { type: "advance", site: k });
    expect(offerOf(n, n.sites[k])).toEqual(seen);
    expect(seen.length).toBeGreaterThanOrEqual(4);
    for (const id of seen) expect(BUILDINGS[id].tier).toBe("community");
  });
  it("stand idle when nobody pays their upkeep", () => {
    const [s, k] = given({ tier: "city", bar: 10, buildings: ["festival"] });
    s.players[0].goods = { grain: 90, materials: 0, gold: 900 };
    for (const x of R.sitesOf(s, 0)) if (x.key !== k) x.owner = 1;
    const n = resolveTurn(s);
    expect(n.sites[k].idle).toBe(true);
    expect(causes("luxuryGrowth", n.sites[k], [])).toEqual([]);
  });
  it("all say what they do, and what they leave", () => {
    for (const id of IDS) { expect(buildingText(id), id).toMatch(/\.$/); expect(buildingTip(id), id).not.toMatch(/undefined|NaN|null/); }
    for (const id of LEGACIES) expect(legacyText(id, 0.64), id).not.toMatch(/undefined|NaN|null/);
    expect(IDS.length).toBe(105);
  });
  it("old saves carry their buildings across", () => {
    const [s, k] = given({ bar: 50 });
    (s.sites[k] as { buildings: string[] }).buildings = ["deepworks", "sideworks"];
    const u = upgrade(s);
    expect(u.sites[k].buildings).toEqual(["deepgalleries", "smelting"]);
    expect(() => resolveTurn(u)).not.toThrow();
  });
});

describe("troubles with choices", () => {
  it("come up at 100%, and an answer does what it says", () => {
    const [s0, k] = given({ bar: 99 }), s = resolveTurn(s0);
    expect(s.sites[k].card!.id).toBe("mine");
    const dug = act(s, 0, { type: "answer", site: k, answer: 0 });
    expect(dug.sites[k]).toMatchObject({ bar: 85, trouble: 0 });
    const shut = act(s, 0, { type: "answer", site: k, answer: 1 });
    expect(shut.sites[k].legacies).toEqual([{ id: "sealedshift", at: 1 }]);
    let t = shut;
    for (let i = 0; i < 4; i++) { expect(t.sites[k].trouble).toBe(0); t = resolveTurn(t); }
  });
  it("every answer leaves something known", () => {
    for (const c of Object.values(CARDS)) for (const a of c.answers) if ("leaves" in a) expect(LEGACY[a.leaves as BuildingId]).toBeTruthy();
  });
  it("a City that hears nothing takes the second way", () => {
    let [s, k] = given({ tier: "city", bar: 31 });
    s = resolveTurn(s);
    expect(s.sites[k].card!.id).toBe("workshops");
    s = resolveTurn(s); s = resolveTurn(s);
    expect(s.sites[k].strike).toBeGreaterThan(0);
  });
});

it("armies that come home from a victory bring a song", () => {
  const [s, k] = given({ tier: "community", bar: 60 });
  s.armies.push({ id: 1, name: "Test", owner: 0, home: k, hex: k, health: 1, unity: 60, moves: 2, won: C.scoring.songs.city });
  s.nextArmyId = 2;
  const n = resolveTurn(s);
  expect(n.players[0].small!.songs).toBe(C.scoring.songs.city);
  expect(n.armies[0].won).toBeUndefined();
  expect(whyNot(n, 0, { type: "disband", army: 1 })).toBeNull();
});
