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
 * This is a deliberately small, heuristic `AiProvider` so the playground's
 * Query demo runs fully offline with no API key. It reads `input.prompt` plus
 * the augmented query model (`input.models[0]`, whose fields carry `type` and
 * enriched descriptions / enumValues) and emits the same structured envelope a
 * real LLM provider would: `{ model, values: { filters, sort }, fieldRelevance,
 * confidence }`. The engine's resolver then whitelist-validates it exactly as
 * it would real model output. A production deployment swaps this for
 * `openaiProvider(...)`; the regexes below only need to cover the listed
 * example queries and simple variants.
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

/** Field metadata as the engine augments it (BaseField + QueryField facets). */
function asQueryFields(model: Model): QueryField[] {
  // The augmented model carries QueryField metadata at runtime; the engine's
  // public Model type only guarantees BaseField, so narrow structurally.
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

/** Extract numbers from a chunk of text (handles "$100", "4 stars", "2000ms"). */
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

/** Rating: "over 4 stars" / "4 stars". */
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

/** Latency: "slower than 2000ms" / "over 1000ms". */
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

/** Rooms: "3 room", "over 2 rooms". */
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

/** Generic price/mrr comparison from numbers not consumed by other patterns. */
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

/** Map "under/over <n>" phrases onto the most relevant numeric field. */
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

function buildEnvelope(input: AiProviderInput): {
  confidence: number;
  fieldRelevance: Record<string, number>;
  model: string;
  values: { filters: DemoFilter[]; sort: DemoSort[] };
} {
  const model = input.models[0];
  if (!model) {
    return {
      model: "",
      values: { filters: [], sort: [] },
      fieldRelevance: {},
      confidence: 0,
    };
  }
  const fields = asQueryFields(model);
  const prompt = input.prompt;

  const filters: DemoFilter[] = [];
  addEnumAndBooleanFilters(prompt, fields, filters);
  addBooleanFilters(prompt, fields, filters);
  addNumericComparisons(prompt, fields, filters);
  addStatusCodeAndLevel(prompt, fields, filters);
  const sort = addSort(prompt, fields);

  const matched = filters.length + sort.length;
  const confidence = matched === 0 ? 0.4 : Math.min(0.95, 0.6 + matched * 0.1);

  return {
    model: model.id,
    values: { filters, sort },
    fieldRelevance: {},
    confidence,
  };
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
