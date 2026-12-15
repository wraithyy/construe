import { ConstrueFormError } from "@construe/shared";
import { describe, expect, it, vi } from "vitest";
import { createConstrueForm } from "./create-construe-form.js";
import {
  DEFAULT_EXTRA_MAX_LENGTH,
  restrictExtras,
  validateExtraDefinitions,
} from "./extras.js";
import type { ExtraDefinition } from "./model.js";

const text = (over: Partial<ExtraDefinition> = {}): ExtraDefinition => ({
  id: "summary",
  instruction: "Summarise the intent",
  ...over,
});

const mood: ExtraDefinition = {
  id: "mood",
  instruction: "Pick a mood",
  type: "enum",
  options: ["happy", "sad"],
};

describe("validateExtraDefinitions", () => {
  it("accepts undefined, empty and valid definitions", () => {
    expect(() => validateExtraDefinitions(undefined)).not.toThrow();
    expect(() => validateExtraDefinitions([])).not.toThrow();
    expect(() =>
      validateExtraDefinitions([text({ maxLength: 10 }), mood])
    ).not.toThrow();
  });

  it.each([
    ["empty id", [text({ id: "" })]],
    ["duplicate ids", [text(), text()]],
    ["__proto__ id", [text({ id: "__proto__" })]],
    ["constructor id", [text({ id: "constructor" })]],
    ["prototype id", [text({ id: "prototype" })]],
    ["blank instruction", [text({ instruction: "   " })]],
    [
      "enum without options",
      [{ id: "mood", instruction: "Pick a mood", type: "enum" as const }],
    ],
    ["enum with empty options", [{ ...mood, options: [] }]],
    ["zero maxLength", [text({ maxLength: 0 })]],
    ["negative maxLength", [text({ maxLength: -1 })]],
    ["fractional maxLength", [text({ maxLength: 1.5 })]],
    ["NaN maxLength", [text({ maxLength: Number.NaN })]],
  ])("throws CONFIG for %s", (_name, defs) => {
    try {
      validateExtraDefinitions(defs);
      expect.unreachable("should have thrown");
    } catch (err) {
      expect(err).toBeInstanceOf(ConstrueFormError);
      expect((err as ConstrueFormError).code).toBe("CONFIG");
    }
  });
});

describe("restrictExtras", () => {
  it("keeps declared text and enum values", () => {
    expect(
      restrictExtras([text(), mood], { summary: " hi ", mood: "sad" })
    ).toEqual({ summary: "hi", mood: "sad" });
  });

  it("drops undeclared keys", () => {
    expect(restrictExtras([text()], { summary: "a", other: "b" })).toEqual({
      summary: "a",
    });
  });

  it("ignores an own __proto__ key in raw", () => {
    const raw = JSON.parse('{"__proto__": "x", "summary": "ok"}');
    const out = restrictExtras([text()], raw);
    expect(out).toEqual({ summary: "ok" });
    expect(Object.getPrototypeOf(out)).toBe(Object.prototype);
  });

  it("does not read inherited properties", () => {
    expect(restrictExtras([text({ id: "toString" })], {})).toEqual({});
  });

  it("drops non-string values", () => {
    expect(
      restrictExtras([text(), mood], { summary: 5, mood: ["happy"] })
    ).toEqual({});
  });

  it("strips control characters and line breaks", () => {
    expect(restrictExtras([text()], { summary: "a\nb\u0000c\td" })).toEqual({
      summary: "a bc d",
    });
  });

  it("drops text that is empty after sanitising", () => {
    expect(restrictExtras([text()], { summary: " \u0000\n " })).toEqual({});
  });

  it("truncates at maxLength", () => {
    expect(
      restrictExtras([text({ maxLength: 3 })], { summary: "abcdef" })
    ).toEqual({ summary: "abc" });
  });

  it("truncates at the default length", () => {
    const out = restrictExtras([text()], {
      summary: "x".repeat(DEFAULT_EXTRA_MAX_LENGTH + 50),
    });
    expect(out.summary).toHaveLength(DEFAULT_EXTRA_MAX_LENGTH);
  });

  it("accepts only exact enum options", () => {
    expect(restrictExtras([mood], { mood: "happy" })).toEqual({
      mood: "happy",
    });
    expect(restrictExtras([mood], { mood: "Happy" })).toEqual({});
    expect(restrictExtras([mood], { mood: " happy" })).toEqual({});
  });

  it.each([
    ["null", null],
    ["array", [{ summary: "a" }]],
    ["string", "summary"],
    ["number", 1],
    ["undefined", undefined],
  ])("returns {} for %s raw", (_name, raw) => {
    expect(restrictExtras([text()], raw)).toEqual({});
  });

  it("returns {} without definitions and does not mutate raw", () => {
    const raw = { summary: " a " };
    expect(restrictExtras(undefined, raw)).toEqual({});
    expect(raw).toEqual({ summary: " a " });
  });
});

describe("extras through createConstrueForm", () => {
  const models = [
    {
      id: "m",
      label: "M",
      description: "d",
      useCases: ["u"],
      fields: [{ id: "a" }],
      rules: [],
    },
  ];
  const reply = (extras: unknown) => ({
    generateStructured: async (input: { extras?: unknown }) => ({
      confidence: 0.9,
      data: {
        model: "m",
        values: {},
        fieldRelevance: {},
        confidence: 0.9,
        extras,
        seen: input.extras,
      },
    }),
  });
  const extras = [
    { id: "hint", instruction: "Say what you did." },
    {
      id: "route",
      type: "enum" as const,
      options: ["sales", "support"],
      instruction: "Pick a team.",
    },
  ];

  it("keeps declared extras and drops the rest", async () => {
    const engine = createConstrueForm({
      provider: reply({ hint: "x", evil: "y", route: "nope" }),
      models,
      extras,
    });
    const resolution = await engine.resolveIntent("p");
    expect(resolution.extras).toEqual({ hint: "x" });
  });

  it("omits extras when none survive and never fails on malformed ones", async () => {
    const engine = createConstrueForm({
      tiers: [
        { id: "fast", provider: reply("garbage"), threshold: 0.5 },
        { id: "smart", provider: reply({ hint: "from smart" }) },
      ],
      models,
      extras,
    });
    const resolution = await engine.resolveIntent("p");
    expect(resolution.tierId).toBe("fast");
    expect("extras" in resolution).toBe(false);
  });

  it("rejects invalid definitions at config time", () => {
    expect(() =>
      createConstrueForm({
        provider: reply({}),
        models,
        extras: [{ id: "r", type: "enum", instruction: "x" }],
      })
    ).toThrow("enum");
  });

  it("hands the definitions to the provider", async () => {
    const generateStructured = vi.fn(reply({}).generateStructured);
    const engine = createConstrueForm({
      provider: { generateStructured },
      models,
      extras,
    });
    await engine.resolveIntent("p");
    expect(generateStructured.mock.calls[0]?.[0].extras).toEqual(extras);
  });
});

describe("restrictExtras invisible characters", () => {
  it("strips zero-width and bidi control characters from text", () => {
    const out = restrictExtras([{ id: "tip", instruction: "x" }], {
      tip: "a\u202Eb\u200Bc\u2066d\uFEFF",
    });
    expect(out).toEqual({ tip: "abcd" });
  });
});
