import type { ConstrueSuggestEngine, IntentSuggestion } from "@construe/shared";

export interface SuggestionWatchState {
  /** A request is in flight. The previous suggestion stays visible meanwhile. */
  pending: boolean;
  suggestion: IntentSuggestion | null;
}

/** Shared by reference so stores and hooks can skip no-op updates. */
export const NO_SUGGESTION: SuggestionWatchState = {
  pending: false,
  suggestion: null,
};

export interface SuggestionWatcherOptions {
  /** Quiet time after the last keystroke before asking. Default 500. */
  debounceMs?: number | undefined;
  /** Shorter (trimmed) text is never sent. Default 10. */
  minLength?: number | undefined;
}

export interface SuggestionWatcher {
  /** Stops pending work, forgets the text and returns to the empty state. */
  clear(): void;
  /** Stops pending work for good; nothing is reported afterwards. */
  destroy(): void;
  /** Feeds the text being typed. Whitespace-only edits are ignored. */
  setText(text: string): void;
}

/**
 * Asks a suggest engine for advice once the user pauses typing. Every call
 * costs tokens, so typing again cancels both the timer and the request.
 * Errors are swallowed: a suggester must never break the host form.
 */
export function createSuggestionWatcher(
  engine: ConstrueSuggestEngine,
  options: SuggestionWatcherOptions,
  onChange: (state: SuggestionWatchState) => void,
  /** What the host currently shows, when the watcher replaces an older one. */
  initial: SuggestionWatchState = NO_SUGGESTION
): SuggestionWatcher {
  const debounceMs = options.debounceMs ?? 500;
  const minLength = options.minLength ?? 10;
  let state = initial;
  let lastText = "";
  let timer: ReturnType<typeof setTimeout> | undefined;
  let call: AbortController | null = null;
  let dead = false;

  const emit = (next: SuggestionWatchState): void => {
    if (dead || next === state) {
      return;
    }
    state = next;
    onChange(state);
  };

  const stop = (): void => {
    clearTimeout(timer);
    timer = undefined;
    call?.abort();
    call = null;
  };

  const ask = (text: string): void => {
    const current = new AbortController();
    call = current;
    // Keeps the old suggestion visible while the new one loads (no flicker).
    emit({ ...state, pending: true });
    // A stale reply (aborted or superseded) must not touch the state.
    const settle = (suggestion: IntentSuggestion | null) => {
      if (call === current && !current.signal.aborted) {
        call = null;
        emit({ pending: false, suggestion });
      }
    };
    // Started inside a promise so an engine that throws synchronously is
    // swallowed like a rejection.
    Promise.resolve()
      .then(() => engine.suggest(text, { signal: current.signal }))
      .then(settle, () => settle(null));
  };

  return {
    setText(text) {
      const trimmed = text.trim();
      if (trimmed === lastText) {
        return;
      }
      lastText = trimmed;
      stop();
      if (trimmed.length < minLength) {
        emit(NO_SUGGESTION);
        return;
      }
      timer = setTimeout(() => ask(trimmed), debounceMs);
    },

    clear() {
      stop();
      lastText = "";
      emit(NO_SUGGESTION);
    },

    destroy() {
      stop();
      dead = true;
    },
  };
}
