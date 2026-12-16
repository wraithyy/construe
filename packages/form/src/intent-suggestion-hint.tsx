import {
  type SuggestionLinesInput,
  suggestionLines,
} from "@construe/form-core";
import type { ReactElement } from "react";
import { Fragment } from "react";

export type IntentSuggestionHintProps = SuggestionLinesInput;

export { suggestionLines } from "@construe/form-core";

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
