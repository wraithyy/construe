import type { ConstrueFormEngine } from "@construe/engine";
import type { IntentResolution, StandardSchemaV1 } from "@construe/shared";
import {
  act,
  render,
  renderHook,
  screen,
  waitFor,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { ConstrueForm } from "../construe-form.js";
import type { FormModel } from "../types.js";
import { useConstrueForm } from "../use-construe-form.js";

// Minimal Standard Schema: "email" must contain "@" when present.
const schema: StandardSchemaV1 = {
  "~standard": {
    validate: (value) => {
      const v = value as Record<string, unknown>;
      if (
        typeof v.email === "string" &&
        v.email !== "" &&
        !v.email.includes("@")
      ) {
        return { issues: [{ message: "Invalid email", path: ["email"] }] };
      }
      return { value };
    },
    vendor: "test",
    version: 1,
  },
};

const model: FormModel = {
  description: "d",
  fields: [
    { id: "kind", label: "Kind", type: "text" },
    { id: "plate", label: "Plate", type: "text" },
    { id: "email", label: "Email", type: "text" },
  ],
  id: "m",
  label: "M",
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
  schema,
  useCases: [],
};

const resolution = (values: Record<string, unknown>): IntentResolution => ({
  confidence: 1,
  fieldRelevance: {},
  hiddenFields: new Set(),
  modelId: "m",
  requiredFields: new Set(),
  values,
});

function makeEngine(
  resolveIntent: ConstrueFormEngine["resolveIntent"]
): ConstrueFormEngine {
  return {
    config: { models: [], provider: { generateStructured: vi.fn() } },
    getComponents: vi.fn().mockReturnValue({}),
    getModels: vi.fn().mockReturnValue([model]),
    resolveIntent,
  };
}

describe("ConstrueForm live rules", () => {
  it("re-evaluates hide and require rules when a value changes", async () => {
    const user = userEvent.setup();
    const engine = makeEngine(
      vi.fn().mockResolvedValue(resolution({ kind: "x" }))
    );
    render(<ConstrueForm engine={engine} prompt="p" />);
    await screen.findByTestId("construe-form");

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
});

describe("ConstrueForm submit validation", () => {
  it("blocks submit on missing required and schema errors, with alert messages", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    const engine = makeEngine(
      vi.fn().mockResolvedValue(resolution({ kind: "car" }))
    );
    render(<ConstrueForm engine={engine} onSubmit={onSubmit} prompt="p" />);
    await screen.findByTestId("construe-form");

    await user.click(screen.getByRole("button", { name: "Submit" }));
    const alert = await screen.findByTestId("error-email");
    expect(alert.getAttribute("role")).toBe("alert");
    expect(alert.textContent).toBe("Email is required");
    const email = screen.getByLabelText("Email");
    expect(email.getAttribute("aria-invalid")).toBe("true");
    expect(email.getAttribute("aria-describedby")).toBe(alert.id);
    expect(onSubmit).not.toHaveBeenCalled();

    await user.type(email, "nope");
    expect(screen.queryByTestId("error-email")).toBeNull();
    await user.click(screen.getByRole("button", { name: "Submit" }));
    expect((await screen.findByTestId("error-email")).textContent).toBe(
      "Invalid email"
    );
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("clears previous errors on reset and on a new resolve (F4)", async () => {
    const engine = makeEngine(
      vi.fn().mockResolvedValue(resolution({ kind: "car" }))
    );
    const { result } = renderHook(() => useConstrueForm(engine));
    await act(async () => {
      await result.current.resolve("p");
    });
    await act(async () => {
      await result.current.submit();
    });
    expect(result.current.fieldErrors.email).toBe("Email is required");
    act(() => result.current.reset());
    expect(result.current.fieldErrors).toEqual({});

    await act(async () => {
      await result.current.resolve("p");
    });
    await act(async () => {
      await result.current.submit();
    });
    expect(result.current.fieldErrors.email).toBe("Email is required");
    const pending = result.current.resolve("p");
    await act(async () => {
      await pending;
    });
    expect(result.current.fieldErrors).toEqual({});
  });

  it("strips hidden values and does not require hidden fields", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    const engine = makeEngine(
      vi.fn().mockResolvedValue(resolution({ kind: "none", plate: "ABC" }))
    );
    render(<ConstrueForm engine={engine} onSubmit={onSubmit} prompt="p" />);
    await screen.findByTestId("construe-form");
    await user.click(screen.getByRole("button", { name: "Submit" }));
    await waitFor(() => expect(onSubmit).toHaveBeenCalledOnce());
    expect(onSubmit).toHaveBeenCalledWith({ kind: "none" });
  });

  it("shows a generic alert and calls onSubmitError when onSubmit rejects", async () => {
    const user = userEvent.setup();
    const boom = new Error("secret internals");
    const onSubmitError = vi.fn();
    const engine = makeEngine(
      vi.fn().mockResolvedValue(resolution({ kind: "x" }))
    );
    render(
      <ConstrueForm
        engine={engine}
        labels={{ submitFailed: "Nope" }}
        onSubmit={() => Promise.reject(boom)}
        onSubmitError={onSubmitError}
        prompt="p"
      />
    );
    await screen.findByTestId("construe-form");
    await user.click(screen.getByRole("button", { name: "Submit" }));
    expect((await screen.findByTestId("form-submit-error")).textContent).toBe(
      "Nope"
    );
    expect(onSubmitError).toHaveBeenCalledWith(boom);
  });
});

describe("accessibility and labels", () => {
  it("uses unique ids across two forms and announces loading/error", async () => {
    const engine = makeEngine(vi.fn().mockResolvedValue(resolution({})));
    render(
      <>
        <ConstrueForm engine={engine} prompt="a" />
        <ConstrueForm engine={engine} prompt="b" />
      </>
    );
    const forms = await screen.findAllByTestId("construe-form");
    expect(forms).toHaveLength(2);
    const ids = screen.getAllByLabelText("Kind").map((el) => el.id);
    expect(new Set(ids).size).toBe(2);
  });

  it("marks loading as a busy status and error as alert, with overridable text", async () => {
    let rejectIt: (e: Error) => void = () => undefined;
    const engine = makeEngine(
      vi.fn().mockReturnValue(
        new Promise((_, rej) => {
          rejectIt = rej;
        })
      )
    );
    render(
      <ConstrueForm engine={engine} labels={{ loading: "Moment" }} prompt="p" />
    );
    const status = screen.getByRole("status");
    expect(status.getAttribute("aria-busy")).toBe("true");
    expect(status.textContent).toBe("Moment");
    await act(async () => rejectIt(new Error("down")));
    expect(screen.getByRole("alert").textContent).toBe("down");
  });
});

describe("useConstrueForm cancellation", () => {
  it("ignores a stale response that settles after a newer one", async () => {
    const pending: Array<(r: IntentResolution) => void> = [];
    const signals: AbortSignal[] = [];
    const engine = makeEngine(
      vi.fn().mockImplementation((_p: string, o?: { signal?: AbortSignal }) => {
        if (o?.signal) {
          signals.push(o.signal);
        }
        return new Promise<IntentResolution>((res) => pending.push(res));
      })
    );
    const { result } = renderHook(() => useConstrueForm(engine));
    act(() => {
      result.current.resolve("first").catch(() => undefined);
    });
    act(() => {
      result.current.resolve("second").catch(() => undefined);
    });
    expect(signals[0]?.aborted).toBe(true);
    expect(signals[1]?.aborted).toBe(false);

    await act(async () => pending[1]?.(resolution({ kind: "new" })));
    await act(async () => pending[0]?.(resolution({ kind: "old" })));
    expect(result.current.values).toEqual({ kind: "new" });
    expect(result.current.status).toBe("resolved");
  });

  it("aborts the in-flight request on unmount", () => {
    const signals: AbortSignal[] = [];
    const engine = makeEngine(
      vi.fn().mockImplementation((_p: string, o?: { signal?: AbortSignal }) => {
        if (o?.signal) {
          signals.push(o.signal);
        }
        return new Promise<IntentResolution>(() => undefined);
      })
    );
    const { result, unmount } = renderHook(() => useConstrueForm(engine));
    act(() => {
      result.current.resolve("p").catch(() => undefined);
    });
    unmount();
    expect(signals[0]?.aborted).toBe(true);
  });
});
