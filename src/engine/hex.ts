import type { HexKey } from "./types.ts";

export const DIRS: readonly [number, number][] = [[1, 0], [0, 1], [-1, 1], [-1, 0], [0, -1], [1, -1]];
export const key = (q: number, r: number): HexKey => `${q},${r}`;
export const parse = (k: HexKey): [number, number] => k.split(",").map(Number) as [number, number];
export function distance(a: HexKey, b: HexKey): number {
  const [aq, ar] = parse(a), [bq, br] = parse(b);
  return (Math.abs(aq - bq) + Math.abs(ar - br) + Math.abs(aq + ar - bq - br)) / 2;
}
export const neighbours = (k: HexKey): HexKey[] => {
  const [q, r] = parse(k);
  return DIRS.map(([dq, dr]) => key(q + dq, r + dr));
};
/** Rotate clockwise around the centre in steps of 60 degrees. */
export function rotate(k: HexKey, steps: number): HexKey {
  let [q, r] = parse(k);
  for (let i = 0; i < steps; i++) [q, r] = [-r, q + r];
  return key(q + 0, r + 0);
}
/** Pointy-top pixel centre for a hex of circumradius 1. */
export function centre(k: HexKey): [number, number] {
  const [q, r] = parse(k);
  return [Math.sqrt(3) * (q + r / 2), 1.5 * r];
}
