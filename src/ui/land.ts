import { CONFIG as C } from "../config.ts";
import { ripeness, type Effect, type EffectKey } from "../engine/effects.ts";
import type { Site, Spot, Tier, TraitId } from "../engine/types.ts";
import { n0, n1, pct } from "./text.ts";

/** Everything the player sees of what the land gives a place. */
const T = C.land.traits;
export const TRAITS = Object.keys(T) as TraitId[];
export const traitName = (t: TraitId) => T[t].name;
const eff = (t: TraitId, on: EffectKey, city = false) => (T[t].effects as readonly Effect[]).find((e) => e.on === on && e.in.includes(city ? "city" : on === "unityGrowth" || on === "extractionDrain" || on === "tiring" ? "community" : "settlement"))!;
const by = (t: TraitId, on: EffectKey, city = false) => pct(Math.abs(eff(t, on, city).by));
const pace = (t: TraitId, on: "extractionGrowth" | "unityGrowth" | "luxuryGrowth") => {
  const [name, g] = on === "extractionGrowth" ? ["Extraction", C.extraction.growth] : on === "unityGrowth" ? ["Unity", C.unity.growth] : ["Luxury", C.luxury.growth];
  const k = 1 + eff(t, on, on === "luxuryGrowth").by;
  return `${name} grows ${Math.round(g * k * 100) / 100} a turn, not ${g}`;
};
export const TRAIT: Record<TraitId, { young: string; city: string; why: string }> = {
  highrock: { young: `${pace("highrock", "extractionGrowth")}, and its walls are up to ${by("highrock", "defence")} stronger.`, city: `Walls up to ${by("highrock", "defence", true)} stronger, and ${pace("highrock", "luxuryGrowth")}.`, why: "Everything must be carried up, enemies included." },
  ruins: { young: `${pace("ruins", "unityGrowth")}.`, city: `A great monument gives up to ${by("ruins", "monumentCulture", true)} more Culture.`, why: "People who live among old stones feel they belong to something, and know how to build what lasts." },
  holyhill: { young: `${pace("holyhill", "unityGrowth")}. But that Unity will drain ${by("holyhill", "unityDrain", true)} slower in a City.`, city: `Each point of old Unity that drains away gives ${eff("holyhill", "pilgrims", true).by} Culture.`, why: "A shared place of worship binds its own first. Later it opens its doors to pilgrims." },
  copper: { young: `On fresh ground a Settlement makes ${by("copper", "sideGold")} of its output again as gold. That fades evenly to nothing at 100% Extraction, and a Community gets none.`, city: `Its army is up to ${by("copper", "cityArmy", true)} stronger, and its bill up to ${by("copper", "bill", true)} lower.`, why: "The best ore lies near the surface. Once it is gone the smiths stay, and a City is glad of them." },
  salt: { young: `Up to ${by("salt", "sideGold")} of its output again as gold, but ${by("salt", "output")} fewer materials.`, city: `Up to ${by("salt", "culture", true)} more Culture, and ${pace("salt", "luxuryGrowth")}.`, why: "You can't build with salt, but everybody pays for it, and a City on a salt pan gets used to being paid." },
  marble: { young: `Nothing extra until ${eff("marble", "sideGold").from}% Extraction. Then a Settlement also makes gold, rising to ${by("marble", "sideGold")} of its output at 100%, where trouble costs double. In a Community, inherited Extraction drains ${by("marble", "extractionDrain")} faster.`, city: `A great monument costs up to ${by("marble", "monumentCost", true)} less.`, why: "The good stone lies deep, and a deep face can fall on someone. But it is clean stone, not poison, so the land heals quickly." },
  pitch: { young: `${by("pitch", "output")} more materials from the start. But each point of its pollution cuts neighbours ${pct(C.pollution.cutPerPoint * (1 + eff("pitch", "foul").by))}, not ${pct(C.pollution.cutPerPoint)}, and in a Community inherited Extraction drains ${by("pitch", "extractionDrain")} slower.`, city: `Attackers lose up to ${by("pitch", "attackerLoss", true)} more health.`, why: "It wells up by itself, and it can be poured from a wall. But it soaks into everything, and stays there." },
  pigment: { young: `Up to ${by("pigment", "sideGold")} of its output again as gold, but it fouls its neighbours from ${n0(C.pollution.threshold * 0.75)} Extraction, not ${C.pollution.threshold}.`, city: `Up to ${by("pigment", "culture", true)} more Culture.`, why: "The dye runs into every stream, and later covers every wall." },
  turquoise: { young: `Up to ${by("turquoise", "sideGold")} of its output again as gold, but ${pace("turquoise", "extractionGrowth")}.`, city: `Up to ${by("turquoise", "culture", true)} more Culture, for a bill up to ${by("turquoise", "bill", true)} higher.`, why: "Nobody digs slowly once the first blue stone is found." },
  cedar: { young: `Up to ${by("cedar", "sideMaterials")} of its output again as materials, but ${pace("cedar", "extractionGrowth")}.`, city: `Buildings cost up to ${by("cedar", "buildCost", true)} less, and repairs ${by("cedar", "repairCost", true)} less.`, why: "Good timber is felled faster than it grows." },
  clay: { young: `Buildings cost up to ${by("clay", "buildCost")} less.`, city: `Up to ${by("clay", "ideas", true)} more Ideas.`, why: "Clay makes bricks first, and tablets afterwards." },
  ford: { young: `${pace("ford", "extractionGrowth")}, and its walls are ${by("ford", "defence")} weaker.`, city: `Up to ${by("ford", "ideas", true)} more Ideas.`, why: "Everybody crosses here: traders, strangers with stories, and armies." },
  pasture: { young: `Its army tires up to ${by("pasture", "tiring")} less far from home.`, city: `A garrison's Unity drains up to ${by("pasture", "garrisonDrain", true)} slower.`, why: "Riders keep their own ways, even under a City's roofs." },
  spring: { young: `Inherited Extraction drains ${by("spring", "extractionDrain")} faster.`, city: `A bill up to ${by("spring", "bill", true)} lower.`, why: "Clean water heals the land, and costs nothing to enjoy." },
  crossing: { young: `Up to ${eff("crossing", "crossing").by} gold a turn for each of your other sites within ${C.land.crossingRange} hexes, at most ${eff("crossing", "crossing").cap}.`, city: `The same, at most ${eff("crossing", "crossing", true).cap}.`, why: "Roads meet here, so it grows rich on its neighbours' trade." },
  incense: { young: `Up to ${by("incense", "output")} more gold. But each turn above ${C.land.incenseLimit} Extraction takes ${pct(C.land.incenseWear)} of that bonus away for good.`, city: `Inherited Unity drains ${by("incense", "unityDrain", true)} faster.`, why: "The trees bleed if they are cut too often. Their smoke draws travellers from everywhere." },
};
// The first copper, marble and pitch, to go with the old set kept in config.
// copper: { young: `Up to ${by("copper", "sideGold")} of its output again as gold.`, city: `Its army is up to ${by("copper", "cityArmy", true)} stronger.`, why: "Copper sells while it is ore, and arms a City once there are smiths." },
// marble: { young: `Up to ${by("marble", "output")} more materials, but trouble at 100% costs double.`, city: `A great monument costs up to ${by("marble", "monumentCost", true)} less.`, why: "A marble face gives a great deal until it falls on someone." },
// pitch: { young: `Up to ${by("pitch", "output")} more materials, but each point of its pollution cuts neighbours ${pct(C.pollution.cutPerPoint * 1.5)}, not ${pct(C.pollution.cutPerPoint)}.`, city: `Attackers lose up to ${by("pitch", "attackerLoss", true)} more health.`, why: "It burns, it stains, and it can be poured from a wall." },
/** How far along the land's gifts are, for those that change with the bar. */
function progress(t: TraitId, x: Site): string {
  const city = x.tier === "city", mine = (T[t].effects as readonly Effect[]).filter((e) => e.in.includes(x.tier)), bar = `${x.tier === "settlement" ? "Extraction" : "Unity"} at ${n0(x.bar)}%`;
  const from = mine.find((e) => e.from !== undefined)?.from;
  if (mine.some((e) => e.fades)) return `${pct(1 - ripeness(x))} of that gold is left, with ${bar}.`;
  if (from !== undefined) return x.bar <= from ? `None of that gold yet, with ${bar}.` : `That gold is ${pct((x.bar - from) / (100 - from))} of the way to its most, with ${bar}.`;
  return mine.some((e) => e.grows) ? `“Up to” effects are ${pct(ripeness(x))} grown, with ${city ? `Luxury at ${n1(x.bar)} of ${C.customs.fullAtLuxury}` : bar}.` : "";
}
const K = "#3a1a24";
/** Small marks, drawn about 14 units across. */
const GLYPH: Record<TraitId, string> = {
  highrock: `<path d="M-7 6L-2 -6L1 -1L3 -4L7 6z" fill="#8a6a5a" stroke="${K}"/>`,
  ruins: `<path d="M-6 6V-4h3V6zM0 6V-1h3V6zM-7 6H7" fill="#cbbba0" stroke="${K}"/>`,
  holyhill: `<path d="M-7 6Q0 -4 7 6z" fill="#a98a4a" stroke="${K}"/><path d="M0 -8l1.300 3l3 .2l-2.300 2l.8 3l-2.800 -1.700l-2.800 1.700l.8 -3l-2.300 -2l3 -.2z" fill="#f7c62f" stroke="${K}" stroke-width=".7"/>`,
  copper: `<path d="M0 -6L6 0L0 6L-6 0z" fill="#c8642c" stroke="${K}"/><path d="M0 -6V6M-6 0H6" stroke="${K}" stroke-width=".7"/>`,
  salt: `<path d="M-5 -2L0 -5L5 -2V4L0 7L-5 4z" fill="#fff" stroke="${K}"/><path d="M-5 -2L0 1L5 -2M0 1V7" fill="none" stroke="${K}" stroke-width=".8"/>`,
  marble: `<path d="M-6 -5H6V5H-6z" fill="#e6e4ee" stroke="${K}"/><path d="M-6 1Q-2 -3 1 0T6 -3" fill="none" stroke="#8a86a8" stroke-width="1.300"/>`,
  pitch: `<path d="M0 -7Q6 0 5 3A5 5 0 0 1 -5 3Q-6 0 0 -7z" fill="#1d1216" stroke="${K}"/><path d="M-2.500 3Q-2 5 0 5" stroke="#8d7a80" fill="none"/>`,
  pigment: `<circle cx="0" cy="-3" r="3.600" fill="#c4102e" stroke="${K}" stroke-width=".8"/><circle cx="-3.300" cy="2.800" r="3.600" fill="#6a3fb8" stroke="${K}" stroke-width=".8"/><circle cx="3.300" cy="2.800" r="3.600" fill="#e0a010" stroke="${K}" stroke-width=".8"/>`,
  turquoise: `<path d="M-6 -2L-3 -6H3L6 -2L0 6z" fill="#1fb5a5" stroke="${K}"/><path d="M-6 -2H6M-3 -2L0 6L3 -2" fill="none" stroke="${K}" stroke-width=".7"/>`,
  cedar: `<path d="M0 -7L5 -1H2.500L6 4H-6L-2.500 -1H-5z" fill="#3f7a3a" stroke="${K}"/><path d="M0 4V7" stroke="${K}" stroke-width="1.800"/>`,
  clay: `<path d="M-3 -6H3L2 -4Q7 1 2.500 6H-2.500Q-7 1 -2 -4z" fill="#b5683a" stroke="${K}"/><path d="M-4.500 0H4.500" stroke="#f3dcae"/>`,
  ford: `<path d="M-7 -3q3.500 -3 7 0t7 0M-7 4q3.500 -3 7 0t7 0" fill="none" stroke="#1d7f88" stroke-width="2"/><circle cx="-3" cy=".5" r="1.700" fill="#7a5a4a"/><circle cx="3" cy=".5" r="1.700" fill="#7a5a4a"/>`,
  pasture: `<path d="M-4 6Q-7 -6 0 -6T4 6" fill="none" stroke="${K}" stroke-width="3.400"/><path d="M-4 6Q-7 -6 0 -6T4 6" fill="none" stroke="#a9adb5" stroke-width="1.700"/>`,
  spring: `<path d="M0 -7Q6 0 5 3A5 5 0 0 1 -5 3Q-6 0 0 -7z" fill="#4fb6ba" stroke="${K}"/><path d="M-2.500 3Q-2 5 0 5" stroke="#fff" fill="none"/>`,
  crossing: `<path d="M-6 -5L6 5M6 -5L-6 5" stroke="${K}" stroke-width="4"/><path d="M-6 -5L6 5M6 -5L-6 5" stroke="#f1cb8d" stroke-width="2"/>`,
  incense: `<path d="M-5 2H5Q4 6 0 6T-5 2z" fill="#b98350" stroke="${K}"/><path d="M0 1Q-4 -2 0 -4T0 -8" fill="none" stroke="#6b5a78" stroke-width="1.700"/>`,
};
/** Marks beside a place on the map. */
export const marks = (spot: { traits?: TraitId[] }) => (spot.traits ?? []).map((t, i) => `<g transform="translate(${i ? -25 : 25} 13)"><circle r="10" fill="#fff3da" stroke="${K}" stroke-width="1.300"/><g stroke-linejoin="round">${GLYPH[t]}</g></g>`).join("");
const icon = (t: TraitId) => `<svg class="ico" viewBox="-10 -10 20 20" aria-hidden="true"><circle r="9.500" fill="#fff3da"/>${GLYPH[t]}</svg>`;
/** How a place is called, land and all: "on copper hills". */
export const landWords = (x: { traits?: TraitId[]; poor?: boolean }) => [...(x.traits ?? []).map(traitName), ...(x.poor ? ["Hard ground"] : [])].join(", ");
export const ROUGH = `It costs ${C.hardGround.costMult === 2 ? "twice as much" : `${C.hardGround.costMult} times as much`} to found and makes ${pct(C.hardGround.output)} of the usual output.`;

/** The panel's account of the land: what it gives now, and what it would give a City. */
export function landCard(at: Spot | Site): string {
  const site = "tier" in at ? at : null, tier: Tier = site?.tier ?? "settlement", city = tier === "city";
  const list = at.traits ?? [];
  if (!list.length && !at.poor) return "";
  const one = (t: TraitId) => {
    const now = site ? progress(t, site) : "";
    const worn = t === "incense" && site?.worn ? ` <b class="bad">${pct(site.worn)} of the bonus is gone for good.</b>` : "";
    return `<div class="trait">${icon(t)}<div><b>${traitName(t)}</b><p${city ? ' class="past"' : ""}><i>While young</i> ${TRAIT[t].young}${worn}</p><p${city ? "" : ' class="later"'}><i>As a City</i> ${TRAIT[t].city}</p>${now ? `<small>${now}</small>` : ""}</div></div>`;
  };
  return `<section class="land"><h2>The land</h2>${list.map(one).join("")}${at.poor ? `<p><b>Hard ground</b>. ${ROUGH}</p>` : ""}${!site && list.length ? `<p class="fine">“Up to” effects grow with the site's own bar: in full at 100%, or at Luxury ${C.customs.fullAtLuxury} in a City.</p>` : ""}</section>`;
}
export const traitTip = (t: TraitId) => `<b>While young:</b> ${TRAIT[t].young}</p><p><b>As a City:</b> ${TRAIT[t].city}</p><p>${TRAIT[t].why} It stays with the place for life, whoever holds it. “Up to” effects grow with the site's own bar: in full at 100%, or at Luxury ${C.customs.fullAtLuxury} in a City.`;
