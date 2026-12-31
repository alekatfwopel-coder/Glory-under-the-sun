/** Seeded generator (mulberry32). The whole state is one integer, kept in GameState.rng. */
export function next(state: { rng: number }): number {
  state.rng = (state.rng + 0x6d2b79f5) | 0;
  let t = state.rng;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
export const int = (s: { rng: number }, n: number) => Math.floor(next(s) * n);
export const pick = <T>(s: { rng: number }, xs: readonly T[]): T => xs[int(s, xs.length)];
export function shuffle<T>(s: { rng: number }, xs: readonly T[]): T[] {
  const a = [...xs];
  for (let i = a.length - 1; i > 0; i--) {
    const j = int(s, i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
