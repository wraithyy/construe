import type { Model } from "./model.js";

export class ModelRegistry {
  readonly #models = new Map<string, Model>();

  register(models: Model[]): void {
    for (const model of models) {
      this.#models.set(model.id, model);
    }
  }

  get(id: string): Model | undefined {
    return this.#models.get(id);
  }

  getAll(): Model[] {
    return Array.from(this.#models.values());
  }

  has(id: string): boolean {
    return this.#models.has(id);
  }

  size(): number {
    return this.#models.size;
  }
}
