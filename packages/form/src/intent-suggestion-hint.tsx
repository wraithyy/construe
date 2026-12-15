import type { IntentSuggestion } from "@construe/shared";
import type { ReactElement } from "react";
import { Fragment } from "react";
import { pickHintExtra } from "./hint-extra.js";
import type { ConstrueFormLabels } from "./labels.js";
import type { FormModel } from "./types.js";

export interface IntentSuggestionHintProps {
  hintExtra?: string | undefined;
  labels: Pick<ConstrueFormLabels, "suggestionMissing" | "suggestionModel">;
  minConfidence?: number | undefined;
  models: readonly FormModel[];
  suggestion: IntentSuggestion | null;
}

/** Plain-text lines for a suggestion; empty when nothing is worth showing. */
export function suggestionLines({
  hintExtra,
  labels,
  minConfidence,
  models,
  suggestion,
}: IntentSuggestionHintProps): string[] {
  const model = models.find((m) => m.id === suggestion?.modelId);
  if (
    !(suggestion && model) ||
    suggestion.confidence < (minConfidence ?? 0.5)
  ) {
    return [];
  }
  const missing = suggestion.missingFields.flatMap((id) => {
    const field = model.fields.find((f) => f.id === id);
    return field ? [field.label] : [];
  });
  const extra = pickHintExtra(suggestion, hintExtra);
  return [
    labels.suggestionModel(model.label),
    ...(missing.length > 0 ? [labels.suggestionMissing(missing)] : []),
    ...(extra ? [extra] : []),
  ];
}

/** Renders text only, never HTML: extras come from a model. */
export function IntentSuggestionHint(
  props: IntentSuggestionHintProps
): ReactElement | null {
  const lines = suggestionLines(props);
  if (lines.length === 0) {
    return null;
  }
  return (
    <>
      {lines.map((line, i) => (
        // Lines are positional and never reorder.
        // biome-ignore lint/suspicious/noArrayIndexKey: static list
        <Fragment key={i}>
          {i > 0 && " "}
          <span>{line}</span>
        </Fragment>
      ))}
    </>
  );
}
