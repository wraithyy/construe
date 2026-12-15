import type {
  AiProvider,
  AiProviderInput,
  AiProviderOutput,
  Model,
} from "@construe/engine";
import type { QueryField } from "@construe/query";

/**
 * DEMO GLUE — NOT production natural-language parsing.
 *
 * MIRRORS apps/playground/src/demo-query-provider.ts — duplicated here so the
 * docs Query Playground island runs fully offline on the published static site
 * with no API key. It reads `input.prompt` plus the augmented query model and
 * emits the same structured envelope a real LLM provider would. The engine's
 * resolver then whitelist-validates it exactly as it would real model output.
 * A production deployment swaps this for `openaiProvider(...)`.
 */

interface DemoFilter {
  field: string;
  operator: string;
  value: unknown;
}

interface DemoSort {
  direction: "asc" | "desc";
  field: string;
}

const LT_WORDS = ["under", "below", "less than", "cheaper than", "<"];
const GT_WORDS = ["over", "above", "more than", "greater than", "greater", ">"];

const OUT_OF_STOCK_RE = /out of stock/i;
const IN_STOCK_RE = /in stock/i;
const BALCONY_RE = /(with )?balcony/i;
const STARS_RE = /(\d+(?:\.\d+)?)\s*stars?/;
const MS_RE = /(\d+)\s*ms/;
const SLOWER_THAN_RE = /slower than/;
const ROOM_RE = /(\d+)\s*[+\s]*room/;
const STARS_STRIP_RE = /\d+(?:\.\d+)?\s*stars?/g;
const MS_STRIP_RE = /\d+\s*ms/g;
const ROOM_STRIP_RE = /\d+\s*[+\s]*room/g;
const STATUS_5XX_RE = /5xx/;
const ERRORS_RE = /\berrors?\b/;
const SORT_RATING_RE = /top rated|highest rated|best/;
const SORT_MRR_RE = /highest mrr|sorted by .*mrr|top mrr/;
const SORT_CHEAPEST_RE = /cheapest|lowest price/;
const SORT_EXPENSIVE_RE = /most expensive|highest price/;
const SORT_SLOWEST_RE = /slowest|highest latency/;

function asQueryFields(model: Model): QueryField[] {
  return model.fields.filter(
    (f): f is QueryField => typeof (f as { type?: unknown }).type === "string"
  );
}

function firstNumberField(
  fields: QueryField[],
  ...preferred: string[]
): QueryField | undefined {
  for (const id of preferred) {
    const found = fields.find((f) => f.id === id && f.type === "number");
    if (found) {
      return found;
    }
  }
  return fields.find((f) => f.type === "number");
}

function numbersIn(text: string): number[] {
  const matches = text.match(/\d+(?:\.\d+)?/g);
  return matches ? matches.map(Number) : [];
}

function addEnumAndBooleanFilters(
  prompt: string,
  fields: QueryField[],
  filters: DemoFilter[]
): void {
  for (const field of fields) {
    if (field.type === "enum" && field.enumValues) {
      const matched = field.enumValues.filter((v) =>
        new RegExp(`\\b${v}\\b`, "i").test(prompt)
      );
      if (matched.length === 1) {
        filters.push({ field: field.id, operator: "eq", value: matched[0] });
      } else if (matched.length > 1) {
        filters.push({ field: field.id, operator: "in", value: matched });
      }
    }
  }
}

function addBooleanFilters(
  prompt: string,
  fields: QueryField[],
  filters: DemoFilter[]
): void {
  const inStock = fields.find((f) => f.id === "inStock");
  if (inStock) {
    if (OUT_OF_STOCK_RE.test(prompt)) {
      filters.push({ field: "inStock", operator: "eq", value: false });
    } else if (IN_STOCK_RE.test(prompt)) {
      filters.push({ field: "inStock", operator: "eq", value: true });
    }
  }
  const balcony = fields.find((f) => f.id === "balcony");
  if (balcony && BALCONY_RE.test(prompt)) {
    filters.push({ field: "balcony", operator: "eq", value: true });
  }
}

function addRatingFilter(
  lower: string,
  fields: QueryField[],
  filters: DemoFilter[]
): void {
  if (!fields.some((f) => f.id === "rating")) {
    return;
  }
  const starMatch = lower.match(STARS_RE);
  if (starMatch) {
    filters.push({
      field: "rating",
      operator: "gt",
      value: Number(starMatch[1]),
    });
  }
}

function addLatencyFilter(
  lower: string,
  hasGt: boolean,
  fields: QueryField[],
  filters: DemoFilter[]
): void {
  if (!fields.some((f) => f.id === "latencyMs")) {
    return;
  }
  const msMatch = lower.match(MS_RE);
  if (msMatch && (SLOWER_THAN_RE.test(lower) || hasGt)) {
    filters.push({
      field: "latencyMs",
      operator: "gt",
      value: Number(msMatch[1]),
    });
  }
}

function addRoomsFilter(
  lower: string,
  hasGt: boolean,
  fields: QueryField[],
  filters: DemoFilter[]
): void {
  if (!fields.some((f) => f.id === "rooms")) {
    return;
  }
  const roomMatch = lower.match(ROOM_RE);
  if (roomMatch) {
    filters.push({
      field: "rooms",
      operator: hasGt ? "gt" : "eq",
      value: Number(roomMatch[1]),
    });
  }
}

function addPriceFilter(
  lower: string,
  hasLt: boolean,
  hasGt: boolean,
  fields: QueryField[],
  filters: DemoFilter[]
): void {
  const priceField = firstNumberField(fields, "price", "mrr");
  if (!priceField) {
    return;
  }
  const stripped = lower
    .replace(STARS_STRIP_RE, "")
    .replace(MS_STRIP_RE, "")
    .replace(ROOM_STRIP_RE, "");
  const nums = numbersIn(stripped);
  if (nums.length === 0) {
    return;
  }
  if (hasLt) {
    filters.push({ field: priceField.id, operator: "lt", value: nums[0] });
  } else if (hasGt) {
    filters.push({ field: priceField.id, operator: "gt", value: nums[0] });
  }
}

function addNumericComparisons(
  prompt: string,
  fields: QueryField[],
  filters: DemoFilter[]
): void {
  const lower = prompt.toLowerCase();
  const hasLt = LT_WORDS.some((w) => lower.includes(w)) || lower.includes("$");
  const hasGt = GT_WORDS.some((w) => lower.includes(w));

  addRatingFilter(lower, fields, filters);
  addLatencyFilter(lower, hasGt, fields, filters);
  addRoomsFilter(lower, hasGt, fields, filters);
  addPriceFilter(lower, hasLt, hasGt, fields, filters);
}

function addStatusCodeAndLevel(
  prompt: string,
  fields: QueryField[],
  filters: DemoFilter[]
): void {
  const lower = prompt.toLowerCase();
  const statusCode = fields.find((f) => f.id === "statusCode");
  if (statusCode && STATUS_5XX_RE.test(lower)) {
    filters.push({ field: "statusCode", operator: "gte", value: 500 });
  }
  const level = fields.find((f) => f.id === "level" && f.type === "enum");
  if (level && ERRORS_RE.test(lower) && !STATUS_5XX_RE.test(lower)) {
    filters.push({ field: "level", operator: "eq", value: "error" });
  }
}

function addSort(prompt: string, fields: QueryField[]): DemoSort[] {
  const lower = prompt.toLowerCase();
  const has = (id: string): boolean => fields.some((f) => f.id === id);

  if (SORT_RATING_RE.test(lower) && has("rating")) {
    return [{ field: "rating", direction: "desc" }];
  }
  if (SORT_MRR_RE.test(lower) && has("mrr")) {
    return [{ field: "mrr", direction: "desc" }];
  }
  if (SORT_CHEAPEST_RE.test(lower) && has("price")) {
    return [{ field: "price", direction: "asc" }];
  }
  if (SORT_EXPENSIVE_RE.test(lower) && has("price")) {
    return [{ field: "price", direction: "desc" }];
  }
  if (SORT_SLOWEST_RE.test(lower) && has("latencyMs")) {
    return [{ field: "latencyMs", direction: "desc" }];
  }
  return [];
}

interface DemoEnvelope {
  confidence: number;
  fieldRelevance: Record<string, number>;
  model: string;
  values: { filters: DemoFilter[]; sort: DemoSort[] };
}

const EMPTY_ENVELOPE: DemoEnvelope = {
  model: "",
  values: { filters: [], sort: [] },
  fieldRelevance: {},
  confidence: 0,
};

// A clause that names something only one table has (an enum value, a flag)
// says more about which table is meant than a bare number comparison does.
const DISTINCTIVE_WEIGHT = 3;
const NON_LETTERS_RE = /[^a-z]+/;
const PLURAL_S_RE = /s$/;

function mentionsModel(prompt: string, model: Model): boolean {
  const words = `${model.id} ${model.label}`
    .toLowerCase()
    .split(NON_LETTERS_RE)
    .filter((w) => w.length > 2);
  const lower = prompt.toLowerCase();
  return words.some((w) => lower.includes(w.replace(PLURAL_S_RE, "")));
}

/** Runs the heuristics against one model and scores how well the prompt fits it. */
function envelopeFor(
  model: Model,
  prompt: string
): { envelope: DemoEnvelope; score: number } {
  const fields = asQueryFields(model);

  const filters: DemoFilter[] = [];
  addEnumAndBooleanFilters(prompt, fields, filters);
  addBooleanFilters(prompt, fields, filters);
  const distinctive = filters.length;
  addNumericComparisons(prompt, fields, filters);
  addStatusCodeAndLevel(prompt, fields, filters);
  const sort = addSort(prompt, fields);

  const matched = filters.length + sort.length;
  const confidence = matched === 0 ? 0.4 : Math.min(0.95, 0.6 + matched * 0.1);
  const score =
    matched +
    distinctive * (DISTINCTIVE_WEIGHT - 1) +
    (mentionsModel(prompt, model) ? DISTINCTIVE_WEIGHT : 0);

  return {
    envelope: {
      model: model.id,
      values: { filters, sort },
      fieldRelevance: {},
      confidence,
    },
    score,
  };
}

/** Picks the best-fitting model when several are offered, like a real provider would. */
function buildEnvelope(input: AiProviderInput): DemoEnvelope {
  let best: { envelope: DemoEnvelope; score: number } | undefined;
  for (const model of input.models) {
    const candidate = envelopeFor(model, input.prompt);
    if (!best || candidate.score > best.score) {
      best = candidate;
    }
  }
  return best?.envelope ?? EMPTY_ENVELOPE;
}

/** Build the offline demo provider. */
export function demoQueryProvider(): AiProvider {
  return {
    async generateStructured(
      input: AiProviderInput
    ): Promise<AiProviderOutput> {
      const envelope = buildEnvelope(input);
      return {
        confidence: envelope.confidence,
        data: envelope,
      };
    },
  };
}
