// Element `i` of a list, or undefined past either end. Native admission refuses a computed index
// (`xs[i]`) and the ES2020 checker has no Array at(); a slice suits both.
export function item<T>(xs: readonly T[], i: number): T | undefined {
  return i < 0 ? undefined : xs.slice(i, i + 1).pop();
}
