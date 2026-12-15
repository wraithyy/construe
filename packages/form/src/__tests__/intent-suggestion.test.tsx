import type { ConstrueFormEngine } from "@construe/engine";
import type { ConstrueSuggestEngine, IntentSuggestion } from "@construe/shared";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ConstrueForm } from "../construe-form.js";
import { IntentInput } from "../intent-input.js";
import { IntentSuggestionHint } from "../intent-suggestion-hint.js";
import { DEFAULT_LABELS } from "../labels.js";
import type { FormModel } from "../types.js";

const model: FormModel = {
  description: "d",
  fields: [
    { id: "date", label: "Date", type: "date" },
    { id: "name", label: "Your name", type: "text" },
  ],
  id: "accident",
  label: "Accident report",
  rules: [],
  useCases: [],
};

const suggestion: IntentSuggestion = {
  confidence: 0.9,
  extras: { tip: "Call 112" },
  missingFields: ["date", "ghost", "name"],
  modelId: "accident",
};

const renderHint = (
  props: Partial<Parameters<typeof IntentSuggestionHint>[0]> = {}
) =>
  render(
    <div data-testid="root">
      <IntentSuggestionHint
        labels={DEFAULT_LABELS}
        models={[model]}
        suggestion={suggestion}
        {...props}
      />
    </div>
  );

describe("IntentInput hint", () => {
  const labels = DEFAULT_LABELS;

  it("calls onTextChange with the raw text", () => {
    const onTextChange = vi.fn();
    render(
      <IntentInput
        labels={labels}
        onSubmit={vi.fn()}
        onTextChange={onTextChange}
      />
    );
    fireEvent.change(screen.getByRole("textbox"), {
      target: { value: " hi " },
    });
    expect(onTextChange).toHaveBeenCalledWith(" hi ");
  });

  it("renders the hint in a live region described by the textarea", () => {
    render(<IntentInput hint="Tip" labels={labels} onSubmit={vi.fn()} />);
    const region = screen.getByTestId("construe-suggestion");
    expect(region.getAttribute("aria-live")).toBe("polite");
    expect(region.textContent).toBe("Tip");
    expect(screen.getByRole("textbox").getAttribute("aria-describedby")).toBe(
      region.id
    );
  });

  it("renders no region without a hint", () => {
    render(<IntentInput labels={labels} onSubmit={vi.fn()} />);
    expect(screen.queryByTestId("construe-suggestion")).toBeNull();
    expect(screen.getByRole("textbox").hasAttribute("aria-describedby")).toBe(
      false
    );
  });
});

describe("IntentSuggestionHint", () => {
  it("shows model and missing labels in order, skipping unknown ids", () => {
    renderHint();
    expect(screen.getByTestId("root").textContent).toBe(
      "Looks like: Accident report Consider adding: Date, Your name"
    );
  });

  it("omits the missing line when no id is known", () => {
    renderHint({ suggestion: { ...suggestion, missingFields: ["ghost"] } });
    expect(screen.getByTestId("root").textContent).toBe(
      "Looks like: Accident report"
    );
  });

  it("renders nothing below minConfidence", () => {
    renderHint({ suggestion: { ...suggestion, confidence: 0.4 } });
    expect(screen.getByTestId("root").textContent).toBe("");
  });

  it("honours a custom minConfidence", () => {
    renderHint({ minConfidence: 0.95 });
    expect(screen.getByTestId("root").textContent).toBe("");
  });

  it("renders nothing for an unknown model or no suggestion", () => {
    renderHint({ suggestion: { ...suggestion, modelId: "nope" } });
    expect(screen.getByTestId("root").textContent).toBe("");
    renderHint({ suggestion: null });
    expect(screen.getAllByTestId("root")[1]?.textContent).toBe("");
  });

  it("shows the extra only when hintExtra names an own extra", () => {
    renderHint({ hintExtra: "tip" });
    expect(screen.getByTestId("root").textContent).toContain("Call 112");
  });

  it.each(["missing", "constructor"])("ignores hintExtra %s", (id) => {
    renderHint({ hintExtra: id });
    expect(screen.getByTestId("root").textContent).not.toContain("Call");
    expect(screen.getByTestId("root").textContent).toBe(
      "Looks like: Accident report Consider adding: Date, Your name"
    );
  });

  it("renders markup in an extra literally", () => {
    renderHint({
      hintExtra: "tip",
      suggestion: { ...suggestion, extras: { tip: "<b>x</b>" } },
    });
    expect(screen.getByTestId("root").textContent).toContain("<b>x</b>");
    expect(screen.getByTestId("root").querySelector("b")).toBeNull();
  });

  it("uses custom labels", () => {
    renderHint({
      labels: {
        suggestionMissing: (l) => `Chybi: ${l.join("+")}`,
        suggestionModel: (l) => `Vypada jako: ${l}`,
      },
    });
    expect(screen.getByTestId("root").textContent).toBe(
      "Vypada jako: Accident report Chybi: Date+Your name"
    );
  });
});

describe("ConstrueForm suggestions", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  const engine = (): ConstrueFormEngine => ({
    config: { models: [], provider: { generateStructured: vi.fn() } },
    getComponents: vi.fn().mockReturnValue({}),
    getModels: vi.fn().mockReturnValue([model]),
    resolveIntent: vi.fn(),
  });
  const typeAndWait = async (text: string) => {
    fireEvent.change(screen.getByRole("textbox"), { target: { value: text } });
    await act(() => vi.advanceTimersByTimeAsync(500));
  };

  it("suggests once with trimmed text and shows the hint", async () => {
    const suggest = vi.fn().mockResolvedValue(suggestion);
    render(
      <ConstrueForm
        engine={engine()}
        suggest={{ suggest } as ConstrueSuggestEngine}
      />
    );
    await typeAndWait("  I crashed my car yesterday  ");
    expect(suggest).toHaveBeenCalledTimes(1);
    expect(suggest.mock.calls[0]?.[0]).toBe("I crashed my car yesterday");
    expect(screen.getByTestId("construe-suggestion").textContent).toContain(
      "Looks like: Accident report"
    );
  });

  it("does not call anything without the suggest prop", async () => {
    render(<ConstrueForm engine={engine()} />);
    await typeAndWait("I crashed my car yesterday");
    expect(screen.queryByTestId("construe-suggestion")).toBeNull();
  });

  it("does not suggest in controlled mode", async () => {
    const suggest = vi.fn().mockResolvedValue(suggestion);
    const e = engine();
    e.resolveIntent = vi.fn().mockReturnValue(new Promise(() => undefined));
    render(
      <ConstrueForm
        engine={e}
        prompt="I crashed my car yesterday"
        suggest={{ suggest } as ConstrueSuggestEngine}
      />
    );
    await act(() => vi.advanceTimersByTimeAsync(1000));
    expect(suggest).not.toHaveBeenCalled();
  });

  it("stops suggesting for text that was submitted", async () => {
    const suggest = vi.fn().mockResolvedValue(suggestion);
    const e = engine();
    e.resolveIntent = vi.fn().mockRejectedValue(new Error("down"));
    render(
      <ConstrueForm engine={e} suggest={{ suggest } as ConstrueSuggestEngine} />
    );
    const box = screen.getByRole("textbox");
    fireEvent.change(box, { target: { value: "I crashed my car yesterday" } });
    // Submitted before the debounce elapsed: the pending request is dropped.
    fireEvent.keyDown(box, { key: "Enter" });
    await act(() => vi.advanceTimersByTimeAsync(2000));
    expect(e.resolveIntent).toHaveBeenCalledTimes(1);
    expect(suggest).not.toHaveBeenCalled();
    expect(screen.getByTestId("construe-suggestion").textContent).toBe("");

    await typeAndWait("I crashed my car yesterday near Brno");
    expect(suggest).toHaveBeenCalledTimes(1);
  });

  it("shows nothing when the suggest engine rejects", async () => {
    const suggest = vi.fn().mockRejectedValue(new Error("down"));
    render(
      <ConstrueForm
        engine={engine()}
        suggest={{ suggest } as ConstrueSuggestEngine}
      />
    );
    await typeAndWait("I crashed my car yesterday");
    expect(suggest).toHaveBeenCalledTimes(1);
    // The live region stays mounted, but empty.
    expect(screen.getByTestId("construe-suggestion").textContent).toBe("");
    expect(screen.getByTestId("construe-form-idle")).toBeTruthy();
  });
});
