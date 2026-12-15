import type { StandardSchemaV1 } from "@construe/shared";
import { describe, expect, it } from "vitest";
import { resolveLabels } from "../labels.js";
import type { FormModel } from "../types.js";
import { validateSubmission } from "../validate-submission.js";

const labels = resolveLabels();
const none = new Set<string>();

function schemaOf(
  validate: (v: Record<string, unknown>) => StandardSchemaV1.Result<unknown>
): StandardSchemaV1 {
  return {
    "~standard": {
      validate: (v) => validate(v as Record<string, unknown>),
      vendor: "test",
      version: 1,
    },
  };
}

const base: FormModel = {
  description: "d",
  fields: [
    { id: "age", label: "Age", type: "number" },
    { id: "name", label: "Name", type: "text" },
    { id: "plate", label: "Plate", type: "text" },
  ],
  id: "m",
  label: "M",
  rules: [],
  useCases: [],
};

describe("validateSubmission", () => {
  it("treats NaN as absent before the schema sees it (F1)", async () => {
    const seen: unknown[] = [];
    const model = {
      ...base,
      schema: schemaOf((v) => {
        seen.push(v);
        return { value: v };
      }),
    };
    const r = await validateSubmission(
      model,
      { age: Number.NaN, name: "a" },
      none,
      none,
      labels
    );
    expect(r).toEqual({ ok: true, values: { name: "a" } });
    expect(seen[0]).toEqual({ name: "a" });
  });

  it("routes issues for undeclared keys to formErrors (F2)", async () => {
    const model = {
      ...base,
      schema: schemaOf(() => ({
        issues: [{ message: "cross-field", path: ["total"] }],
      })),
    };
    const r = await validateSubmission(
      model,
      { name: "a" },
      none,
      none,
      labels
    );
    expect(r).toEqual({
      fieldErrors: {},
      formErrors: ["cross-field"],
      ok: false,
    });
  });

  it("returns the schema's parsed output minus hidden keys (F3)", async () => {
    const model = {
      ...base,
      schema: schemaOf((v) => ({ value: { ...v, extra: 1, plate: "x" } })),
    };
    const r = await validateSubmission(
      model,
      { name: "a", plate: "p" },
      new Set(["plate"]),
      none,
      labels
    );
    expect(r).toEqual({ ok: true, values: { extra: 1, name: "a" } });
  });

  it("submits raw visible values when only hidden fields fail the schema (F3)", async () => {
    const model = {
      ...base,
      schema: schemaOf(() => ({
        issues: [{ message: "plate needed", path: ["plate"] }],
      })),
    };
    const r = await validateSubmission(
      model,
      { name: "a", plate: "p" },
      new Set(["plate"]),
      none,
      labels
    );
    expect(r).toEqual({ ok: true, values: { name: "a" } });
  });

  it("never lets undeclared or prototype keys reach the payload (F5)", async () => {
    const values = JSON.parse(
      '{"name":"a","evil":1,"__proto__":{"admin":true},"constructor":"x"}'
    ) as Record<string, unknown>;
    const r = await validateSubmission(base, values, none, none, labels);
    expect(r).toEqual({ ok: true, values: { name: "a" } });
    expect(Object.getPrototypeOf((r as { values: object }).values)).toBe(
      Object.prototype
    );
  });
});
