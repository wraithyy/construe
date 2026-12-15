import { openaiProvider } from "@construe/provider-openai";
import {
  applyToArray,
  createConstrueQuery,
  type QueryResolution,
  toSQL,
} from "@construe/query";
import { useMemo, useState } from "react";
import { QUERY_DOMAINS, type QueryDomain } from "./query-demo-models.js";
import { demoQueryProvider } from "./query-demo-provider.js";
import {
  toAgGridFilterModel,
  toTanStackTableState,
  toURLSearchParams,
} from "./query-recipes.js";

/**
 * Construe Query Playground island for the docs site.
 *
 * MIRRORS apps/playground/src/query-demo.tsx, restyled with Starlight CSS
 * variables (instead of hardcoded colors) so it matches the docs theme and
 * works in both light and dark mode. Defaults to the offline Mock provider so
 * the published static docs run with no API key.
 */

type ProviderKind = "mock" | "openai";
type ResultTab = "results" | "sql" | "tanstack" | "aggrid" | "url";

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

const codeBlockStyle: React.CSSProperties = {
  background: "var(--sl-color-bg-sidebar)",
  border: "1px solid var(--sl-color-gray-5)",
  padding: 16,
  borderRadius: 6,
  overflow: "auto",
  fontSize: 12,
  lineHeight: 1.6,
  margin: 0,
  color: "var(--sl-color-text)",
  fontFamily:
    "var(--__sl-font-mono, ui-monospace, SFMono-Regular, Menlo, monospace)",
};

const snippetStyle: React.CSSProperties = {
  ...codeBlockStyle,
  background: "var(--sl-color-gray-7, #1a1a1a)",
  marginBottom: 8,
};

const captionStyle: React.CSSProperties = {
  margin: "0 0 6px",
  fontSize: 12,
  fontWeight: 600,
  color: "var(--sl-color-gray-3)",
};

function tabButtonStyle(active: boolean): React.CSSProperties {
  return {
    padding: "6px 14px",
    fontSize: 13,
    borderRadius: 6,
    border: active
      ? "1px solid var(--sl-color-accent)"
      : "1px solid var(--sl-color-gray-5)",
    background: active
      ? "var(--sl-color-accent)"
      : "var(--sl-color-bg-sidebar)",
    color: active ? "var(--c-on-accent)" : "var(--sl-color-text)",
    cursor: "pointer",
    fontWeight: 500,
  };
}

/** A registered table; highlighted once the engine has picked it. */
function tableTagStyle(picked: boolean): React.CSSProperties {
  return {
    padding: "4px 10px",
    borderRadius: 4,
    border: picked
      ? "1px solid var(--sl-color-accent)"
      : "1px solid var(--sl-color-gray-5)",
    color: picked ? "var(--sl-color-white)" : "var(--sl-color-gray-3)",
    fontWeight: picked ? 600 : 400,
  };
}

const QUERY_MODELS = QUERY_DOMAINS.map((d) => d.model);

/** The registered tables. Informational: the engine does the choosing. */
function TableTags({ picked }: { picked: QueryDomain | undefined }) {
  return (
    <div
      style={{
        display: "flex",
        gap: 8,
        flexWrap: "wrap",
        alignItems: "center",
        marginBottom: 16,
        fontSize: 13,
        color: "var(--sl-color-gray-3)",
      }}
    >
      <span>{picked ? "Picked table" : "Tables it can pick from"}</span>
      {QUERY_DOMAINS.map((d) => (
        <span key={d.model.id} style={tableTagStyle(d === picked)}>
          {d.model.label}
        </span>
      ))}
    </div>
  );
}

// Two examples per table, mixed, so nothing hints at which table to expect.
const EXAMPLES = QUERY_DOMAINS.flatMap((d) => d.examples.slice(0, 2));

function chipStyle(): React.CSSProperties {
  return {
    padding: "5px 10px",
    fontSize: 12,
    borderRadius: 999,
    border: "1px solid var(--sl-color-gray-5)",
    background: "var(--sl-color-bg-sidebar)",
    color: "var(--sl-color-text)",
    cursor: "pointer",
  };
}

export default function QueryPlayground() {
  const [providerKind, setProviderKind] = useState<ProviderKind>("mock");
  const [apiKey, setApiKey] = useState("");
  const [input, setInput] = useState("");
  const [resolution, setResolution] = useState<QueryResolution | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [resultTab, setResultTab] = useState<ResultTab>("results");

  // The engine picks the table: every domain model is registered and the
  // resolution says which one the input matched.
  const spec = resolution?.spec ?? null;
  const domain = resolution
    ? QUERY_DOMAINS.find((d) => d.model.id === resolution.modelId)
    : undefined;

  const provider = useMemo(() => {
    if (providerKind === "openai") {
      return openaiProvider({ apiKey, dangerouslyAllowBrowser: true });
    }
    return demoQueryProvider();
  }, [providerKind, apiKey]);

  const engine = useMemo(
    () => createConstrueQuery({ models: QUERY_MODELS, provider }),
    [provider]
  );

  const handleRun = async () => {
    setLoading(true);
    setError(null);
    try {
      setResolution(await engine.resolve(input));
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
      setResolution(null);
    } finally {
      setLoading(false);
    }
  };

  const results = spec && domain ? applyToArray(domain.dataset, spec) : [];
  const columns = domain ? domain.model.fields.map((f) => f.id) : [];

  const canRun = providerKind === "mock" || apiKey.trim().length > 0;

  return (
    <div style={{ maxWidth: "760px", margin: "0 auto" }}>
      <p
        style={{
          margin: "0 0 20px",
          color: "var(--sl-color-gray-3)",
          fontSize: 14,
        }}
      >
        Type a question in plain language. The engine picks the table it is
        about, then turns it into a safe <code>QuerySpec</code> and filtered
        results. The <strong>Mock</strong> provider runs fully offline, no API
        key needed.
      </p>

      <TableTags picked={domain} />

      {/* Provider toggle */}
      <div
        style={{
          display: "flex",
          gap: 12,
          alignItems: "center",
          marginBottom: 16,
          flexWrap: "wrap",
        }}
      >
        <label style={{ ...labelStyle, marginBottom: 0 }}>
          Provider:{" "}
          <select
            onChange={(e) =>
              setProviderKind(e.target.value === "openai" ? "openai" : "mock")
            }
            style={{ ...fieldStyle, width: "auto", display: "inline-block" }}
            value={providerKind}
          >
            <option value="mock">Mock (offline, default)</option>
            <option value="openai">OpenAI</option>
          </select>
        </label>
        {providerKind === "openai" && (
          <input
            onChange={(e) => setApiKey(e.target.value)}
            placeholder="sk-..."
            style={{ ...fieldStyle, flex: 1, minWidth: 200 }}
            type="password"
            value={apiKey}
          />
        )}
      </div>

      {/* Input + chips */}
      <div style={{ marginBottom: 8 }}>
        <input
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && canRun) {
              handleRun();
            }
          }}
          placeholder={EXAMPLES[0]}
          style={fieldStyle}
          value={input}
        />
      </div>

      <div
        style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 12 }}
      >
        {EXAMPLES.map((ex) => (
          <button
            key={ex}
            onClick={() => setInput(ex)}
            style={chipStyle()}
            type="button"
          >
            {ex}
          </button>
        ))}
      </div>

      <button
        disabled={loading || !canRun}
        onClick={handleRun}
        style={{
          padding: "10px 24px",
          fontSize: 14,
          borderRadius: 6,
          background: "var(--sl-color-accent)",
          color: "var(--c-on-accent)",
          border: "none",
          cursor: loading || !canRun ? "not-allowed" : "pointer",
          opacity: loading || !canRun ? 0.5 : 1,
          fontWeight: 600,
        }}
        type="button"
      >
        {loading ? "Running…" : "Run"}
      </button>

      {error !== null && (
        <p
          style={{ marginTop: 16, color: "var(--sl-color-red)", fontSize: 14 }}
        >
          Error: {error}
        </p>
      )}

      {spec !== null && domain && (
        <div style={{ marginTop: 24 }}>
          <h3 style={{ margin: "0 0 8px", fontSize: 15, fontWeight: 600 }}>
            QuerySpec (confidence {spec.confidence.toFixed(2)})
          </h3>
          <p
            style={{
              margin: "0 0 8px",
              fontSize: 13,
              color: "var(--sl-color-gray-3)",
            }}
          >
            The safe filter spec the AI produced for the {domain.model.label}{" "}
            table (no SQL, no code).
          </p>
          <pre style={codeBlockStyle}>{JSON.stringify(spec, null, 2)}</pre>

          <div style={{ display: "flex", gap: 8, margin: "24px 0 12px" }}>
            <button
              onClick={() => setResultTab("results")}
              style={tabButtonStyle(resultTab === "results")}
              type="button"
            >
              Results
            </button>
            <button
              onClick={() => setResultTab("sql")}
              style={tabButtonStyle(resultTab === "sql")}
              type="button"
            >
              SQL
            </button>
            <button
              onClick={() => setResultTab("tanstack")}
              style={tabButtonStyle(resultTab === "tanstack")}
              type="button"
            >
              TanStack Table
            </button>
            <button
              onClick={() => setResultTab("aggrid")}
              style={tabButtonStyle(resultTab === "aggrid")}
              type="button"
            >
              AG Grid
            </button>
            <button
              onClick={() => setResultTab("url")}
              style={tabButtonStyle(resultTab === "url")}
              type="button"
            >
              URL
            </button>
          </div>

          {resultTab === "results" && (
            <div>
              <p style={captionStyle}>The code that produced this</p>
              <pre style={snippetStyle}>
                {`import { applyToArray } from "@construe/query";
const { modelId, spec } = await engine.resolve(input);
const result = applyToArray(rowsByTable[modelId], spec);`}
              </pre>
              <p style={captionStyle}>Or, as composable predicate + sorter</p>
              <pre style={snippetStyle}>
                {`import { toPredicate, toSorter, applyToArray } from "@construe/query";
const rows = products.filter(toPredicate(spec)).sort(toSorter(spec));
// equivalent to: applyToArray(products, spec)`}
              </pre>
              <p
                style={{
                  margin: "0 0 8px",
                  fontSize: 13,
                  color: "var(--sl-color-gray-3)",
                }}
              >
                {results.length} of {domain.dataset.length} rows
              </p>
              <div style={{ overflowX: "auto" }}>
                <table
                  style={{
                    borderCollapse: "collapse",
                    width: "100%",
                    fontSize: 13,
                  }}
                >
                  <thead>
                    <tr>
                      {columns.map((col) => (
                        <th
                          key={col}
                          style={{
                            textAlign: "left",
                            padding: "8px 10px",
                            borderBottom: "2px solid var(--sl-color-gray-5)",
                            fontWeight: 600,
                          }}
                        >
                          {col}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {results.map((row) => (
                      <tr key={JSON.stringify(row)}>
                        {columns.map((col) => (
                          <td
                            key={col}
                            style={{
                              padding: "8px 10px",
                              borderBottom: "1px solid var(--sl-color-gray-6)",
                            }}
                          >
                            {String(
                              (row as Record<string, unknown>)[col] ?? ""
                            )}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {resultTab === "sql" && (
            <div>
              <p style={captionStyle}>The code that produced this</p>
              <pre style={snippetStyle}>
                {`import { toSQL } from "@construe/query";
const { text, params } = toSQL(spec, { dialect: "postgres", table: "${domain.model.id}" });`}
              </pre>
              <pre style={codeBlockStyle}>
                {(() => {
                  const sql = toSQL(spec, {
                    dialect: "postgres",
                    table: domain.model.id,
                  });
                  return `${sql.text}\n\nparams: ${JSON.stringify(sql.params)}`;
                })()}
              </pre>
            </div>
          )}

          {resultTab === "tanstack" && (
            <div>
              <p style={captionStyle}>The code that produced this</p>
              <pre style={snippetStyle}>
                {`import { toTanStackTableState } from "./query-recipes";
const { columnFilters, sorting } = toTanStackTableState(spec);`}
              </pre>
              <pre style={codeBlockStyle}>
                {JSON.stringify(toTanStackTableState(spec), null, 2)}
              </pre>
            </div>
          )}

          {resultTab === "aggrid" && (
            <div>
              <p style={captionStyle}>The code that produced this</p>
              <pre style={snippetStyle}>
                {`import { toAgGridFilterModel } from "./query-recipes";
const { filterModel, sortModel } = toAgGridFilterModel(spec);`}
              </pre>
              <pre style={codeBlockStyle}>
                {JSON.stringify(toAgGridFilterModel(spec), null, 2)}
              </pre>
            </div>
          )}

          {resultTab === "url" && (
            <div>
              <p style={captionStyle}>The code that produced this</p>
              <pre style={snippetStyle}>
                {`import { toURLSearchParams } from "./query-recipes";
const params = toURLSearchParams(spec);`}
              </pre>
              <pre style={codeBlockStyle}>
                {`?${toURLSearchParams(spec).toString()}`}
              </pre>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
