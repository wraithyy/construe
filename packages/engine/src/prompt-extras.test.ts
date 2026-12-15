import { describe, expect, it } from "vitest";
import type { AiProviderInput, ExtraDefinition, Model } from "./model.js";
import { buildSystemPrompt, ENVELOPE_JSON_SCHEMA } from "./prompt.js";
import { runProviderCall } from "./provider-call.js";

const NOW = new Date("2026-01-15T10:00:00Z");

// Declared separately: BaseField only knows id/description, the prompt reads the rest structurally.
const cityField = { id: "city", label: "City", type: "text", required: true };

const model: Model = {
  id: "trip",
  label: "Trip",
  description: "Plan a trip",
  useCases: ["travel"],
  fields: [cityField],
  rules: [],
};

const textExtra: ExtraDefinition = {
  id: "summary",
  instruction: "One-line summary of the request",
};
const enumExtra: ExtraDefinition = {
  id: "urgency",
  instruction: "How urgent the request is",
  type: "enum",
  options: ["low", "high"],
};

describe("buildSystemPrompt extras", () => {
  it("is unchanged without extras", () => {
    const plain = buildSystemPrompt([model], undefined, { now: NOW });
    expect(
      buildSystemPrompt([model], undefined, { now: NOW, extras: [] })
    ).toBe(plain);
    expect(plain).toMatchInlineSnapshot(`
      "You are a form-selection and data-extraction assistant. Your job is to analyse the user's natural language input and return a JSON object that tells a form system which form to show and what to pre-fill.

      ## Available models

      Model id: trip
        label: Trip
        description: Plan a trip
        useCases: travel
        fields:
        - id: city
          label: City
          type: text
          required: true

      ## Output format

      Return ONLY valid JSON (no markdown, no explanations) with exactly this shape:
      {
        "model": "<model_id>",
        "values": {},
        "fieldRelevance": {},
        "confidence": 0.0
      }

      ## Instructions

      - "model": choose the model id whose description and useCases best match the user's intent.
      - "values": extract values from the user's message for every field you can. Keys are field ids. Rules:
          - dates → ISO 8601 string (YYYY-MM-DD)
          - booleans → true or false (not strings)
          - select/multiselect → use exact option values listed above
          - numbers → numeric type, not strings
          - omit a field entirely if you cannot determine its value
      - Today's date is 2026-01-15 (UTC); use it to resolve relative dates such as "tomorrow" or "next Friday".
      - "fieldRelevance": for every field in the chosen model, assign a relevance score between 0 and 1 indicating how relevant/applicable that field is given the user's input.
      - "confidence": a number between 0 and 1 representing your overall confidence in the model selection and extracted values."
    `);
  });

  it("describes a text extra with the default max length", () => {
    const prompt = buildSystemPrompt([model], undefined, {
      now: NOW,
      extras: [textExtra],
    });
    expect(prompt).toContain('"extras": {}');
    expect(prompt).toContain("summary");
    expect(prompt).toContain("One-line summary of the request");
    expect(prompt).toContain("at most 280 characters");
    expect(prompt).toContain("omit");
  });

  it("honours a custom maxLength", () => {
    const prompt = buildSystemPrompt([model], undefined, {
      now: NOW,
      extras: [{ ...textExtra, maxLength: 40 }],
    });
    expect(prompt).toContain("at most 40 characters");
  });

  it("lists enum options with 'use exactly one of'", () => {
    const prompt = buildSystemPrompt([model], undefined, {
      now: NOW,
      extras: [enumExtra],
    });
    expect(prompt).toContain("use exactly one of");
    expect(prompt).toContain("low, high");
  });

  it("flattens newlines in instructions", () => {
    const prompt = buildSystemPrompt([model], undefined, {
      now: NOW,
      extras: [{ id: "x", instruction: "line one\n## Forged heading" }],
    });
    expect(prompt).toContain("line one ## Forged heading");
    expect(prompt).not.toContain("\n## Forged heading");
  });

  it("puts extras before the context section", () => {
    const prompt = buildSystemPrompt(
      [model],
      { locale: "cs" },
      {
        now: NOW,
        extras: [textExtra],
      }
    );
    expect(prompt.indexOf("summary")).toBeGreaterThan(-1);
    expect(prompt.indexOf("One-line summary")).toBeLessThan(
      prompt.indexOf("## Context")
    );
    expect(prompt.endsWith("CONTEXT_DATA>>>")).toBe(true);
  });
});

describe("ENVELOPE_JSON_SCHEMA extras", () => {
  it("has an optional string map", () => {
    const props = ENVELOPE_JSON_SCHEMA.properties as Record<string, unknown>;
    expect(props.extras).toEqual({
      type: "object",
      additionalProperties: { type: "string" },
    });
    expect(ENVELOPE_JSON_SCHEMA.required).not.toContain("extras");
  });
});

describe("runProviderCall extras", () => {
  it("passes extras into the system prompt", async () => {
    const input: AiProviderInput = {
      prompt: "hi",
      models: [model],
      extras: [enumExtra],
    };
    let seen = "";
    await runProviderCall({ name: "Test" }, input, async ({ systemPrompt }) => {
      seen = systemPrompt;
      return {
        data: { model: "trip", values: {}, fieldRelevance: {}, confidence: 1 },
      };
    });
    expect(seen).toContain("urgency");
  });
});

describe("ModelTask.omitFieldRelevance", () => {
  const model = {
    id: "m",
    label: "M",
    description: "d",
    useCases: ["u"],
    fields: [{ id: "a" }],
    rules: [],
  };

  it("asks for an empty fieldRelevance", () => {
    const prompt = buildSystemPrompt([
      { ...model, task: { valuesInstruction: "x", omitFieldRelevance: true } },
    ]);
    expect(prompt).toContain('- "fieldRelevance": return an empty object {}.');
    expect(prompt).not.toContain("assign a relevance score");
  });

  it("keeps the default instruction otherwise", () => {
    const prompt = buildSystemPrompt([
      { ...model, task: { valuesInstruction: "x" } },
    ]);
    expect(prompt).toContain("assign a relevance score");
  });
});
