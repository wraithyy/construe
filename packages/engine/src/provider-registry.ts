import type { AiProvider } from "./model.js";

const registry: AiProvider[] = [];

export function registerProviders(providers: AiProvider[]): void {
  registry.push(...providers);
}

export function getProviders(): AiProvider[] {
  return [...registry];
}
