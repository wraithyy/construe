import type { ConstrueFormEngine } from "@construe/engine";
import type { FormModel } from "@construe/form";
import type { IntentResolution } from "@construe/shared";
import { act, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { TanStackConstrueForm } from "./tanstack-construe-form.js";

const mockModel: FormModel = {
  id: "claim",
  label: "Claim",
  description: "Insurance claim",
  useCases: ["claim"],
  fields: [
    { id: "name", label: "Full Name", type: "text" },
    { id: "email", label: "Email", type: "text" },
    { id: "description", label: "Description", type: "textarea" },
  ],
  rules: [],
};

const mockResolution: IntentResolution = {
  confidence: 0.9,
  fieldRelevance: { name: 1, email: 0.8, description: 0.9 },
  hiddenFields: new Set<string>(),
  modelId: "claim",
  requiredFields: new Set<string>(["name"]),
  values: { name: "John Doe", email: "john@example.com", description: "" },
};

function makeEngine(
  overrides?: Partial<ConstrueFormEngine>
): ConstrueFormEngine {
  return {
    config: {
      models: [mockModel],
      provider: { generateStructured: vi.fn() },
    },
    getModels: vi.fn().mockReturnValue([mockModel]),
    getComponents: vi.fn().mockReturnValue({}),
    resolveIntent: vi.fn().mockResolvedValue(mockResolution),
    ...overrides,
  };
}

describe("TanStackConstrueForm", () => {
  it("renders idle state when no prompt prop is given", () => {
    const engine = makeEngine();
    render(<TanStackConstrueForm engine={engine} />);
    screen.getByTestId("tanstack-construe-form-idle");
  });

  it("renders form after resolving a prompt", async () => {
    const engine = makeEngine();
    render(
      <TanStackConstrueForm engine={engine} prompt="I need to file a claim" />
    );
    await waitFor(() => screen.getByTestId("tanstack-construe-form"));
  });

  it("prefills input values from resolution.values", async () => {
    const engine = makeEngine();
    render(
      <TanStackConstrueForm engine={engine} prompt="I need to file a claim" />
    );
    await waitFor(() => screen.getByTestId("tanstack-construe-form"));
    const nameInput = screen.getByLabelText("Full Name") as HTMLInputElement;
    expect(nameInput.value).toBe("John Doe");
  });

  it("does not render hidden fields", async () => {
    const resolution: IntentResolution = {
      ...mockResolution,
      hiddenFields: new Set<string>(["email"]),
    };
    const engine = makeEngine({
      resolveIntent: vi.fn().mockResolvedValue(resolution),
    });
    render(
      <TanStackConstrueForm engine={engine} prompt="I need to file a claim" />
    );
    await waitFor(() => screen.getByTestId("tanstack-construe-form"));
    expect(screen.queryByLabelText("Email")).toBeNull();
  });

  it("renders error state when resolveIntent rejects", async () => {
    const engine = makeEngine({
      resolveIntent: vi
        .fn()
        .mockRejectedValue(new Error("Provider unavailable")),
    });
    render(
      <TanStackConstrueForm engine={engine} prompt="I need to file a claim" />
    );
    await waitFor(() => screen.getByTestId("tanstack-construe-form-error"));
  });

  it("calls onSubmit with form values when the form is submitted", async () => {
    const onSubmit = vi.fn().mockResolvedValue(undefined);
    const engine = makeEngine();
    render(
      <TanStackConstrueForm
        engine={engine}
        onSubmit={onSubmit}
        prompt="I need to file a claim"
      />
    );
    await waitFor(() => screen.getByTestId("tanstack-construe-form"));
    await act(async () => {
      screen.getByRole("button", { name: "Submit" }).click();
    });
    await waitFor(() => expect(onSubmit).toHaveBeenCalledOnce());
  });
});
