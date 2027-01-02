import { expect, it } from "vitest";
import { newGame } from "../src/engine/game.ts";
import { sitesOf } from "../src/engine/rules.ts";
import { drawLand, drawPieces } from "../src/ui/map.ts";
import { overview } from "../src/ui/panels.ts";
import { canBuild } from "../src/ui/todo.ts";
import { miniature } from "../src/ui/valley.ts";

const match = () => newGame({ seed: 423, players: [{ human: true, personality: "balanced" }, { human: false, personality: "builder" }] });

it("keeps the complete map selectable under the painted landscape", () => {
  const s = match(), land = drawLand(s);
  const pieces = drawPieces(s, { selected: null, me: 0, army: null, foundMode: true });
  expect(pieces.match(/data-hex=/g)).toHaveLength(Object.keys(s.map.hexes).length);
  for (const [, id] of (land + pieces).matchAll(/href="#(valley-[a-z]+)"/g)) expect(land).toContain(`id="${id}"`);
  expect(pieces).not.toContain("data:image");
});

it("shows each development stage and retains the warning art when a City goes unpaid", () => {
  const site = sitesOf(match(), 0)[0];
  const art = () => miniature(site, "#fff");
  expect(art()).toContain("#valley-camp");
  site.tier = "community";
  expect(art()).toContain("#valley-village");
  site.tier = "city";
  expect(art()).toContain("#valley-city");
  site.lastPay = "unpaid";
  expect(art()).not.toContain("#valley-city");
});

it("puts trouble before news and marks affordable construction directly on site rows", () => {
  const s = match(), sites = sitesOf(s, 0);
  const first = overview(s, 0, []);
  expect(first.indexOf("Your sites")).toBeLessThan(first.indexOf("Your people"));
  expect(first.match(/Can build/g)?.length ?? 0).toBe(sites.filter(x => canBuild(s, 0, x)).length);
  sites[0].trouble = 1;
  const later = overview(s, 0, [{ text: "A report" }]);
  expect(later).toContain("Needs attention");
  expect(later.indexOf("Needs attention")).toBeLessThan(later.indexOf("Last turn"));
});
