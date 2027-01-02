import { expect, it } from "vitest";
import { act, newGame } from "../src/engine/game.ts";
import { offerOf } from "../src/engine/build.ts";
import * as R from "../src/engine/rules.ts";
import { whyNot } from "../src/engine/game.ts";
import { faithPanel } from "../src/ui/faith.ts";
import { drawPieces } from "../src/ui/map.ts";
import { reminderBar, reminders } from "../src/ui/todo.ts";

const match = () => newGame({ seed: 4242, players: [{ human: true, personality: "balanced" }, { human: false, personality: "raider" }] });
const ids = (s: ReturnType<typeof match>) => reminders(s, 0).map((r) => r.id);

it("reminds of an empty building slot only while something can be started there", () => {
  let s = match(); s.players[0].goods = { grain: 500, materials: 500, gold: 500 };
  const x = R.sitesOf(s, 0)[0]; x.bar = 60;
  const at = () => reminders(s, 0).find((r) => r.id === "slot")?.at ?? [];
  expect(at()).toContain(x.key);
  expect(drawPieces(s, { selected: null, army: null, me: 0, foundMode: false, hints: true })).not.toBe(drawPieces(s, { selected: null, army: null, me: 0, foundMode: false }));
  while (at().includes(x.key)) s = act(s, 0, { type: "build", site: x.key, building: offerOf(s, s.sites[x.key]).find((building) => !whyNot(s, 0, { type: "build", site: x.key, building }))! });
  expect(at()).not.toContain(x.key);
});
it("reminds of answers, thoughts, creeds and pilgrimages, and of nothing once the match is over", () => {
  const s = match(), x = R.sitesOf(s, 0)[0];
  expect(ids(s)).not.toContain("creed");
  x.card = { id: "knocking", turn: 1 }; s.sites[R.sitesOf(s, 0)[1].key].bar = 95; Object.assign(R.sitesOf(s, 0)[2], { tier: "community", bar: 85 }); s.players[0].faith = 50;
  expect(ids(s)).toEqual(expect.arrayContaining(["answer", "thought", "creed", "pilgrims"]));
  expect(reminderBar(s, 0)).toContain("A creed to found");
  s.over = true; expect(reminders(s, 0)).toEqual([]);
});
it("the Faith panel and map follow a creed on its way", () => {
  let s = match(); const [a, b] = R.sitesOf(s, 0);
  Object.assign(a, { tier: "community", bar: 90 }); Object.assign(b, { tier: "community", bar: 20 }); s.players[0].faith = 50; a.traits = ["crossing"];
  s = act(s, 0, { type: "creed", site: a.key }); s.sites[b.key].belief = { 0: 46 };
  const text = faithPanel(s, 0);
  expect(text).toContain("1 of 2 places"); expect(text).toContain("Where your creed goes next"); expect(text).toMatch(/width:46%/);
  const v = { selected: null, army: null, me: 0, foundMode: false };
  expect(drawPieces(s, { ...v, belief: true }).length).toBeGreaterThan(drawPieces(s, v).length);
});
