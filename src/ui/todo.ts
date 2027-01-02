import { CONFIG as C } from "../config.ts";
import { offerOf, slotsOpen, slotsUsed } from "../engine/build.ts";
import * as H from "../engine/faith.ts";
import { whyNot } from "../engine/game.ts";
import * as R from "../engine/rules.ts";
import type { GameState, HexKey, Site } from "../engine/types.ts";
import { diggable, inCrisis } from "./crisis.ts";
import * as W from "../engine/powers.ts";
import { NAME } from "./powers.ts";
import { idle, thinking } from "./ideas.ts";
import { esc } from "./text.ts";

/** Reminders: things the player can do right now and might have missed. Each one leads to the places it is about. */
export interface Reminder { id: string; label: (n: number) => string; why: string; at: HexKey[]; n?: number; panel?: "ideas" | "faith" | "crisis" | "powers"; urgent?: boolean }

/** A place with an empty slot, and something it could start in it today. */
export const canBuild = (s: GameState, me: number, x: Site): boolean =>
  !x.wreck && slotsUsed(x) < slotsOpen(x) && offerOf(s, x).some((building) => !whyNot(s, me, { type: "build", site: x.key, building }));

export function reminders(s: GameState, me: number): Reminder[] {
  if (s.over) return [];
  const mine = R.sitesOf(s, me), where = (f: (x: Site) => boolean) => mine.filter(f).map((x) => x.key), many = (one: string, more: string) => (n: number) => (n === 1 ? one : `${n} ${more}`), known = idle(s, me);
  const dig = inCrisis(s, me) ? [] : [...diggable(s, me)].filter(([to, canal]) => !whyNot(s, me, { type: "dig", canal, to })).map(([to]) => to);
  const guest = s.powers ? W.envoyOn(s.turn) : null, won = W.waiting(s, me), loan = s.powers?.loans[me];
  const hire = W.POWERS.flatMap((w) => (mine.some((x) => !W.whyNotHire(s, me, w, x.key)) ? [w] : []));
  const all: Reminder[] = [
    { id: "prize", label: () => "A prize to choose", why: "You gave an envoy more than anybody else. Choose what you want for it.", at: [], n: won ? 1 : 0, panel: "powers", urgent: true },
    { id: "envoy", label: () => `An envoy of ${NAME[guest ?? 0]}`, why: `Offer gold before the turn ends. Offer less than ${C.powers.least} and your reputation suffers.`, at: [], n: guest !== null && !s.players[me].bid ? 1 : 0, panel: "powers", urgent: true },
    { id: "loan", label: () => "A debt abroad", why: `${loan?.owed ?? 0} gold is due before turn ${C.powers.lands}, and you have enough to pay it.`, at: [], n: loan && !whyNot(s, me, { type: "repay" }) ? 1 : 0, panel: "powers" },
    { id: "hire", label: () => "Soldiers for hire", why: `You may hire soldiers from ${hire.map((w) => NAME[w]).join(" and ")}, and have the gold.`, at: [], n: hire.length, panel: "powers" },
    { id: "crisis", label: () => "Ways out of the crisis", why: "Your gold can't cover your Cities. There are desperate ways to find more, each once in a match.", at: [], n: inCrisis(s, me) ? 1 : 0, panel: "crisis", urgent: true },
    { id: "answer", label: many("A place wants an answer", "places want answers"), why: "Trouble or riches have brought people to your gate. Choose what to tell them.", at: where((x) => !!x.card || !!x.terms), urgent: true },
    { id: "thought", label: many("A great thought", "great thoughts"), why: "A place is ready to think of something nobody has thought of. If you wait, a rival may have it first.", at: thinking(s, me).map((x) => x.key), urgent: true },
    { id: "idea", label: many("An Idea to live by", "Ideas to live by"), why: "Your people know an Idea and have room to live by it, for nothing.", at: [], n: known.length, panel: "ideas" },
    { id: "slot", label: many("Room for a building", "places with room to build"), why: "These places have an empty slot, and something they could start building now. On the map they carry a hammer.", at: where((x) => canBuild(s, me, x)) },
    { id: "dig", label: () => "A canal to dig", why: "You have the gold and materials to lead a canal one hex farther, which opens land for a new Settlement.", at: dig },
    { id: "army", label: many("An army to raise", "armies to raise"), why: "These Communities are united enough to raise an army, and you have the goods for it.", at: where((x) => x.tier === "community" && !whyNot(s, me, { type: "raise", site: x.key })) },
    { id: "creed", label: () => "A creed to found", why: "One of your Communities is united enough to found a creed, and you have the Faith.", at: s.creeds && H.ownCreed(s, me) < 0 ? where((x) => !whyNot(s, me, { type: "creed", site: x.key })).slice(0, 1) : [] },
    { id: "pilgrims", label: () => "A pilgrimage to call", why: `You have the Faith to call a pilgrimage, for ${C.faith.pilgrimage.culture} Culture at once.`, at: [], n: s.creeds && !whyNot(s, me, { type: "pilgrimage" }) ? 1 : 0, panel: "faith" },
  ];
  return all.filter((r) => (r.n ?? r.at.length) > 0);
}
/** The strip of reminders above the map. Pressing one goes to the next place it is about. */
export const reminderBar = (s: GameState, me: number): string =>
  reminders(s, me).map((r) => `<button class="${r.urgent ? "urgent" : ""}" data-do="${r.panel ? "remindPanel" : "remind"}" data-arg="${r.panel ?? r.id}" data-tip="why:${esc(r.why)}">${r.label(r.n ?? r.at.length)}</button>`).join("");
