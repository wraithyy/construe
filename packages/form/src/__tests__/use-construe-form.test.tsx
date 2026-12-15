import type { ConstrueFormEngine } from "@construe/engine";
import type { IntentResolution } from "@construe/shared";
import { act, renderHook } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { useConstrueForm } from "../use-construe-form.js";

const mockResolution: IntentResolution = {
  confidence: 0.9,
  fieldRelevance: { name: 0.9 },
  hiddenFields: new Set<string>(),
  modelId: "test",
  requiredFields: new Set<string>(["name"]),
  values: { name: "Alice" },
};

function makeEngine(
  overrides?: Partial<ConstrueFormEngine>
): ConstrueFormEngine {
  return {
    config: {
      models: [],
      provider: { generateStructured: vi.fn() },
    },
    // Seeding keeps declared fields only, so the model must declare "name".
    getModels: vi.fn().mockReturnValue([
      {
        description: "d",
        fields: [{ id: "name", label: "Name", type: "text" }],
        id: "test",
        label: "T",
        rules: [],
        useCases: [],
      },
    ]),
    getComponents: vi.fn().mockReturnValue({}),
    resolveIntent: vi.fn().mockResolvedValue(mockResolution),
    ...overrides,
  };
}

describe("useConstrueForm", () => {
  it("forwards context to the engine and seeds only declared fields", async () => {
    const engine = makeEngine({
      resolveIntent: vi.fn().mockResolvedValue({
        ...mockResolution,
        values: { name: "A", evil: 1 },
      }),
    });
    const { result } = renderHook(() => useConstrueForm(engine));
    await act(async () => {
      await result.current.resolve("p", { context: { locale: "cs" } });
    });
    expect(engine.resolveIntent).toHaveBeenCalledWith(
      "p",
      expect.objectContaining({ context: { locale: "cs" } })
    );
    expect(result.current.values).toEqual({ name: "A" });
  });

  it("starts idle", () => {
    const { result } = renderHook(() => useConstrueForm(makeEngine()));
    expect(result.current.status).toBe("idle");
    expect(result.current.resolution).toBeNull();
    expect(result.current.error).toBeNull();
  });

  it("goes loading then resolved", async () => {
    const engine = makeEngine();
    const { result } = renderHook(() => useConstrueForm(engine));

    await act(async () => {
      await result.current.resolve("test prompt");
    });

    expect(result.current.status).toBe("resolved");
    expect(result.current.resolution).toEqual(mockResolution);
    expect(result.current.values).toEqual({ name: "Alice" });
  });

  it("sets error on failure", async () => {
    const engine = makeEngine({
      resolveIntent: vi.fn().mockRejectedValue(new Error("AI failed")),
    });
    const { result } = renderHook(() => useConstrueForm(engine));

    await act(async () => {
      await result.current.resolve("prompt");
    });

    expect(result.current.status).toBe("error");
    expect(result.current.error).toBe("AI failed");
  });

  it("updateValue merges into values", async () => {
    const engine = makeEngine();
    const { result } = renderHook(() => useConstrueForm(engine));

    await act(async () => {
      await result.current.resolve("prompt");
    });

    act(() => {
      result.current.updateValue("name", "Bob");
    });

    expect(result.current.values.name).toBe("Bob");
  });

  it("reset returns to idle", async () => {
    const engine = makeEngine();
    const { result } = renderHook(() => useConstrueForm(engine));

    await act(async () => {
      await result.current.resolve("prompt");
    });

    act(() => {
      result.current.reset();
    });

    expect(result.current.status).toBe("idle");
    expect(result.current.resolution).toBeNull();
  });

  describe("refine", () => {
    const models = [
      {
        description: "d",
        fields: [
          { id: "name", label: "Name", type: "text" },
          { id: "day", label: "Day", type: "text" },
        ],
        id: "test",
        label: "T",
        rules: [],
        useCases: [],
      },
      {
        description: "d",
        fields: [{ id: "topic", label: "Topic", type: "text" }],
        id: "other",
        label: "O",
        rules: [],
        useCases: [],
      },
    ];
    const first: IntentResolution = {
      ...mockResolution,
      values: { day: "Thursday", name: "Alice" },
    };
    const engineFor = (...next: IntentResolution[]) => {
      const resolveIntent = vi.fn().mockResolvedValueOnce(first);
      for (const r of next) {
        resolveIntent.mockResolvedValueOnce(r);
      }
      return makeEngine({
        getModels: vi.fn().mockReturnValue(models),
        resolveIntent,
      });
    };

    it("keeps untouched fields and sends the current state as context", async () => {
      const engine = engineFor({ ...first, values: { day: "Friday" } });
      const { result } = renderHook(() => useConstrueForm(engine));
      await act(async () => {
        await result.current.resolve("book");
      });
      act(() => result.current.updateValue("name", "Bob"));
      await act(async () => {
        await result.current.refine("make it Friday", {
          context: { locale: "cs" },
        });
      });
      expect(result.current.values).toEqual({ day: "Friday", name: "Bob" });
      expect(result.current.resolution?.values).toEqual({
        day: "Friday",
        name: "Bob",
      });
      expect(engine.resolveIntent).toHaveBeenLastCalledWith(
        "make it Friday",
        expect.objectContaining({
          context: {
            currentModelId: "test",
            currentValues: { day: "Thursday", name: "Bob" },
            locale: "cs",
          },
        })
      );
    });

    it("replaces the values when the model changes", async () => {
      const engine = engineFor({
        ...first,
        modelId: "other",
        values: { topic: "x" },
      });
      const { result } = renderHook(() => useConstrueForm(engine));
      await act(async () => {
        await result.current.resolve("book");
      });
      await act(async () => {
        await result.current.refine("something else");
      });
      expect(result.current.values).toEqual({ topic: "x" });
    });

    it("behaves like resolve when nothing is resolved", async () => {
      const engine = engineFor();
      const { result } = renderHook(() => useConstrueForm(engine));
      await act(async () => {
        await result.current.refine("book");
      });
      expect(engine.resolveIntent).toHaveBeenCalledWith("book", {
        signal: expect.any(AbortSignal),
      });
      expect(result.current.values).toEqual({ day: "Thursday", name: "Alice" });
    });

    it("ignores a stale refine response", async () => {
      let release: (r: IntentResolution) => void = () => undefined;
      const slow = new Promise<IntentResolution>((r) => {
        release = r;
      });
      const engine = engineFor();
      const { result } = renderHook(() => useConstrueForm(engine));
      await act(async () => {
        await result.current.resolve("book");
      });
      vi.mocked(engine.resolveIntent)
        .mockReturnValueOnce(slow)
        .mockResolvedValueOnce({ ...first, values: { day: "Sunday" } });
      let stale: Promise<void> = Promise.resolve();
      act(() => {
        stale = result.current.refine("slow");
      });
      await act(async () => {
        await result.current.refine("fast");
      });
      await act(async () => {
        release({ ...first, values: { day: "Monday" } });
        await stale;
      });
      expect(result.current.values.day).toBe("Sunday");
    });
  });
});
