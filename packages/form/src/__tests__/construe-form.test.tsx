import type { ConstrueFormEngine } from "@construe/engine";
import type { IntentResolution } from "@construe/shared";
import { act, render, screen, waitFor } from "@testing-library/react";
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
});
