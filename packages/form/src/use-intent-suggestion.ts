import type { ConstrueSuggestEngine, IntentSuggestion } from "@construe/shared";
import { useEffect, useState } from "react";

export interface UseIntentSuggestionOptions {
  /** Quiet time after the last keystroke before asking. Default 500. */
  debounceMs?: number | undefined;
  /** Shorter (trimmed) text is never sent. Default 10. */
  minLength?: number | undefined;
}

export interface UseIntentSuggestionReturn {
  pending: boolean;
  suggestion: IntentSuggestion | null;
}

const IDLE: UseIntentSuggestionReturn = { pending: false, suggestion: null };

/**
 * Asks a suggest engine for advice once the user pauses typing. Every call
 * costs tokens, so typing again cancels both the timer and the request.
 * Errors are swallowed: a suggester must never break the host form.
 * Keep `engine` referentially stable (module scope or `useMemo`): a new
 * engine object restarts the debounce.
 */
export function useIntentSuggestion(
  engine: ConstrueSuggestEngine | undefined,
  text: string,
  options?: UseIntentSuggestionOptions
): UseIntentSuggestionReturn {
  const [state, setState] = useState(IDLE);
  const trimmed = text.trim();
  const debounceMs = options?.debounceMs ?? 500;
  const minLength = options?.minLength ?? 10;

  useEffect(() => {
    if (!engine || trimmed.length < minLength) {
      // Same reference, so React skips the re-render on every short keystroke.
      setState(IDLE);
      return;
    }
    const controller = new AbortController();
    const { signal } = controller;
    // Keeps the old suggestion visible while the new one loads (no flicker).
    const settle = (suggestion: IntentSuggestion | null) => {
      if (!signal.aborted) {
        setState({ pending: false, suggestion });
      }
    };
    const timer = setTimeout(() => {
      setState((prev) => ({ ...prev, pending: true }));
      engine.suggest(trimmed, { signal }).then(settle, () => settle(null));
    }, debounceMs);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [engine, trimmed, debounceMs, minLength]);

  return state;
}
