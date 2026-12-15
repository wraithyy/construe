import type { ConstrueFormEngine } from "@construe/engine";
import type { IntentResolution } from "@construe/shared";
import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { ConstrueForm } from "../construe-form.js";
import type { FormModel } from "../types.js";

const mockModel: FormModel = {
  description: "Test model",
  fields: [
    { id: "name", label: "Name", required: true, type: "text" },
    { id: "age", label: "Age", type: "number" },
  ],
  id: "test",
  label: "Test",
  rules: [],
  useCases: [],
};

const mockResolution: IntentResolution = {
  confidence: 0.9,
  fieldRelevance: {},
  hiddenFields: new Set<string>(),
  modelId: "test",
  requiredFields: new Set<string>(["name"]),
  values: { age: 30, name: "Alice" },
};

function makeEngine(
  overrides?: Partial<ConstrueFormEngine>
): ConstrueFormEngine {
  return {
    config: {
      models: [],
      provider: { generateStructured: vi.fn() },
    },
    getModels: vi.fn().mockReturnValue([mockModel]),
    getComponents: vi.fn().mockReturnValue({}),
    resolveIntent: vi.fn().mockResolvedValue(mockResolution),
    ...overrides,
  };
}

describe("ConstrueForm", () => {
  it("renders idle state without prompt", () => {
    const engine = makeEngine();
    render(<ConstrueForm engine={engine} />);
    expect(screen.getByTestId("construe-form-idle")).toBeTruthy();
  });

  it("auto-resolves on prompt prop and renders fields", async () => {
    const engine = makeEngine();
    render(<ConstrueForm engine={engine} prompt="I need help" />);

    expect(screen.getByTestId("construe-form-loading")).toBeTruthy();

    await waitFor(() => {
      expect(screen.getByTestId("construe-form")).toBeTruthy();
    });

    expect(screen.getByLabelText("Name")).toBeTruthy();
    expect(screen.getByLabelText("Age")).toBeTruthy();
  });

  it("hides fields hidden by a rule", async () => {
    // Visibility is now derived live from model.rules, not from the frozen resolution snapshot.
    const engine = makeEngine({
      getModels: vi.fn().mockReturnValue([
        {
          ...mockModel,
          rules: [
            {
              when: { field: "name", value: "Alice" },
              then: { effect: "hide", target: "age" },
            },
          ],
        },
      ]),
    });
    render(<ConstrueForm engine={engine} prompt="prompt" />);

    await waitFor(() => {
      expect(screen.getByTestId("construe-form")).toBeTruthy();
    });

    expect(screen.getByLabelText("Name")).toBeTruthy();
    expect(screen.queryByLabelText("Age")).toBeNull();
  });

  it("renders error state on failure", async () => {
    const engine = makeEngine({
      resolveIntent: vi.fn().mockRejectedValue(new Error("Provider error")),
    });
    render(<ConstrueForm engine={engine} prompt="prompt" />);

    await waitFor(() => {
      expect(screen.getByTestId("construe-form-error")).toBeTruthy();
    });

    expect(screen.getByTestId("construe-form-error").textContent).toBe(
      "Provider error"
    );
  });

  it("calls onSubmit with current values", async () => {
    const engine = makeEngine();
    const onSubmit = vi.fn();
    render(
      <ConstrueForm engine={engine} onSubmit={onSubmit} prompt="prompt" />
    );

    await waitFor(() => {
      expect(screen.getByTestId("construe-form")).toBeTruthy();
    });

    await act(async () => {
      screen.getByRole("button", { name: "Submit" }).click();
    });

    expect(onSubmit).toHaveBeenCalledWith({ age: 30, name: "Alice" });
  });

  describe("intent input", () => {
    it("resolves typed text on Enter and keeps the input above the form", async () => {
      const engine = makeEngine();
      render(<ConstrueForm engine={engine} />);
      const input = screen.getByLabelText("Describe what you need");
      await userEvent.type(input, "need help{Enter}");
      await waitFor(() => {
        expect(screen.getByTestId("construe-form")).toBeTruthy();
      });
      expect(vi.mocked(engine.resolveIntent).mock.calls[0]?.[0]).toBe(
        "need help"
      );
      expect(screen.getByLabelText("Describe what you need")).toBeTruthy();
    });

    it("re-prompts with refine once a form is showing", async () => {
      const engine = makeEngine();
      render(<ConstrueForm engine={engine} />);
      await userEvent.type(screen.getByRole("textbox"), "one");
      await userEvent.click(screen.getByRole("button", { name: "Generate" }));
      await screen.findByTestId("construe-form");
      await userEvent.clear(screen.getByLabelText("Describe what you need"));
      await userEvent.type(
        screen.getByLabelText("Describe what you need"),
        "two"
      );
      await userEvent.click(screen.getByRole("button", { name: "Generate" }));
      await waitFor(() => {
        expect(engine.resolveIntent).toHaveBeenCalledTimes(2);
      });
      expect(vi.mocked(engine.resolveIntent).mock.calls[1]?.[1]).toMatchObject({
        context: { currentModelId: "test" },
      });
    });

    it("uses custom labels and does not submit empty text", async () => {
      const engine = makeEngine();
      render(<ConstrueForm engine={engine} labels={{ promptSubmit: "Go" }} />);
      const go = screen.getByRole("button", { name: "Go" });
      expect((go as HTMLButtonElement).disabled).toBe(true);
    });

    it("renders no input in controlled mode, even for an empty prompt", () => {
      render(<ConstrueForm engine={makeEngine()} prompt="" />);
      expect(screen.queryByRole("textbox")).toBeNull();
      expect(screen.getByTestId("construe-form-idle")).toBeTruthy();
    });
  });
});

describe("ConstrueForm hintExtra", () => {
  const withExtras = (extras: Record<string, string>) =>
    makeEngine({
      resolveIntent: vi.fn().mockResolvedValue({ ...mockResolution, extras }),
    });

  it("shows the chosen extra as a hint", async () => {
    const engine = withExtras({ hint: "I prefilled the date." });
    render(<ConstrueForm engine={engine} hintExtra="hint" prompt="go" />);
    const hint = await screen.findByTestId("construe-hint");
    expect(hint.textContent).toBe("I prefilled the date.");
  });

  it("renders no hint when hintExtra is not set", async () => {
    const engine = withExtras({ hint: "I prefilled the date." });
    render(<ConstrueForm engine={engine} prompt="go" />);
    await screen.findByTestId("construe-form");
    expect(screen.queryByTestId("construe-hint")).toBeNull();
  });

  it("renders no hint when the resolution lacks the extra", async () => {
    const engine = withExtras({ other: "text" });
    render(<ConstrueForm engine={engine} hintExtra="hint" prompt="go" />);
    await screen.findByTestId("construe-form");
    expect(screen.queryByTestId("construe-hint")).toBeNull();
  });

  it("ignores prototype members such as constructor", async () => {
    const engine = withExtras({});
    render(
      <ConstrueForm engine={engine} hintExtra="constructor" prompt="go" />
    );
    await screen.findByTestId("construe-form");
    expect(screen.queryByTestId("construe-hint")).toBeNull();
  });

  it("renders markup in the hint as literal text", async () => {
    const engine = withExtras({ hint: "<b>x</b>" });
    render(<ConstrueForm engine={engine} hintExtra="hint" prompt="go" />);
    const hint = await screen.findByTestId("construe-hint");
    expect(hint.textContent).toBe("<b>x</b>");
    expect(hint.querySelector("b")).toBeNull();
  });
});
