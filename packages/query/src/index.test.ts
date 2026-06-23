import { describe, expect, it } from "vitest";
import {
  applyToArray,
  createIntentQuery,
  type QuerySpec,
  toSQL,
  toTanStackState,
} from "./index";

const emptySpec: QuerySpec = { filters: [], confidence: 1 };
const NOT_IMPLEMENTED = /not implemented yet/;

describe("@construe/query scaffold", () => {
  it("exports the public API surface", () => {
    expect(typeof createIntentQuery).toBe("function");
    expect(typeof applyToArray).toBe("function");
    expect(typeof toTanStackState).toBe("function");
    expect(typeof toSQL).toBe("function");
  });

  it("appliers throw not-implemented until phase: query lands", () => {
    expect(() => applyToArray([], emptySpec)).toThrow(NOT_IMPLEMENTED);
    expect(() => toTanStackState(emptySpec)).toThrow(NOT_IMPLEMENTED);
    expect(() => toSQL(emptySpec)).toThrow(NOT_IMPLEMENTED);
  });
});
