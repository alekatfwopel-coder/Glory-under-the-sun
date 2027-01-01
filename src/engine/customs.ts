import { CONFIG as C } from "../config.ts";
import type { CustomBar, CustomId, GameState } from "./types.ts";

/** What Ideas buy, for now. Everything about customs is here, in config, in effects.ts and in ui/customs.ts. */
export const CUSTOMS = Object.keys(C.customs.list) as CustomId[];
export const barOf = (id: CustomId): CustomBar => C.customs.list[id].bar;
export const held = (s: GameState, p: number): CustomId[] => s.players[p].customs ?? [];
/** The custom this one would push out, if its bar already has one. */
export const replaces = (s: GameState, p: number, id: CustomId) => held(s, p).find((h) => h !== id && barOf(h) === barOf(id));
export const customCost = (s: GameState, p: number, id: CustomId): number =>
  replaces(s, p, id) ? C.customs.swapCost : C.customs.costs[Math.min(held(s, p).length, C.customs.costs.length - 1)];
/** The price of the next new custom, or null once every bar has one. */
export const nextCost = (s: GameState, p: number): number | null => C.customs.costs[held(s, p).length] ?? null;

export function whyNoCustom(s: GameState, p: number, id: CustomId): string | null {
  if (!C.customs.list[id]) return "No such custom.";
  if (held(s, p).includes(id)) return "Your people keep it already.";
  const cost = customCost(s, p, id);
  return s.players[p].ideas + 1e-9 < cost ? `Costs ${cost} Ideas.` : null;
}
/** Changes the state it is given. */
export function adopt(s: GameState, p: number, id: CustomId): CustomId | undefined {
  const old = replaces(s, p, id), me = s.players[p];
  me.ideas = Math.max(0, me.ideas - customCost(s, p, id));
  me.customs = [...held(s, p).filter((h) => h !== old), id];
  return old;
}
