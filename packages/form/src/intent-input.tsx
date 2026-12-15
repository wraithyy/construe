import type { ReactElement, ReactNode } from "react";
import { useId, useState } from "react";
import type { ConstrueFormLabels } from "./labels.js";

export interface IntentInputProps {
  busy?: boolean;
  /**
   * Live-region content shown under the textarea, e.g. a suggestion. Pass
   * `null` to keep the region mounted while there is nothing to say.
   */
  hint?: ReactNode;
  labels: Pick<
    ConstrueFormLabels,
    "promptLabel" | "promptPlaceholder" | "promptSubmit"
  >;
  /** Receives the trimmed, non-empty text. */
  onSubmit: (text: string) => void;
  /** Receives the raw text on every change. */
  onTextChange?: (text: string) => void;
}

/** Labelled textarea + button; Enter submits, Shift+Enter inserts a newline. */
export function IntentInput({
  busy,
  hint,
  labels,
  onSubmit,
  onTextChange,
}: IntentInputProps): ReactElement {
  const id = useId();
  const hintId = `${id}-hint`;
  const [text, setText] = useState("");
  const send = () => {
    const trimmed = text.trim();
    if (trimmed && !busy) {
      onSubmit(trimmed);
    }
  };
  return (
    <form
      data-testid="construe-intent"
      onSubmit={(e) => {
        e.preventDefault();
        send();
      }}
    >
      <label htmlFor={id}>{labels.promptLabel}</label>
      <textarea
        aria-describedby={hint ? hintId : undefined}
        id={id}
        onChange={(e) => {
          setText(e.target.value);
          onTextChange?.(e.target.value);
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
            e.preventDefault();
            send();
          }
        }}
        placeholder={labels.promptPlaceholder}
        rows={3}
        value={text}
      />
      {hint !== undefined && (
        <div aria-live="polite" data-testid="construe-suggestion" id={hintId}>
          {hint}
        </div>
      )}
      <button disabled={busy || !text.trim()} type="submit">
        {labels.promptSubmit}
      </button>
    </form>
  );
}
