import {
  createSuggestionWatcher,
  NO_SUGGESTION,
  type SuggestionWatcher,
} from "@construe/form-core";
import type { ConstrueSuggestEngine, IntentSuggestion } from "@construe/shared";
import { useEffect, useRef, useState } from "react";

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
  const [state, setState] = useState<UseIntentSuggestionReturn>(NO_SUGGESTION);
  const watcher = useRef<SuggestionWatcher | null>(null);
  const latestText = useRef(text);
  latestText.current = text;
  const latestState = useRef(state);
  latestState.current = state;
  const debounceMs = options?.debounceMs;
  const minLength = options?.minLength;

  // The debounce, abort and stale-reply rules live in the shared watcher.
  useEffect(() => {
    if (!engine) {
      // Same reference, so React skips the re-render.
      setState(NO_SUGGESTION);
      return;
    }
    // Seeded with what is on screen, so a replaced watcher can still clear it.
    const created = createSuggestionWatcher(
      engine,
      { debounceMs, minLength },
      setState,
      latestState.current
    );
    watcher.current = created;
    created.setText(latestText.current);
    return () => {
      watcher.current = null;
      created.destroy();
    };
  }, [engine, debounceMs, minLength]);

  useEffect(() => {
    watcher.current?.setText(text);
  }, [text]);

  return state;
}
