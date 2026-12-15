import { type AiProvider, createConstrueForm } from "@construe/engine";
import type { FieldComponents, FieldRendererProps } from "@construe/form";
import { ConstrueForm } from "@construe/form";
import { openaiProvider } from "@construe/provider-openai";
import { useMemo, useState } from "react";
import { EXAMPLE_INTENTS, MODELS } from "./form-demo-models.js";
import { demoFormProvider } from "./form-demo-provider.js";

const fieldStyle: React.CSSProperties = {
  width: "100%",
  padding: "8px 12px",
  borderRadius: "6px",
  border: "1px solid var(--sl-color-gray-4)",
  background: "var(--sl-color-bg)",
  color: "var(--sl-color-text)",
  fontSize: "14px",
  boxSizing: "border-box",
};

const labelStyle: React.CSSProperties = {
  display: "block",
  marginBottom: "4px",
  fontSize: "13px",
  fontWeight: 500,
  color: "var(--sl-color-text)",
};

const wrapStyle: React.CSSProperties = { marginBottom: "16px" };

function TextField({ field, value, onChange, required }: FieldRendererProps) {
  return (
    <div style={wrapStyle}>
      <label htmlFor={field.id} style={labelStyle}>
        {field.label}
        {required && (
          <span style={{ color: "var(--sl-color-red)", marginLeft: "2px" }}>
            *
          </span>
        )}
      </label>
      <input
        id={field.id}
        onChange={(e) => onChange(e.target.value)}
        style={fieldStyle}
        type="text"
        value={(value as string) ?? ""}
      />
    </div>
  );
}

function TextareaField({
  field,
  value,
  onChange,
  required,
}: FieldRendererProps) {
  return (
    <div style={wrapStyle}>
      <label htmlFor={field.id} style={labelStyle}>
        {field.label}
        {required && (
          <span style={{ color: "var(--sl-color-red)", marginLeft: "2px" }}>
            *
          </span>
        )}
      </label>
      <textarea
        id={field.id}
        onChange={(e) => onChange(e.target.value)}
        rows={3}
        style={{ ...fieldStyle, resize: "vertical" }}
        value={(value as string) ?? ""}
      />
    </div>
  );
}

function SelectField({ field, value, onChange, required }: FieldRendererProps) {
  return (
    <div style={wrapStyle}>
      <label htmlFor={field.id} style={labelStyle}>
        {field.label}
        {required && (
          <span style={{ color: "var(--sl-color-red)", marginLeft: "2px" }}>
            *
          </span>
        )}
      </label>
      <select
        id={field.id}
        onChange={(e) => onChange(e.target.value)}
        style={fieldStyle}
        value={(value as string) ?? ""}
      >
        <option value="">Select…</option>
        {field.options?.map((opt) => (
          <option key={opt.value} value={opt.value}>
            {opt.label}
          </option>
        ))}
      </select>
    </div>
  );
}

function DateField({ field, value, onChange, required }: FieldRendererProps) {
  return (
    <div style={wrapStyle}>
      <label htmlFor={field.id} style={labelStyle}>
        {field.label}
        {required && (
          <span style={{ color: "var(--sl-color-red)", marginLeft: "2px" }}>
            *
          </span>
        )}
      </label>
      <input
        id={field.id}
        onChange={(e) => onChange(e.target.value)}
        style={fieldStyle}
        type="date"
        value={(value as string) ?? ""}
      />
    </div>
  );
}

const components: FieldComponents = {
  text: TextField,
  textarea: TextareaField,
  select: SelectField,
  date: DateField,
  email: TextField,
  phone: TextField,
  number: ({ field, value, onChange, required }: FieldRendererProps) => (
    <div style={wrapStyle}>
      <label htmlFor={field.id} style={labelStyle}>
        {field.label}
        {required && (
          <span style={{ color: "var(--sl-color-red)", marginLeft: "2px" }}>
            *
          </span>
        )}
      </label>
      <input
        id={field.id}
        onChange={(e) => onChange(e.target.value)}
        style={fieldStyle}
        type="number"
        value={(value as string) ?? ""}
      />
    </div>
  ),
};

type ProviderKind = "mock" | "openai";

/** Reads the model id out of a provider envelope without trusting its shape. */
function modelIdOf(data: unknown): string | undefined {
  if (typeof data === "object" && data !== null && "model" in data) {
    return typeof data.model === "string" ? data.model : undefined;
  }
  return;
}

/** Wraps a provider so the playground can show which form the engine was told to use. */
function observed(
  inner: AiProvider,
  onPick: (modelId: string | undefined) => void
): AiProvider {
  return {
    async generateStructured(input) {
      const output = await inner.generateStructured(input);
      onPick(modelIdOf(output.data));
      return output;
    },
  };
}

export default function Playground() {
  const [providerKind, setProviderKind] = useState<ProviderKind>("mock");
  const [apiKey, setApiKey] = useState("");
  const [pickedId, setPickedId] = useState<string>();
  const [intent, setIntent] = useState("");
  const [activeIntent, setActiveIntent] = useState("");

  const canRun = providerKind === "mock" || apiKey.trim().length > 0;

  const engine = useMemo(() => {
    if (providerKind === "openai" && !apiKey.trim()) {
      return null;
    }
    const provider =
      providerKind === "openai"
        ? openaiProvider({
            apiKey: apiKey.trim(),
            dangerouslyAllowBrowser: true,
          })
        : demoFormProvider();
    // Every model is registered; the engine, not the visitor, picks the form.
    return createConstrueForm({
      provider: observed(provider, setPickedId),
      models: MODELS,
    });
  }, [providerKind, apiKey]);

  const pickedModel = MODELS.find((m) => m.id === pickedId);

  const handleGenerate = () => {
    if (!(intent.trim() && engine)) {
      return;
    }
    setPickedId(undefined);
    setActiveIntent(intent.trim());
  };

  const handleExampleClick = (exampleIntent: string) => {
    setIntent(exampleIntent);
    setActiveIntent("");
  };

  const sectionStyle: React.CSSProperties = { marginBottom: "20px" };
  const hintStyle: React.CSSProperties = {
    fontSize: "12px",
    color: "var(--sl-color-gray-3)",
    marginTop: "4px",
  };
  const inputStyle: React.CSSProperties = { ...fieldStyle, marginTop: "4px" };

  return (
    <div style={{ maxWidth: "680px", margin: "0 auto" }}>
      <div
        style={{
          padding: "16px",
          borderRadius: "8px",
          border: "1px solid var(--sl-color-gray-5)",
          background: "var(--sl-color-bg-sidebar)",
          marginBottom: "24px",
        }}
      >
        <div style={sectionStyle}>
          <label htmlFor="pg-provider" style={labelStyle}>
            Provider
          </label>
          <select
            id="pg-provider"
            onChange={(e) =>
              setProviderKind(e.target.value === "openai" ? "openai" : "mock")
            }
            style={inputStyle}
            value={providerKind}
          >
            <option value="mock">Mock (offline, default)</option>
            <option value="openai">OpenAI</option>
          </select>
          {providerKind === "openai" ? (
            <>
              <input
                aria-label="OpenAI API key"
                onChange={(e) => setApiKey(e.target.value)}
                placeholder="sk-..."
                style={{ ...inputStyle, marginTop: "8px" }}
                type="password"
                value={apiKey}
              />
              <p style={hintStyle}>
                Stays in this browser tab only. Never sent anywhere except
                OpenAI directly.
              </p>
            </>
          ) : (
            <p style={hintStyle}>
              Keyword matching, no network. It picks the form and fills what it
              can spot; a real model fills far more.
            </p>
          )}
        </div>

        <div style={sectionStyle}>
          <label htmlFor="pg-intent" style={labelStyle}>
            Intent
          </label>
          <div
            style={{
              display: "flex",
              flexWrap: "wrap",
              gap: "6px",
              marginBottom: "8px",
            }}
          >
            {EXAMPLE_INTENTS.map((ex) => (
              <button
                key={ex.label}
                onClick={() => handleExampleClick(ex.intent)}
                style={{
                  fontSize: "12px",
                  color: "var(--sl-color-text)",
                  background: "var(--sl-color-bg-sidebar)",
                  border: "1px solid var(--sl-color-gray-5)",
                  borderRadius: "999px",
                  cursor: "pointer",
                  padding: "3px 10px",
                }}
                type="button"
              >
                {ex.label}
              </button>
            ))}
          </div>
          <textarea
            id="pg-intent"
            onChange={(e) => setIntent(e.target.value)}
            placeholder="Describe your situation in plain language…"
            rows={3}
            style={{ ...inputStyle, resize: "vertical" }}
            value={intent}
          />
        </div>

        <button
          disabled={!(canRun && intent.trim())}
          onClick={handleGenerate}
          style={{
            padding: "10px 20px",
            background: "var(--sl-color-accent)",
            color: "var(--c-on-accent)",
            border: "none",
            borderRadius: "6px",
            cursor: canRun && intent.trim() ? "pointer" : "not-allowed",
            opacity: canRun && intent.trim() ? 1 : 0.5,
            fontWeight: 600,
            fontSize: "14px",
          }}
          type="button"
        >
          Generate Form
        </button>
      </div>

      {engine && activeIntent && (
        <div
          style={{
            padding: "24px",
            borderRadius: "8px",
            border: "1px solid var(--c-line-strong)",
          }}
        >
          <p
            style={{
              fontSize: "12px",
              color: "var(--sl-color-gray-3)",
              marginBottom: "16px",
              marginTop: 0,
            }}
          >
            Form pre-filled from: "{activeIntent}"
          </p>
          <p
            aria-live="polite"
            style={{ fontSize: "14px", margin: "0 0 16px" }}
          >
            {pickedModel ? (
              <>
                Picked form: <strong>{pickedModel.label}</strong>, out of{" "}
                {MODELS.length} registered.
              </>
            ) : (
              "Choosing a form…"
            )}
          </p>
          <ConstrueForm
            components={components}
            engine={engine}
            prompt={activeIntent}
          />
        </div>
      )}
    </div>
  );
}
