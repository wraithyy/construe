import { existsSync, statSync } from "node:fs";
import { isAbsolute } from "node:path";
import { pathToFileURL } from "node:url";
import type { Model } from "@construe/engine";

interface ModuleWithDefault {
  default: unknown;
  models?: unknown;
}

/**
 * Imports a models module from disk. SECURITY: this executes the file with
 * the full privileges of the process (including access to its environment and
 * API keys). The path must come only from operator-controlled configuration
 * (CLI/env), never from a request, and the file should be read-only and
 * trusted. Only absolute filesystem paths are accepted; URLs and bare module
 * specifiers are rejected.
 */
export async function loadModels(absolutePath: string): Promise<Model[]> {
  if (!isAbsolute(absolutePath)) {
    throw new Error("Models path must be an absolute filesystem path");
  }
  if (!(existsSync(absolutePath) && statSync(absolutePath).isFile())) {
    throw new Error(`Models file "${absolutePath}" does not exist`);
  }

  let mod: ModuleWithDefault;
  try {
    mod = (await import(pathToFileURL(absolutePath).href)) as ModuleWithDefault;
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    throw new Error(`Failed to load models from "${absolutePath}": ${message}`);
  }

  const raw: unknown =
    "models" in mod && Array.isArray(mod.models) ? mod.models : mod.default;

  if (!Array.isArray(raw)) {
    throw new Error(
      `Models file "${absolutePath}" must export an array as default or named "models" export`
    );
  }

  if (raw.length === 0) {
    throw new Error(
      `Models file "${absolutePath}" exported an empty array — at least one model is required`
    );
  }

  return raw as Model[];
}
