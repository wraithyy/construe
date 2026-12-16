import type { ConstrueFormEngine } from "@construe/engine";
import { when } from "@construe/engine";
import type { IntentResolution, IntentSuggestion } from "@construe/shared";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createFormController } from "./create-form-controller.js";
import type { FormModel } from "./types.js";

const claim: FormModel = {
  id: "claim",
  label: "Claim",
  description: "Insurance claim",
  useCases: ["claim"],
  fields: [
    { id: "name", label: "Full name", type: "text", required: true },
    { id: "hasCar", label: "Has a car", type: "boolean" },
    { id: "plate", label: "Plate", type: "text" },
  ],
  rules: [when("hasCar", false).hide("plate")],
};

const contact: FormModel = {
  id: "contact",
  label: "Contact",
  description: "Contact form",
  useCases: ["contact"],
  fields: [{ id: "email", label: "Email", type: "email" }],
  rules: [],
};

function resolution(over: Partial<IntentResolution> = {}): IntentResolution {
  return {
    modelId: "claim",
    values: { name: "Jane", hasCar: true, plate: "1AB", stray: "x" },
    fieldRelevance: {},
    confidence: 0.9,
    hiddenFields: new Set(),
    requiredFields: new Set(),
    ...over,
  };
}

function makeEngine(resolveIntent = vi.fn()): ConstrueFormEngine & {
  resolveIntent: ReturnType<typeof vi.fn>;
} {
  resolveIntent.mockResolvedValue(resolution());
  return {
    config: { models: [claim, contact] },
    getComponents: () => ({}),
    getModels: () => [claim, contact],
    resolveIntent,
  };
}

describe("createFormController: resolve", () => {
  it("starts idle with an empty form", () => {
    const state = createFormController(makeEngine()).getState();
    expect(state.status).toBe("idle");
    expect(state.model).toBeNull();
    expect(state.visibleFields).toEqual([]);
  });

  it("goes loading then resolved and notifies with new snapshots", async () => {
    const form = createFormController(makeEngine());
    const seen: string[] = [];
    form.subscribe((s) => seen.push(s.status));
    const before = form.getState();
    await form.resolve("I crashed my car");
    const state = form.getState();
    expect(seen).toEqual(["loading", "resolved"]);
    expect(state).not.toBe(before);
    expect(state.model).toBe(claim);
    // Undeclared keys from the reply are dropped.
    expect(state.values).toEqual({ name: "Jane", hasCar: true, plate: "1AB" });
    expect(state.visibleFields.map((f) => f.id)).toEqual([
      "name",
      "hasCar",
      "plate",
    ]);
    expect(state.requiredFields.has("name")).toBe(true);
  });

  it("reports a failed resolve as state, not as a rejection", async () => {
    const engine = makeEngine();
    engine.resolveIntent.mockRejectedValue(
      new Error("Upstream provider error")
    );
    const form = createFormController(engine);
    await expect(form.resolve("x")).resolves.toBeUndefined();
    expect(form.getState().status).toBe("error");
    expect(form.getState().error).toBe("Upstream provider error");
  });

  it("ignores a superseded reply and aborts its request", async () => {
    const engine = makeEngine();
    let releaseFirst: (r: IntentResolution) => void = () => undefined;
    engine.resolveIntent
      .mockReturnValueOnce(
        new Promise<IntentResolution>((r) => {
          releaseFirst = r;
        })
      )
      .mockResolvedValueOnce(
        resolution({ modelId: "contact", values: { email: "a@b.cz" } })
      );
    const form = createFormController(engine);
    const first = form.resolve("first");
    await form.resolve("second");
    releaseFirst(resolution());
    await first;
    expect(engine.resolveIntent.mock.calls[0]?.[1].signal.aborted).toBe(true);
    expect(form.getState().model).toBe(contact);
    expect(form.getState().values).toEqual({ email: "a@b.cz" });
  });

  it("refine sends the current form and merges same-model results", async () => {
    const engine = makeEngine();
    const form = createFormController(engine);
    await form.resolve("I crashed my car");
    form.updateValue("name", "Edited");
    engine.resolveIntent.mockResolvedValue(
      resolution({ values: { plate: "9ZZ" } })
    );
    await form.refine("the plate is 9ZZ", { context: { locale: "cs" } });
    expect(engine.resolveIntent.mock.calls[1]?.[1].context).toEqual({
      locale: "cs",
      currentModelId: "claim",
      currentValues: { name: "Edited", hasCar: true, plate: "1AB" },
    });
    expect(form.getState().values).toEqual({
      name: "Edited",
      hasCar: true,
      plate: "9ZZ",
    });
  });

  it("reset returns to the initial state", async () => {
    const form = createFormController(makeEngine());
    await form.resolve("x");
    form.reset();
    expect(form.getState().status).toBe("idle");
    expect(form.getState().values).toEqual({});
  });
});

describe("createFormController: live rules and submit", () => {
  it("re-evaluates rules when a value changes", async () => {
    const form = createFormController(makeEngine());
    await form.resolve("x");
    form.updateValue("hasCar", false);
    expect(form.getState().hiddenFields.has("plate")).toBe(true);
    expect(form.getState().visibleFields.map((f) => f.id)).toEqual([
      "name",
      "hasCar",
    ]);
    form.setValues({ hasCar: true, name: "Bob" });
    expect(form.getState().hiddenFields.has("plate")).toBe(false);
    expect(form.getState().values.name).toBe("Bob");
  });

  it("blocks submit on a missing required field and clears the error on demand", async () => {
    const onSubmit = vi.fn();
    const form = createFormController(makeEngine(), { onSubmit });
    await form.resolve("x");
    form.updateValue("name", "");
    await form.submit();
    expect(onSubmit).not.toHaveBeenCalled();
    expect(form.getState().fieldErrors).toEqual({
      name: "Full name is required",
    });
    form.clearFieldError("name");
    expect(form.getState().fieldErrors).toEqual({});
  });

  it("submits visible values only", async () => {
    const onSubmit = vi.fn();
    const form = createFormController(makeEngine(), { onSubmit });
    await form.resolve("x");
    form.updateValue("hasCar", false);
    await form.submit();
    expect(onSubmit).toHaveBeenCalledWith({ name: "Jane", hasCar: false });
    expect(form.getState().isSubmitting).toBe(false);
  });

  it("turns a rejected onSubmit into a generic submitError", async () => {
    const failure = new Error("db password is hunter2");
    const onSubmitError = vi.fn();
    const form = createFormController(makeEngine(), {
      labels: { submitFailed: "Nepodařilo se odeslat" },
      onSubmit: () => Promise.reject(failure),
      onSubmitError,
    });
    await form.resolve("x");
    await form.submit();
    expect(form.getState().submitError).toBe("Nepodařilo se odeslat");
    expect(onSubmitError).toHaveBeenCalledWith(failure);
  });

  it("does nothing on submit before a form is resolved", async () => {
    const onSubmit = vi.fn();
    const form = createFormController(makeEngine(), { onSubmit });
    await form.submit();
    expect(onSubmit).not.toHaveBeenCalled();
  });
});

describe("createFormController: suggestions", () => {
  const suggestion: IntentSuggestion = {
    modelId: "claim",
    confidence: 0.8,
    missingFields: ["plate"],
  };

  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("asks once per typing pause with the trimmed text", async () => {
    const suggest = vi.fn().mockResolvedValue(suggestion);
    const form = createFormController(makeEngine(), { suggest: { suggest } });
    form.setIntentText("I crashed");
    form.setIntentText("I crashed my");
    form.setIntentText("  I crashed my car  ");
    await vi.advanceTimersByTimeAsync(499);
    expect(suggest).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(suggest).toHaveBeenCalledTimes(1);
    expect(suggest.mock.calls[0]?.[0]).toBe("I crashed my car");
    expect(form.getState().suggestion).toEqual(suggestion);
  });

  it("skips short text and whitespace-only edits", async () => {
    const suggest = vi.fn().mockResolvedValue(suggestion);
    const form = createFormController(makeEngine(), { suggest: { suggest } });
    form.setIntentText("short");
    await vi.advanceTimersByTimeAsync(600);
    form.setIntentText("long enough text");
    await vi.advanceTimersByTimeAsync(600);
    form.setIntentText("long enough text   ");
    await vi.advanceTimersByTimeAsync(600);
    expect(suggest).toHaveBeenCalledTimes(1);
  });

  it("aborts the previous request and drops its stale reply", async () => {
    let releaseFirst: (s: IntentSuggestion) => void = () => undefined;
    const suggest = vi
      .fn()
      .mockReturnValueOnce(
        new Promise<IntentSuggestion>((r) => {
          releaseFirst = r;
        })
      )
      .mockResolvedValueOnce({ ...suggestion, modelId: "contact" });
    const form = createFormController(makeEngine(), { suggest: { suggest } });
    form.setIntentText("first long text");
    await vi.advanceTimersByTimeAsync(500);
    form.setIntentText("second long text");
    await vi.advanceTimersByTimeAsync(500);
    releaseFirst(suggestion);
    await vi.advanceTimersByTimeAsync(0);
    expect(suggest.mock.calls[0]?.[1].signal.aborted).toBe(true);
    expect(form.getState().suggestion?.modelId).toBe("contact");
  });

  it("stays silent when the suggester fails", async () => {
    const suggest = vi.fn().mockRejectedValue(new Error("down"));
    const form = createFormController(makeEngine(), { suggest: { suggest } });
    form.setIntentText("long enough text");
    await vi.advanceTimersByTimeAsync(600);
    expect(form.getState().suggestion).toBeNull();
    expect(form.getState().status).toBe("idle");
  });

  it("does not ask about text that was just submitted", async () => {
    const suggest = vi.fn().mockResolvedValue(suggestion);
    const form = createFormController(makeEngine(), { suggest: { suggest } });
    form.setIntentText("I crashed my car");
    const resolving = form.resolve("I crashed my car");
    await vi.advanceTimersByTimeAsync(600);
    await resolving;
    expect(suggest).not.toHaveBeenCalled();
    form.setIntentText("I crashed my car near Brno");
    await vi.advanceTimersByTimeAsync(500);
    expect(suggest).toHaveBeenCalledTimes(1);
  });

  it("makes no request without a suggest engine", async () => {
    const form = createFormController(makeEngine());
    form.setIntentText("long enough text");
    await vi.advanceTimersByTimeAsync(600);
    expect(form.getState().suggestion).toBeNull();
  });
});

describe("createFormController: lifecycle", () => {
  it("unsubscribe and destroy stop notifications and abort work", async () => {
    const engine = makeEngine();
    engine.resolveIntent.mockReturnValue(new Promise(() => undefined));
    const form = createFormController(engine);
    const a = vi.fn();
    const b = vi.fn();
    const offA = form.subscribe(a);
    form.subscribe(b);
    offA();
    form.resolve("x").catch(() => undefined);
    expect(a).not.toHaveBeenCalled();
    expect(b).toHaveBeenCalledTimes(1);
    form.destroy();
    expect(engine.resolveIntent.mock.calls[0]?.[1].signal.aborted).toBe(true);
    form.updateValue("name", "after destroy");
    expect(b).toHaveBeenCalledTimes(1);
  });
});

describe("createFormController: hardening", () => {
  it("whitelists resolution.values and drops everything for an unknown model", async () => {
    const engine = makeEngine();
    const form = createFormController(engine);
    await form.resolve("x");
    expect(form.getState().resolution?.values).toEqual({
      name: "Jane",
      hasCar: true,
      plate: "1AB",
    });
    engine.resolveIntent.mockResolvedValue(
      resolution({ modelId: "ghost", values: { secret: 1 } })
    );
    await form.resolve("y");
    expect(form.getState().model).toBeNull();
    expect(form.getState().values).toEqual({});
    expect(form.getState().resolution?.values).toEqual({});
  });

  it("narrows host values to declared fields on refine", async () => {
    const engine = makeEngine();
    const form = createFormController(engine, {
      getCurrentValues: () => ({ name: "Host", internalNote: "leak" }),
    });
    await form.resolve("x");
    await form.refine("more");
    expect(
      engine.resolveIntent.mock.calls[1]?.[1].context.currentValues
    ).toEqual({ name: "Host" });
  });

  it("caps the resolve error text", async () => {
    const engine = makeEngine();
    engine.resolveIntent.mockRejectedValue(new Error("e".repeat(5000)));
    const form = createFormController(engine);
    await form.resolve("x");
    expect(form.getState().error).toHaveLength(200);
  });

  it("isolates a throwing listener from the form and from other listeners", async () => {
    const form = createFormController(makeEngine());
    const healthy = vi.fn();
    const thrown: unknown[] = [];
    const onError = (reason: unknown) => thrown.push(reason);
    process.on("uncaughtException", onError);
    form.subscribe(() => {
      throw new Error("broken subscriber");
    });
    form.subscribe(healthy);
    await form.resolve("x");
    await new Promise((r) => setTimeout(r, 0));
    process.off("uncaughtException", onError);
    expect(form.getState().status).toBe("resolved");
    expect(healthy).toHaveBeenCalledTimes(2);
    expect(thrown.length).toBeGreaterThan(0);
  });

  it("keeps rule results identical while model and values are unchanged", async () => {
    const form = createFormController(makeEngine());
    await form.resolve("x");
    const before = form.getState();
    form.clearFieldError("nope");
    await form.submit();
    const after = form.getState();
    expect(after).not.toBe(before);
    expect(after.hiddenFields).toBe(before.hiddenFields);
    expect(after.requiredFields).toBe(before.requiredFields);
    expect(after.visibleFields).toBe(before.visibleFields);
  });

  it("stays silent on writes that change nothing", async () => {
    const form = createFormController(makeEngine());
    await form.resolve("x");
    const listener = vi.fn();
    form.subscribe(listener);
    form.updateValue("name", "Jane");
    form.setValues({ name: "Jane", hasCar: true });
    expect(listener).not.toHaveBeenCalled();
    form.setValues({ name: "Jane", plate: "2CD" });
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it("ignores a submit that finishes after reset", async () => {
    let fail: (e: Error) => void = () => undefined;
    const form = createFormController(makeEngine(), {
      onSubmit: () =>
        new Promise<void>((_resolve, reject) => {
          fail = reject;
        }),
    });
    await form.resolve("x");
    const submitting = form.submit();
    await vi.waitFor(() => expect(form.getState().isSubmitting).toBe(true));
    form.reset();
    fail(new Error("late"));
    await submitting;
    expect(form.getState().submitError).toBeNull();
    expect(form.getState().isSubmitting).toBe(false);
    // The controller accepts a new submit after the reset.
    await form.resolve("x");
    form.updateValue("name", "");
    await form.submit();
    expect(form.getState().fieldErrors.name).toBeDefined();
  });

  it("does not reject when onSubmitError throws, and does nothing after destroy", async () => {
    const onSubmit = vi.fn().mockRejectedValue(new Error("down"));
    const form = createFormController(makeEngine(), {
      onSubmit,
      onSubmitError: () => {
        throw new Error("handler bug");
      },
    });
    await form.resolve("x");
    await expect(form.submit()).resolves.toBeUndefined();
    form.destroy();
    await form.submit();
    expect(onSubmit).toHaveBeenCalledTimes(1);
  });
});

describe("createFormController: suggestion edge cases", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("cancels the pending request when the text returns to what was submitted", async () => {
    const suggest = vi.fn().mockResolvedValue({
      modelId: "claim",
      confidence: 0.8,
      missingFields: [],
    });
    const form = createFormController(makeEngine(), { suggest: { suggest } });
    await form.resolve("original prompt text");
    form.setIntentText("original prompt text!");
    form.setIntentText("original prompt text");
    await vi.advanceTimersByTimeAsync(600);
    expect(suggest).not.toHaveBeenCalled();
  });

  it("swallows a suggester that throws synchronously", async () => {
    const suggest = vi.fn(() => {
      throw new Error("boom");
    });
    const form = createFormController(makeEngine(), { suggest: { suggest } });
    form.setIntentText("long enough text");
    await vi.advanceTimersByTimeAsync(600);
    expect(suggest).toHaveBeenCalledTimes(1);
    expect(form.getState().suggestion).toBeNull();
  });
});
