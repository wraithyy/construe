import type { IntentResolution } from "@construe/shared";

export interface ConstrueFormDebugPanelProps {
  confidence?: number;
  /** Render in production builds; off by default because the panel shows prompts and model metadata. */
  enableInProduction?: boolean;
  error?: string | null;
  fieldRelevance?: Record<string, number>;
  hiddenFields?: ReadonlySet<string>;
  latencyMs?: number;
  modelId?: string;
  prompt?: string;
  providerUsed?: string;
  requiredFields?: ReadonlySet<string>;
  resolution?: IntentResolution | null;
  status?: "idle" | "loading" | "resolved" | "error";
  tierSelected?: string;
  tokensIn?: number;
  tokensOut?: number;
  values?: Record<string, unknown>;
}
