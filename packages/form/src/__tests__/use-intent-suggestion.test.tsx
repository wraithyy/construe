import type { ConstrueSuggestEngine, IntentSuggestion } from "@construe/shared";
import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useIntentSuggestion } from "../use-intent-suggestion.js";

const suggestion: IntentSuggestion = {
  confidence: 0.8,
  missingFields: ["date"],
  modelId: "trip",
};

function makeEngine(suggest = vi.fn().mockResolvedValue(suggestion)) {
  const engine: ConstrueSuggestEngine = { suggest };
  return { engine, suggest };
}

const flush = () => act(() => vi.advanceTimersByTimeAsync(500));

describe("useIntentSuggestion", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("does not call before the debounce elapses", async () => {
    const { engine, suggest } = makeEngine();
    renderHook(() => useIntentSuggestion(engine, "book a flight to Prague"));
    await act(() => vi.advanceTimersByTimeAsync(499));
    expect(suggest).not.toHaveBeenCalled();
  });

  it("calls once per pause with the trimmed text", async () => {
    const { engine, suggest } = makeEngine();
    const { result } = renderHook(() =>
      useIntentSuggestion(engine, "  book a flight to Prague  ")
    );
    await flush();
    expect(suggest).toHaveBeenCalledTimes(1);
    expect(suggest).toHaveBeenCalledWith(
      "book a flight to Prague",
      expect.objectContaining({ signal: expect.any(AbortSignal) })
    );
    expect(result.current).toEqual({ pending: false, suggestion });
  });

  it("sends only the last text after fast typing", async () => {
    const { engine, suggest } = makeEngine();
    const { rerender } = renderHook(
      ({ text }) => useIntentSuggestion(engine, text),
      { initialProps: { text: "book a flight" } }
    );
    await act(() => vi.advanceTimersByTimeAsync(200));
    rerender({ text: "book a flight to" });
    await act(() => vi.advanceTimersByTimeAsync(200));
    rerender({ text: "book a flight to Prague" });
    await flush();
    expect(suggest).toHaveBeenCalledTimes(1);
    expect(suggest.mock.calls[0]?.[0]).toBe("book a flight to Prague");
  });

  it("aborts the in-flight call on new text and ignores the stale reply", async () => {
    const resolvers: Array<(s: IntentSuggestion) => void> = [];
    const suggest = vi.fn(
      () =>
        new Promise<IntentSuggestion>((resolve) => {
          resolvers.push(resolve);
        })
    );
    const { engine } = makeEngine(suggest);
    const { result, rerender } = renderHook(
      ({ text }) => useIntentSuggestion(engine, text),
      { initialProps: { text: "book a flight to Prague" } }
    );
    await flush();
    expect(result.current.pending).toBe(true);
    const firstSignal = (
      suggest.mock.calls[0] as unknown as [string, { signal: AbortSignal }]
    )[1].signal;

    rerender({ text: "book a flight to Brno" });
    expect(firstSignal.aborted).toBe(true);
    await flush();
    await act(async () => {
      resolvers[0]?.({ ...suggestion, modelId: "stale" });
      resolvers[1]?.({ ...suggestion, modelId: "fresh" });
    });
    expect(result.current.suggestion?.modelId).toBe("fresh");
    expect(result.current.pending).toBe(false);
  });

  it("keeps the previous suggestion while a newer request is pending", async () => {
    const { engine, suggest } = makeEngine();
    const { result, rerender } = renderHook(
      ({ text }) => useIntentSuggestion(engine, text),
      { initialProps: { text: "book a flight to Prague" } }
    );
    await flush();
    suggest.mockReturnValueOnce(new Promise(() => undefined));
    rerender({ text: "book a flight to Brno" });
    await flush();
    expect(result.current).toEqual({ pending: true, suggestion });
  });

  it("clears the suggestion below minLength without calling", async () => {
    const { engine, suggest } = makeEngine();
    const { result, rerender } = renderHook(
      ({ text }) => useIntentSuggestion(engine, text),
      { initialProps: { text: "book a flight to Prague" } }
    );
    await flush();
    expect(result.current.suggestion).toEqual(suggestion);
    rerender({ text: "book" });
    await flush();
    expect(result.current).toEqual({ pending: false, suggestion: null });
    expect(suggest).toHaveBeenCalledTimes(1);
  });

  it("does nothing without an engine and clears when it is removed", async () => {
    const { engine, suggest } = makeEngine();
    const { result, rerender } = renderHook(
      ({ e }: { e: ConstrueSuggestEngine | undefined }) =>
        useIntentSuggestion(e, "book a flight to Prague"),
      { initialProps: { e: undefined as ConstrueSuggestEngine | undefined } }
    );
    await flush();
    expect(result.current).toEqual({ pending: false, suggestion: null });
    rerender({ e: engine });
    await flush();
    expect(result.current.suggestion).toEqual(suggestion);
    rerender({ e: undefined });
    expect(result.current).toEqual({ pending: false, suggestion: null });
    expect(suggest).toHaveBeenCalledTimes(1);
  });

  it("swallows rejections and clears the suggestion", async () => {
    const unhandled = vi.fn();
    process.on("unhandledRejection", unhandled);
    const { engine, suggest } = makeEngine();
    const { result, rerender } = renderHook(
      ({ text }) => useIntentSuggestion(engine, text),
      { initialProps: { text: "book a flight to Prague" } }
    );
    await flush();
    suggest.mockRejectedValueOnce(new Error("boom"));
    rerender({ text: "book a flight to Brno" });
    await flush();
    expect(result.current).toEqual({ pending: false, suggestion: null });
    expect(unhandled).not.toHaveBeenCalled();
    process.off("unhandledRejection", unhandled);
  });

  it("makes no extra call for whitespace-only changes", async () => {
    const { engine, suggest } = makeEngine();
    const { rerender } = renderHook(
      ({ text }) => useIntentSuggestion(engine, text),
      { initialProps: { text: "book a flight to Prague" } }
    );
    await flush();
    rerender({ text: "book a flight to Prague  " });
    await flush();
    expect(suggest).toHaveBeenCalledTimes(1);
  });

  it("aborts on unmount and never sets state afterwards", async () => {
    let resolve: (s: IntentSuggestion) => void = () => undefined;
    const suggest = vi.fn(
      () =>
        new Promise<IntentSuggestion>((r) => {
          resolve = r;
        })
    );
    const { engine } = makeEngine(suggest);
    const { result, unmount } = renderHook(() =>
      useIntentSuggestion(engine, "book a flight to Prague")
    );
    await flush();
    const signal = (
      suggest.mock.calls[0] as unknown as [string, { signal: AbortSignal }]
    )[1].signal;
    unmount();
    expect(signal.aborted).toBe(true);
    await act(async () => resolve(suggestion));
    expect(result.current.suggestion).toBeNull();
  });

  it("respects custom debounceMs and minLength", async () => {
    const { engine, suggest } = makeEngine();
    const { rerender } = renderHook(
      ({ text }) =>
        useIntentSuggestion(engine, text, { debounceMs: 100, minLength: 3 }),
      { initialProps: { text: "ab" } }
    );
    await act(() => vi.advanceTimersByTimeAsync(1000));
    expect(suggest).not.toHaveBeenCalled();
    rerender({ text: "abc" });
    await act(() => vi.advanceTimersByTimeAsync(99));
    expect(suggest).not.toHaveBeenCalled();
    await act(() => vi.advanceTimersByTimeAsync(1));
    expect(suggest).toHaveBeenCalledTimes(1);
  });
});

describe("useIntentSuggestion when its options change", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("clears the shown suggestion when the text no longer qualifies", async () => {
    const shown = { modelId: "m", confidence: 1, missingFields: [] };
    const engine = { suggest: vi.fn().mockResolvedValue(shown) };
    const { result, rerender } = renderHook(
      ({ min }: { min: number }) =>
        useIntentSuggestion(engine, "long enough text", { minLength: min }),
      { initialProps: { min: 5 } }
    );
    await act(() => vi.advanceTimersByTimeAsync(500));
    expect(result.current.suggestion).toEqual(shown);
    rerender({ min: 100 });
    expect(result.current).toEqual({ pending: false, suggestion: null });
  });
});
