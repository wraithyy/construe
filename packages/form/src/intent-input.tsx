import type { ReactElement } from "react";
import { useId, useState } from "react";
import type { ConstrueFormLabels } from "./labels.js";

export interface IntentInputProps {
  busy?: boolean;
  labels: Pick<
    ConstrueFormLabels,
    "promptLabel" | "promptPlaceholder" | "promptSubmit"
  >;
  /** Receives the trimmed, non-empty text. */
  onSubmit: (text: string) => void;
}

/** Labelled textarea + button; Enter submits, Shift+Enter inserts a newline. */
export function IntentInput({
  busy,
  labels,
  onSubmit,
}: IntentInputProps): ReactElement {
  const id = useId();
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
        id={id}
        onChange={(e) => setText(e.target.value)}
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
      <button disabled={busy || !text.trim()} type="submit">
        {labels.promptSubmit}
      </button>
    </form>
  );
}
