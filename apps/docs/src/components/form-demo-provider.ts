import type {
  AiProvider,
  AiProviderInput,
  AiProviderOutput,
  Model,
} from "@construe/engine";

/**
 * DEMO GLUE — NOT production natural-language understanding.
 *
 * Lets the docs Form Playground run offline on the published static site with
 * no API key. It picks the model whose `useCases` best match the prompt and
 * fills the fields simple keyword matching can find, then emits the same
 * envelope a real LLM provider would, so the engine validates it the same way.
 * A production deployment swaps this for `openaiProvider(...)`.
 */

interface DemoOption {
  label: string;
  value: string;
}

const NUMBER_WORDS: Record<string, number> = {
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
  ten: 10,
};
const RELATIVE_DAYS: Record<string, number> = {
  yesterday: -1,
  today: 0,
  tonight: 0,
  tomorrow: 1,
};

const EMAIL_RE = /[\w.+-]+@[\w-]+\.[\w.-]+\w/;
const ROUTE_RE = /\bfrom ([A-Z][\w-]+) to ([A-Z][\w-]+)/;
const POLICY_RE = /\b[A-Z]{2,}-\d+\b/;
const POSITION_RE = /\bfor (?:the |a |an )?(.+?) (?:position|role|job)\b/i;
const DIGITS_RE = /\b\d+(?:\.\d+)?\b/;
const REGEX_SPECIALS_RE = /[.*+?^${}()|[\]\\]/g;
const MS_PER_DAY = 86_400_000;
const ISO_DATE_LENGTH = 10;

function wordRe(text: string): RegExp {
  return new RegExp(`\\b${text.replace(REGEX_SPECIALS_RE, "\\$&")}\\b`, "i");
}

function optionsOf(field: object): DemoOption[] {
  const options = "options" in field ? field.options : undefined;
  if (!Array.isArray(options)) {
    return [];
  }
  return options.filter(
    (o): o is DemoOption =>
      typeof o === "object" &&
      o !== null &&
      typeof o.value === "string" &&
      typeof o.label === "string"
  );
}

function numberIn(prompt: string): number | undefined {
  // A policy number is an id, not a quantity.
  const digits = prompt.replace(POLICY_RE, "").match(DIGITS_RE);
  if (digits) {
    return Number(digits[0]);
  }
  const word = Object.keys(NUMBER_WORDS).find((w) => wordRe(w).test(prompt));
  return word ? NUMBER_WORDS[word] : undefined;
}

function dateIn(prompt: string, now: Date): string | undefined {
  const word = Object.keys(RELATIVE_DAYS).find((w) => wordRe(w).test(prompt));
  if (word === undefined) {
    return;
  }
  const offset = RELATIVE_DAYS[word] ?? 0;
  return new Date(now.getTime() + offset * MS_PER_DAY)
    .toISOString()
    .slice(0, ISO_DATE_LENGTH);
}

/** Free-text fields the demo knows a pattern for, by field id. */
function textIn(fieldId: string, prompt: string): string | undefined {
  switch (fieldId) {
    case "origin":
      return prompt.match(ROUTE_RE)?.[1];
    case "destination":
      return prompt.match(ROUTE_RE)?.[2];
    case "policyNumber":
      return prompt.match(POLICY_RE)?.[0];
    case "position":
      return prompt.match(POSITION_RE)?.[1];
    default:
      return;
  }
}

function valueFor(
  field: Model["fields"][number],
  prompt: string,
  now: Date
): unknown {
  switch (field.type) {
    case "select":
      return optionsOf(field).find(
        (o) => wordRe(o.value).test(prompt) || wordRe(o.label).test(prompt)
      )?.value;
    case "number":
      return numberIn(prompt);
    case "email":
      return prompt.match(EMAIL_RE)?.[0];
    case "date":
      return dateIn(prompt, now);
    case "textarea":
      // The person's own words are the best description the demo can offer.
      return prompt;
    default:
      return textIn(field.id, prompt);
  }
}

function countUseCaseHits(model: Model, prompt: string): number {
  return model.useCases.filter((useCase) => wordRe(useCase).test(prompt))
    .length;
}

function buildEnvelope(input: AiProviderInput, now: Date) {
  let best: { hits: number; model: Model } | undefined;
  for (const model of input.models) {
    const hits = countUseCaseHits(model, input.prompt);
    if (!best || hits > best.hits) {
      best = { model, hits };
    }
  }
  if (!best) {
    return { model: "", values: {}, fieldRelevance: {}, confidence: 0 };
  }

  const values: Record<string, unknown> = {};
  let dateFilled = false;
  for (const field of best.model.fields) {
    // One relative date in the prompt cannot be both the start and the end.
    if (field.type === "date" && dateFilled) {
      continue;
    }
    const value = valueFor(field, input.prompt, now);
    if (value !== undefined) {
      values[field.id] = value;
      dateFilled ||= field.type === "date";
    }
  }
  const confidence =
    best.hits === 0 ? 0.3 : Math.min(0.9, 0.55 + best.hits * 0.15);
  return { model: best.model.id, values, fieldRelevance: {}, confidence };
}

/** Build the offline demo provider. */
export function demoFormProvider(): AiProvider {
  return {
    generateStructured(input: AiProviderInput): Promise<AiProviderOutput> {
      const envelope = buildEnvelope(input, new Date());
      return Promise.resolve({
        confidence: envelope.confidence,
        data: envelope,
      });
    },
  };
}
