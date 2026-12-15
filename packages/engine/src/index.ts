// Core engine creation

// Re-export from shared for convenience
export type { InferSchemaOutput } from "@construe/shared";
export { createConstrueForm } from "./create-construe-form.js";

// Kernel types and utilities (domain-agnostic)
export type {
  AiProvider,
  AiProviderInput,
  AiProviderOutput,
  BaseField,
  ConfidenceTier,
  IntentResolution,
  Model,
  ModelTask,
  Rule,
  RuleAction,
  RuleCondition,
  RuleEffect,
  RuleEngineResult,
} from "./model.js";
export { defineModel } from "./model.js";
// Model registry
export { ModelRegistry } from "./model-registry.js";
// Rule builder
export type { RuleThen } from "./rule-builder.js";
export { rules, when } from "./rule-builder.js";
// Rule evaluation
export { evaluateRules } from "./rule-engine.js";
// Structured output parsing
export {
  parseStructuredOutput,
  StructuredOutputParseError,
} from "./structured-output-parser.js";
// Tier routing
export type { TierResult } from "./tier-router.js";
export { routeThroughTiers } from "./tier-router.js";
// Engine config and types
export type {
  ConstrueFormConfig,
  ConstrueFormEngine,
  FieldComponentsMap,
  ResolveIntentOptions,
} from "./types.js";
