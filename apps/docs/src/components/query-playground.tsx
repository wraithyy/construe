import { openaiProvider } from "@construe/provider-openai";
import {
  applyToArray,
  createConstrueQuery,
  type QuerySpec,
  toAgGridFilterModel,
  toSQL,
  toTanStackTableState,
  toURLSearchParams,
} from "@construe/query";
import { useMemo, useState } from "react";
import { QUERY_DOMAINS } from "./query-demo-models.js";
import { demoQueryProvider } from "./query-demo-provider.js";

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
  textTransform: "uppercase",
  letterSpacing: 0.4,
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
    color: active ? "#fff" : "var(--sl-color-text)",
    cursor: "pointer",
    fontWeight: 500,
  };
}

function chipStyle(): React.CSSProperties {
  return {
    padding: "5px 10px",
    fontSize: 12,
    borderRadius: 999,
    border: "1px solid var(--sl-color-gray-5)",
    background: "var(--sl-color-bg-sidebar)",
    color: "var(--sl-color-accent)",
    cursor: "pointer",
  };
}

export default function QueryPlayground() {
  const [domainIndex, setDomainIndex] = useState(0);
  const [providerKind, setProviderKind] = useState<ProviderKind>("mock");
  const [apiKey, setApiKey] = useState("");
  const [input, setInput] = useState("");
  const [spec, setSpec] = useState<QuerySpec | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [resultTab, setResultTab] = useState<ResultTab>("results");

  const domain = QUERY_DOMAINS[domainIndex] ?? QUERY_DOMAINS[0];
  if (!domain) {
    throw new Error("No query domains configured");
  }

  const provider = useMemo(() => {
    if (providerKind === "openai") {
      return openaiProvider({ apiKey, dangerouslyAllowBrowser: true });
    }
    return demoQueryProvider();
  }, [providerKind, apiKey]);

  const engine = useMemo(
    () => createConstrueQuery({ model: domain.model, provider }),
    [domain.model, provider]
  );

  const handleRun = async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await engine.parse(input);
      setSpec(result);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
      setSpec(null);
    } finally {
      setLoading(false);
    }
  };

  const selectDomain = (index: number) => {
    setDomainIndex(index);
    setSpec(null);
    setError(null);
    setInput("");
  };

  const results = spec ? applyToArray(domain.dataset, spec) : [];
  const columns = domain.model.fields.map((f) => f.id);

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
        Type natural language, watch it become a safe <code>QuerySpec</code> and
        filtered results. The <strong>Mock</strong> provider runs fully offline
        — no API key needed.
      </p>

      {/* Domain switcher */}
      <div
        style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 16 }}
      >
        {QUERY_DOMAINS.map((d, i) => (
          <button
            key={d.model.id}
            onClick={() => selectDomain(i)}
            style={tabButtonStyle(i === domainIndex)}
            type="button"
          >
            {d.model.label}
          </button>
        ))}
      </div>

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
          placeholder={domain.examples[0]}
          style={fieldStyle}
          value={input}
        />
      </div>

      <div
        style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 12 }}
      >
        {domain.examples.map((ex) => (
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
          color: "#fff",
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

      {spec !== null && (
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
            The safe JS filter spec the AI produced (no SQL, no code).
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
const rows = applyToArray(products, spec); // spec = await engine.parse(input)`}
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
                {`import { toTanStackTableState } from "@construe/query";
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
                {`import { toAgGridFilterModel } from "@construe/query";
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
                {`import { toURLSearchParams } from "@construe/query";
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
