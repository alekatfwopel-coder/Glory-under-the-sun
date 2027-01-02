import { CONFIG as C } from "../config.ts";
import type { Effect, EffectKey } from "../engine/effects.ts";
import { ownWork, plan } from "../engine/build.ts";
import type { GameState, PeopleId, Player } from "../engine/types.ts";
import { buildingText } from "./buildings.ts";
import { MAP_COLOURS, PANEL_COLOURS } from "./colours.ts";
import { esc, n0, pct, turns } from "./text.ts";

/** Everything the player sees of the peoples. Numbers are read from config. */
const by = (id: PeopleId, on: EffectKey) => pct(Math.abs((C.peoples[id].effects as readonly Effect[]).find((e) => e.on === on)!.by));
const kin = (C.peoples.kuhrazi.effects as readonly Effect[]).find((e) => e.on === "festivals")!.by + 1, buy = C.peoples.azgharid.bought, held = C.peoples.jundari, spreads = C.peoples.farhavid.spreads, capital = C.peoples.vasilarii.capital, grants = C.peoples.toghrani.grants, ob = C.peoples.nebhari.obelisk, plant = C.peoples.antheriad.plants;
const learns = C.peoples.zahrenid.learns, ways = (n: number) => (n === 2 ? "twice" : `${n} times`);
interface Words { /** Who they are, in a few words. */ who: string; gift: string; price: string; why: string; map: string; panel: string }
export const PEOPLE: Record<PeopleId, Words> = {
  qorridim: {
    who: "Kin stand together, and stay apart",
    gift: `Unity grows ${by("qorridim", "unityGrowth")} faster in Communities, so strong armies come early.`,
    price: `Inherited Unity drains ${by("qorridim", "unityDrain")} slower in Cities, so their Luxury is slow to start.`,
    why: "A clan doesn't dissolve because it moved into town.", map: "#262b3d", panel: "#cdc6da",
  },
  temeshti: {
    who: "Trade makes them rich, then dear to keep",
    gift: `Luxury grows ${by("temeshti", "luxuryGrowth")} faster in Cities, and Culture with it.`,
    price: "Every bill climbs just as fast, so they run out of gold before anyone else does.",
    why: "What a merchant prince has, his neighbour must have by spring.", map: "#7a2a8c", panel: "#c58be0",
  },
  ashuvari: {
    who: "They take all the land has, then live with it",
    gift: `Extraction grows ${by("ashuvari", "extractionGrowth")} faster in Settlements, and output is up to ${by("ashuvari", "output")} higher as it climbs.`,
    price: `Inherited Extraction drains ${by("ashuvari", "extractionDrain")} slower in Communities, so Unity is held back for longer.`,
    why: "The ground gives most to whoever breaks it deepest, and forgives them last.", map: "#08827a", panel: "#1fb5a5",
  },
  kuhrazi: {
    who: "Villages that need no City to be great",
    gift: `Festivals in Communities make ${n0(kin)} times the Culture: up to ${Math.round(C.scoring.kinMost * kin * 100) / 100} a turn each at 100% Unity.`,
    price: `Luxury grows ${by("kuhrazi", "luxuryGrowth")} slower in Cities.`,
    why: "Every valley has its own dance, and no one up here ever asked for a palace.", map: "#55801f", panel: "#a3cc5a",
  },
  azgharid: {
    who: "Bought soldiers who rule their buyers",
    gift: `A City can buy an army already at ${pct(buy.health)} health and ${buy.unity} Unity, for ${buy.gold} gold. City life never wears their Unity down.`,
    price: `City armies cost ${by("azgharid", "cityPay")} more gold a turn, and one that goes unpaid seizes its City, which then rules itself.`,
    why: "Men taken as boys have no home but the barracks, and no master but the one who pays.", map: "#bd3f14", panel: "#e2703a",
  },
  jundari: {
    who: "They take a place, and stay to rule it",
    gift: `An army that takes a place keeps ${pct(held.keepsUnity)} of its Unity, and need only stay ${turns(held.holdTurns)}, not ${C.war.holdTurns}.`,
    price: "What the army loses turns against them. A Community resents them and a City inherits it as debt, so its bar grows slowly until that fades.",
    why: "A garrison town is built to keep the locals out, and it does.", map: "#2f5fb3", panel: "#7fa9f2",
  },
  farhavid: {
    who: "What one place owes, the next one pays",
    gift: `When a place advances, ${pct(spreads.share)} of its debt is written off to your places nearby that are still what it was.`,
    price: "Their bars jump by that much, ready or not. Too many at once and trouble comes early.",
    why: "No debt is ever forgiven. It is only moved to a smaller town.", map: "#8a5a00", panel: "#e8b23a",
  },
  vasilarii: {
    who: "Born rich and old, with the bills to match",
    gift: `They start with a fourth place, already a City at ${capital.luxury} Luxury, and ${capital.gold} more gold.`,
    price: "Its bill is due from the first turn, and its Luxury grows at half speed for good.",
    why: "Everyone remembers when it was the greatest city in the world. Nobody remembers it growing.", map: "#8c1c4a", panel: "#f07aa8",
  },
  toghrani: {
    who: "Soldiers paid in land, not coin",
    gift: "An army standing in a Settlement can be granted it. The land feeds the army for nothing, and its old home can raise another.",
    price: `Granted land pays you nothing, and its Extraction grows ${grants.growth === 2 ? "twice" : `${grants.growth} times`} as fast.`,
    why: "He fights for you because you gave him a valley. He empties the valley because you might take it back.", map: "#8a4a2f", panel: "#d99a78",
  },
  nebhari: {
    who: "Living kings who raise stones to themselves",
    gift: `A Settlement at ${ob.from}% Extraction can raise an obelisk worth ${ob.culture} Culture, for ${ob.materials} materials.`,
    price: `It uses up ${ob.bar} Extraction, so output drops. Each further obelisk there is worth ${ob.less} less.`,
    why: "The river feeds them, the king is the river, and the stone says so.", map: "#b08a00", panel: "#f4dc4e",
  },
  antheriad: {
    who: "Strangers who arrive with a city plan",
    gift: `They can found a Community outright on empty land. It starts at ${plant.unity}% Unity, with no spoiled ground to hold it back.`,
    price: `That costs ${pct(plant.cost - 1)} more than a Settlement, and Unity grows ${by("antheriad", "unityGrowth")} slower in all their Communities. Such a place has no gifts from a past, and can't become a City for ${plant.settle} turns.`,
    why: "The streets are straight, the theatre is finished, and nobody here knows their neighbour.", map: "#4a4f9c", panel: "#a7adf5",
  },
  zahrenid: {
    who: "Everyone’s ideas, and no one’s kin",
    gift: `Ideas reach them ${ways(learns.hears)} as fast, and they can live by ${learns.lives} at once, two of them on the same bar.`,
    price: `Their own Ideas leave them ${ways(learns.tells)} as fast too, and Unity grows ${by("zahrenid", "unityGrowth")} slower in Communities.`,
    why: "The prince writes verses, his vezier corrects them, and both are quoted abroad by spring.", map: "#0a6f96", panel: "#67d3f5",
  },
};
export const PEOPLE_IDS = Object.keys(PEOPLE) as PeopleId[];
/** "Qorridim" rather than "Clans of Qorridim", where the name describes something. */
export const shortName = (p: Player) => (p.people ? C.peoples[p.people].short : p.name.replace(/^.* of /, ""));

const SEAT_MAP = [...MAP_COLOURS], SEAT_PANEL = [...PANEL_COLOURS];
/** The flag each seat flies. A shape each, so that colour is never the only sign. */
export const FLAGS = [0, 1, 2];
/** Gives every seat its people's colours and flag. Called whenever a match is drawn. */
export function paint(s: GameState) {
  for (const p of s.players) {
    MAP_COLOURS[p.id] = p.people ? PEOPLE[p.people].map : SEAT_MAP[p.id];
    PANEL_COLOURS[p.id] = p.people ? PEOPLE[p.people].panel : SEAT_PANEL[p.id];
    FLAGS[p.id] = p.people ? PEOPLE_IDS.indexOf(p.people) : p.id;
  }
}
export const peopleFlag = (id: PeopleId) => `<i class="flag f${PEOPLE_IDS.indexOf(id)}" style="background:${PEOPLE[id].panel}"></i>`;
/** What they are good at, what it costs them and what only they can build. */
export const peopleText = (id: PeopleId) => { const b = plan(ownWork(id)); return `<p><b>Gift.</b> ${PEOPLE[id].gift}</p><p><b>Price.</b> ${PEOPLE[id].price}</p><p><b>Only they build the ${esc(b.name)}</b>, in a ${b.tier === "city" ? "City" : b.tier === "community" ? "Community" : "Settlement"}. ${buildingText(ownWork(id))}${b.legacy ? ` It leaves a gift behind when the site advances.` : ""}</p>`; };
