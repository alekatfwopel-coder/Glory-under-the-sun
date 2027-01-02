import { pick } from "./rng.ts";

/** Invented names only: no real peoples, places or rulers. */
/** Peoples with no gift of their own: the tutorial's, and any match that names none. */
export const PEOPLES = ["Tribes of Ilmar", "Tribes of Ossun", "Tribes of Yahal", "Tribes of Sefrin", "Tribes of Dorrah", "Tribes of Ankhem", "Tribes of Lissar", "Tribes of Mehwar"];
const START = ["Ash", "Bel", "Dor", "Hal", "Ish", "Kar", "Lem", "Mar", "Nim", "Or", "Qar", "Sab", "Tam", "Ur", "Yam", "Zan"];
const MID = ["a", "e", "i", "o", "u", "ara", "eme", "ido"];
const END = ["beth", "dun", "gar", "hesh", "kesh", "lat", "mun", "neth", "pesh", "rim", "shem", "tesh", "vath", "zur"];
export function placeName(s: { rng: number }, used: Set<string>): string {
  for (;;) {
    const n = pick(s, START) + pick(s, MID) + pick(s, END);
    if (!used.has(n)) { used.add(n); return n; }
  }
}
const ARMY_A = ["Sunward", "Red", "Salt", "Long", "Brazen", "Quiet", "Hawk", "Jackal", "Reed", "Dust", "Cedar", "Ember"];
const ARMY_B = ["Spears", "Riders", "Kin", "Shields", "Host", "Banner", "Bows", "Oath"];
/** Names are links in the interface, so no two living armies share one. */
export function armyName(s: { rng: number }, used: Set<string>): string {
  let n = "";
  for (let i = 0; i < 200; i++) { n = `${pick(s, ARMY_A)} ${pick(s, ARMY_B)}`; if (!used.has(n)) break; }
  return n;
}
