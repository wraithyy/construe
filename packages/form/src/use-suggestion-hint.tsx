import type { ConstrueFormEngine } from "@construe/engine";
import type { ConstrueSuggestEngine } from "@construe/shared";
import type { ReactNode } from "react";
import { useRef, useState } from "react";
import {
  IntentSuggestionHint,
  type IntentSuggestionHintProps,
  suggestionLines,
} from "./intent-suggestion-hint.js";
import type { FormModel } from "./types.js";
import { useIntentSuggestion } from "./use-intent-suggestion.js";

export interface UseSuggestionHintOptions {
  engine: ConstrueFormEngine;
  /** Suppresses the hint, e.g. while the form is resolving. */
  hidden?: boolean | undefined;
  hintExtra?: string | undefined;
  labels: IntentSuggestionHintProps["labels"];
  /** No engine, no requests. */
  suggest: ConstrueSuggestEngine | undefined;
}

/**
 * The live-suggestion wiring shared by `ConstrueForm` and the adapter
 * components: spread the result onto `IntentInput`.
 */
export function useSuggestionHint({
  engine,
  hidden,
  hintExtra,
  labels,
  suggest,
}: UseSuggestionHintOptions): {
  hint: ReactNode;
  onTextChange: (text: string) => void;
} {
  const [text, setText] = useState("");
  // Text that was already submitted needs no advice: asking again would cost
  // a request and resurface a stale hint once resolving ends.
  const submitted = useRef<string | null>(null);
  if (hidden) {
    submitted.current = text;
  }
  const active = !hidden && submitted.current !== text;
  const { suggestion } = useIntentSuggestion(
    active ? suggest : undefined,
    text
  );
  const props = {
    hintExtra,
    labels,
    // Same narrowing as use-construe-form.ts.
    models: engine.getModels() as FormModel[],
    suggestion,
  };
  // `null` keeps IntentInput's live region mounted but empty: screen readers
  // only announce content that changes inside an existing region.
  const empty = suggest ? null : undefined;
  return {
    hint:
      suggestionLines(props).length > 0 ? (
        <IntentSuggestionHint {...props} />
      ) : (
        empty
      ),
    onTextChange: setText,
  };
}
