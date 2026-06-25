import { describe, expect, it } from "vitest";
import {
  applyToArray,
  createConstrueQuery,
  type QuerySpec,
  toSQL,
  toTanStackTableState,
} from "./index.js";

const emptySpec: QuerySpec = { filters: [], confidence: 1 };

describe("@construe/query public surface", () => {
  it("exports the public API", () => {
    expect(typeof createConstrueQuery).toBe("function");
    expect(typeof applyToArray).toBe("function");
    expect(typeof toTanStackTableState).toBe("function");
    expect(typeof toSQL).toBe("function");
  });

  it("appliers no longer throw not-implemented (stubs replaced)", () => {
    expect(() => applyToArray([], emptySpec)).not.toThrow();
    expect(() => toTanStackTableState(emptySpec)).not.toThrow();
    expect(() => toSQL(emptySpec)).not.toThrow();
    expect(applyToArray([], emptySpec)).toEqual([]);
  });
});
