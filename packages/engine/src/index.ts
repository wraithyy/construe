// Core engine creation

// Re-export from shared for convenience
// Tier routing
export type {
  InferSchemaOutput,
  TierAttempt,
  TierEscalationReason,
} from "@construe/shared";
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
export {
  buildSystemPrompt,
  ENVELOPE_JSON_SCHEMA,
  sanitizePromptString,
} from "./prompt.js";
// Provider authoring helpers
export type {
  ProviderCallContext,
  ProviderCallOptions,
  ProviderCallResult,
} from "./provider-call.js";
export {
  abortable,
  isTransientError,
  redactSecrets,
  runProviderCall,
} from "./provider-call.js";
export type { ProviderRouting } from "./provider-routing.js";
export {
  confidenceOf,
  resolveWithProviders,
  validateProviderRouting,
} from "./provider-routing.js";
// Rule builder
export type { RuleThen } from "./rule-builder.js";
export { rules, when } from "./rule-builder.js";
// Rule evaluation
export { evaluateRules } from "./rule-engine.js";
// Structured output parsing
export {
  parseModelText,
  parseStructuredOutput,
  StructuredOutputParseError,
} from "./structured-output-parser.js";
export type { TierCheck, TierResult } from "./tier-router.js";
export { routeThroughTiers } from "./tier-router.js";
// Engine config and types
export type {
  ConstrueFormConfig,
  ConstrueFormEngine,
  FieldComponentsMap,
  ResolveIntentOptions,
} from "./types.js";
