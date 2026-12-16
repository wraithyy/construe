/** Own-property lookup so ids like "constructor" never hit the prototype. */
export function pickHintExtra(
  source: { extras?: Record<string, string> | undefined } | null | undefined,
  hintExtra: string | undefined
): string | undefined {
  const extras = source?.extras;
  if (hintExtra !== undefined && extras && Object.hasOwn(extras, hintExtra)) {
    return extras[hintExtra] || undefined;
  }
}
