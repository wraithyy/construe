import type { ConstrueFormEngine } from "@construe/engine";
import type { IntentResolution } from "@construe/shared";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { StrictMode } from "react";
import { describe, expect, it, vi } from "vitest";
import { ConstrueForm } from "../construe-form.js";
import type { FormModel } from "../types.js";

const model: FormModel = {
  description: "Test model",
  fields: [{ id: "name", label: "Name", required: true, type: "text" }],
  id: "test",
  label: "Test",
  rules: [],
  useCases: [],
};

const resolution: IntentResolution = {
  confidence: 0.9,
  fieldRelevance: {},
  hiddenFields: new Set<string>(),
  modelId: "test",
  requiredFields: new Set<string>(["name"]),
  values: { name: "Alice" },
};

function makeEngine(): ConstrueFormEngine {
  return {
    config: { models: [model] },
    getComponents: () => ({}),
    getModels: () => [model],
    resolveIntent: vi.fn().mockResolvedValue(resolution),
  };
}

const nameValue = () =>
  (screen.getByLabelText("Name", { exact: false }) as HTMLInputElement).value;

describe("useConstrueForm on the shared controller", () => {
  it("survives StrictMode's effect re-run in controlled mode", async () => {
    render(
      <StrictMode>
        <ConstrueForm engine={makeEngine()} prompt="hello" />
      </StrictMode>
    );
    await waitFor(() => screen.getByTestId("construe-form"));
    expect(nameValue()).toBe("Alice");
  });

  it("survives StrictMode in uncontrolled mode and still accepts edits", async () => {
    const onSubmit = vi.fn();
    render(
      <StrictMode>
        <ConstrueForm engine={makeEngine()} onSubmit={onSubmit} />
      </StrictMode>
    );
    const box = screen.getByRole("textbox");
    fireEvent.change(box, { target: { value: "hello there" } });
    fireEvent.keyDown(box, { key: "Enter" });
    await waitFor(() => screen.getByTestId("construe-form"));
    fireEvent.change(screen.getByLabelText("Name", { exact: false }), {
      target: { value: "Bob" },
    });
    fireEvent.submit(screen.getByTestId("construe-form"));
    await waitFor(() => expect(onSubmit).toHaveBeenCalledWith({ name: "Bob" }));
  });

  it("keeps the form when the engine prop is a new object on every render", async () => {
    const resolveIntent = vi.fn().mockResolvedValue(resolution);
    const inline = (): ConstrueFormEngine => ({
      ...makeEngine(),
      resolveIntent,
    });
    const { rerender } = render(
      <ConstrueForm engine={inline()} prompt="hello" />
    );
    await waitFor(() => screen.getByTestId("construe-form"));
    rerender(<ConstrueForm engine={inline()} prompt="hello" />);
    rerender(<ConstrueForm engine={inline()} prompt="hello" />);
    expect(screen.getByTestId("construe-form")).toBeTruthy();
    expect(nameValue()).toBe("Alice");
    expect(resolveIntent).toHaveBeenCalledTimes(1);
  });

  it("sends the next prompt to the engine passed in the latest render", async () => {
    const first = makeEngine();
    const second = makeEngine();
    const { rerender } = render(<ConstrueForm engine={first} />);
    rerender(<ConstrueForm engine={second} />);
    const box = screen.getByRole("textbox");
    fireEvent.change(box, { target: { value: "hello there" } });
    fireEvent.keyDown(box, { key: "Enter" });
    await waitFor(() => screen.getByTestId("construe-form"));
    expect(first.resolveIntent).not.toHaveBeenCalled();
    expect(second.resolveIntent).toHaveBeenCalledTimes(1);
  });
});
