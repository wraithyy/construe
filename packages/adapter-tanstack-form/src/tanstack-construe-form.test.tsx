import type { ConstrueFormEngine } from "@construe/engine";
import type { FormModel } from "@construe/form";
import type { IntentResolution, StandardSchemaV1 } from "@construe/shared";
import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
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

  it("does not render fields hidden by a rule", async () => {
    // Visibility is derived live from model.rules, not from the frozen resolution snapshot.
    const hidingModel: FormModel = {
      ...mockModel,
      rules: [
        {
          then: { effect: "hide", target: "email" },
          when: { field: "name", value: "John Doe" },
        },
      ],
    };
    const engine = makeEngine({
      getModels: vi.fn().mockReturnValue([hidingModel]),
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

describe("TanStackConstrueForm live rules, validation and a11y", () => {
  const liveModel: FormModel = {
    ...mockModel,
    fields: [
      { id: "kind", label: "Kind", type: "text" },
      { id: "plate", label: "Plate", type: "text" },
      { id: "email", label: "Email", type: "text" },
    ],
    rules: [
      {
        then: { effect: "hide", target: "plate" },
        when: { field: "kind", value: "none" },
      },
      {
        then: { effect: "require", target: "email" },
        when: { field: "kind", value: "car" },
      },
    ],
  };
  const liveEngine = (values: Record<string, unknown>) =>
    makeEngine({
      getModels: vi.fn().mockReturnValue([liveModel]),
      resolveIntent: vi.fn().mockResolvedValue({
        ...mockResolution,
        requiredFields: new Set<string>(),
        values,
      }),
    });

  it("toggles visibility and required state when a value changes", async () => {
    const user = userEvent.setup();
    render(
      <TanStackConstrueForm engine={liveEngine({ kind: "x" })} prompt="p" />
    );
    await waitFor(() => screen.getByTestId("tanstack-construe-form"));
    expect(screen.getByLabelText("Plate")).toBeTruthy();
    expect(
      screen.getByLabelText("Email").getAttribute("aria-required")
    ).toBeNull();

    await user.clear(screen.getByLabelText("Kind"));
    await user.type(screen.getByLabelText("Kind"), "none");
    expect(screen.queryByLabelText("Plate")).toBeNull();

    await user.clear(screen.getByLabelText("Kind"));
    await user.type(screen.getByLabelText("Kind"), "car");
    expect(screen.getByLabelText("Plate")).toBeTruthy();
    expect(screen.getByLabelText("Email").getAttribute("aria-required")).toBe(
      "true"
    );
  });

  it("blocks submit on a dynamically required field and exposes an accessible error", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    render(
      <TanStackConstrueForm
        engine={liveEngine({ kind: "car" })}
        onSubmit={onSubmit}
        prompt="p"
      />
    );
    await waitFor(() => screen.getByTestId("tanstack-construe-form"));
    await user.click(screen.getByRole("button", { name: "Submit" }));
    const alert = await screen.findByTestId("error-email");
    expect(alert.getAttribute("role")).toBe("alert");
    expect(alert.textContent).toBe("Email is required");
    const email = screen.getByLabelText("Email");
    expect(email.getAttribute("aria-invalid")).toBe("true");
    expect(email.getAttribute("aria-describedby")).toBe(alert.id);
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("strips hidden values from the submitted payload", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    render(
      <TanStackConstrueForm
        engine={liveEngine({ kind: "none", plate: "ABC" })}
        onSubmit={onSubmit}
        prompt="p"
      />
    );
    await waitFor(() => screen.getByTestId("tanstack-construe-form"));
    await user.click(screen.getByRole("button", { name: "Submit" }));
    await waitFor(() => expect(onSubmit).toHaveBeenCalledOnce());
    const submitted = onSubmit.mock.calls[0]?.[0] as Record<string, unknown>;
    expect(submitted.kind).toBe("none");
    expect(submitted).not.toHaveProperty("plate");
  });

  it("shows a generic alert when onSubmit rejects, with overridable labels", async () => {
    const user = userEvent.setup();
    render(
      <TanStackConstrueForm
        engine={liveEngine({ kind: "x" })}
        labels={{ loading: "Wait", submitFailed: "Nope" }}
        onSubmit={() => Promise.reject(new Error("internal"))}
        prompt="p"
      />
    );
    expect(screen.getByRole("status").textContent).toBe("Wait");
    await waitFor(() => screen.getByTestId("tanstack-construe-form"));
    await user.click(screen.getByRole("button", { name: "Submit" }));
    expect((await screen.findByTestId("form-submit-error")).textContent).toBe(
      "Nope"
    );
  });

  it("gives two forms on one page distinct control ids", async () => {
    const engine = liveEngine({ kind: "x" });
    render(
      <>
        <TanStackConstrueForm engine={engine} prompt="a" />
        <TanStackConstrueForm engine={engine} prompt="b" />
      </>
    );
    await waitFor(() =>
      expect(screen.getAllByLabelText("Kind")).toHaveLength(2)
    );
    const ids = screen.getAllByLabelText("Kind").map((el) => el.id);
    expect(new Set(ids).size).toBe(2);
  });
});

describe("TanStackConstrueForm number input, payload and form errors", () => {
  const numModel: FormModel = {
    ...mockModel,
    fields: [
      { id: "amount", label: "Amount", type: "number" },
      { id: "name", label: "Name", type: "text" },
    ],
    rules: [],
  };
  const engineWith = (model: FormModel, values: Record<string, unknown>) =>
    makeEngine({
      getModels: vi.fn().mockReturnValue([model]),
      resolveIntent: vi.fn().mockResolvedValue({
        ...mockResolution,
        requiredFields: new Set<string>(),
        values,
      }),
    });

  it("submits no value for a cleared optional number, never 0 (F1)", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    render(
      <TanStackConstrueForm
        engine={engineWith(numModel, { amount: 5, name: "n" })}
        onSubmit={onSubmit}
        prompt="p"
      />
    );
    await waitFor(() => screen.getByTestId("tanstack-construe-form"));
    await user.clear(screen.getByLabelText("Amount"));
    await user.click(screen.getByRole("button", { name: "Submit" }));
    await waitFor(() => expect(onSubmit).toHaveBeenCalledOnce());
    expect(onSubmit.mock.calls[0]?.[0]).toEqual({ name: "n" });
  });

  it("blocks submit when a required number is cleared (F1)", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    const required: FormModel = {
      ...numModel,
      fields: [
        { id: "amount", label: "Amount", required: true, type: "number" },
      ],
    };
    render(
      <TanStackConstrueForm
        engine={makeEngine({
          getModels: vi.fn().mockReturnValue([required]),
          resolveIntent: vi.fn().mockResolvedValue({
            ...mockResolution,
            requiredFields: new Set<string>(["amount"]),
            values: { amount: 5 },
          }),
        })}
        onSubmit={onSubmit}
        prompt="p"
      />
    );
    await waitFor(() => screen.getByTestId("tanstack-construe-form"));
    await user.clear(screen.getByLabelText("Amount"));
    await user.click(screen.getByRole("button", { name: "Submit" }));
    await screen.findByText("Amount is required");
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("drops undeclared keys from the payload (F5)", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    render(
      <TanStackConstrueForm
        engine={engineWith(numModel, { evil: 1, name: "n" })}
        onSubmit={onSubmit}
        prompt="p"
      />
    );
    await waitFor(() => screen.getByTestId("tanstack-construe-form"));
    await user.click(screen.getByRole("button", { name: "Submit" }));
    await waitFor(() => expect(onSubmit).toHaveBeenCalledOnce());
    expect(onSubmit.mock.calls[0]?.[0]).toEqual({ name: "n" });
  });

  it("renders a schema issue on an undeclared key as a form error (F2)", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    const schema: StandardSchemaV1 = {
      "~standard": {
        validate: () => ({
          issues: [{ message: "Totals differ", path: ["total"] }],
        }),
        vendor: "test",
        version: 1,
      },
    };
    render(
      <TanStackConstrueForm
        engine={engineWith({ ...numModel, schema }, { name: "n" })}
        onSubmit={onSubmit}
        prompt="p"
      />
    );
    await waitFor(() => screen.getByTestId("tanstack-construe-form"));
    await user.click(screen.getByRole("button", { name: "Submit" }));
    expect(
      (await screen.findByTestId("form-validation-error")).textContent
    ).toBe("Totals differ");
    expect(onSubmit).not.toHaveBeenCalled();
  });
});

describe("TanStackConstrueForm intent input and refine", () => {
  it("resolves typed text, then refines keeping edited and untouched values", async () => {
    const resolveIntent = vi
      .fn()
      .mockResolvedValueOnce(mockResolution)
      .mockResolvedValueOnce({
        ...mockResolution,
        values: { description: "water damage" },
      });
    const engine = makeEngine({ resolveIntent });
    render(<TanStackConstrueForm engine={engine} />);
    const input = screen.getByLabelText("Describe what you need");
    await userEvent.type(input, "file a claim{Enter}");
    await screen.findByTestId("tanstack-construe-form");

    const email = screen.getByLabelText("Email") as HTMLInputElement;
    await userEvent.clear(email);
    await userEvent.type(email, "new@example.com");

    await userEvent.type(
      screen.getByLabelText("Describe what you need"),
      "it was water damage{Enter}"
    );
    await waitFor(() => {
      expect(
        (screen.getByLabelText("Description") as HTMLTextAreaElement).value
      ).toBe("water damage");
    });
    expect((screen.getByLabelText("Email") as HTMLInputElement).value).toBe(
      "new@example.com"
    );
    expect((screen.getByLabelText("Full Name") as HTMLInputElement).value).toBe(
      mockResolution.values.name
    );
    expect(resolveIntent.mock.calls[1]?.[1]).toMatchObject({
      context: {
        currentModelId: "claim",
        currentValues: { email: "new@example.com" },
      },
    });
  });

  it("renders no input in controlled mode", () => {
    render(<TanStackConstrueForm engine={makeEngine()} prompt="" />);
    expect(screen.queryByRole("textbox")).toBeNull();
  });
});

describe("TanStackConstrueForm hintExtra", () => {
  const withExtras = (extras: Record<string, string>) =>
    makeEngine({
      resolveIntent: vi.fn().mockResolvedValue({ ...mockResolution, extras }),
    });

  it("shows the chosen extra as a hint", async () => {
    const engine = withExtras({ hint: "I prefilled the date." });
    render(
      <TanStackConstrueForm engine={engine} hintExtra="hint" prompt="go" />
    );
    const hint = await screen.findByTestId("construe-hint");
    expect(hint.textContent).toBe("I prefilled the date.");
  });

  it("renders no hint when hintExtra is not set", async () => {
    const engine = withExtras({ hint: "I prefilled the date." });
    render(<TanStackConstrueForm engine={engine} prompt="go" />);
    await screen.findByTestId("tanstack-construe-form");
    expect(screen.queryByTestId("construe-hint")).toBeNull();
  });

  it("renders no hint when the resolution lacks the extra", async () => {
    const engine = withExtras({ other: "text" });
    render(
      <TanStackConstrueForm engine={engine} hintExtra="hint" prompt="go" />
    );
    await screen.findByTestId("tanstack-construe-form");
    expect(screen.queryByTestId("construe-hint")).toBeNull();
  });

  it("ignores prototype members such as constructor", async () => {
    const engine = withExtras({});
    render(
      <TanStackConstrueForm
        engine={engine}
        hintExtra="constructor"
        prompt="go"
      />
    );
    await screen.findByTestId("tanstack-construe-form");
    expect(screen.queryByTestId("construe-hint")).toBeNull();
  });

  it("renders markup in the hint as literal text", async () => {
    const engine = withExtras({ hint: "<b>x</b>" });
    render(
      <TanStackConstrueForm engine={engine} hintExtra="hint" prompt="go" />
    );
    const hint = await screen.findByTestId("construe-hint");
    expect(hint.textContent).toBe("<b>x</b>");
    expect(hint.querySelector("b")).toBeNull();
  });
});

describe("TanStackConstrueForm suggest", () => {
  const suggestion = {
    modelId: "claim",
    confidence: 0.9,
    missingFields: ["email"],
  };

  it("shows a live suggestion after a typing pause", async () => {
    const suggest = { suggest: vi.fn().mockResolvedValue(suggestion) };
    render(<TanStackConstrueForm engine={makeEngine()} suggest={suggest} />);
    await userEvent.type(screen.getByRole("textbox"), "I want to file a claim");
    await waitFor(() =>
      expect(screen.getByTestId("construe-suggestion").textContent).toBe(
        "Looks like: Claim Consider adding: Email"
      )
    );
    expect(suggest.suggest).toHaveBeenCalledWith(
      "I want to file a claim",
      expect.objectContaining({ signal: expect.any(AbortSignal) })
    );
  });

  it("makes no request in controlled mode", async () => {
    const suggest = { suggest: vi.fn().mockResolvedValue(suggestion) };
    render(
      <TanStackConstrueForm
        engine={makeEngine()}
        prompt="go"
        suggest={suggest}
      />
    );
    await act(() => new Promise((r) => setTimeout(r, 600)));
    expect(suggest.suggest).not.toHaveBeenCalled();
  });
});
