import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { loadModels } from "../load-models.js";

describe("loadModels", () => {
  it("loads a named models export from an absolute path", async () => {
    const dir = mkdtempSync(join(tmpdir(), "construe-"));
    const file = join(dir, "models.mjs");
    writeFileSync(file, "export const models = [{ id: 'a' }];");
    await expect(loadModels(file)).resolves.toEqual([{ id: "a" }]);
  });

  it("rejects relative paths, URLs and bare specifiers", async () => {
    for (const p of [
      "./models.js",
      "data:text/javascript,export default []",
      "https://x.io/m.js",
      "lodash",
    ]) {
      await expect(loadModels(p)).rejects.toThrow("absolute filesystem path");
    }
  });

  it("rejects a missing file and an empty array", async () => {
    await expect(loadModels("/nonexistent/models.js")).rejects.toThrow(
      "does not exist"
    );
    const dir = mkdtempSync(join(tmpdir(), "construe-"));
    const file = join(dir, "empty.mjs");
    writeFileSync(file, "export default [];");
    await expect(loadModels(file)).rejects.toThrow("empty array");
  });
});
