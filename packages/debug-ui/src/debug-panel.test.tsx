import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ConstrueFormDebugPanel } from "./debug-panel.js";

const TOGGLE_BUTTON = /ConstrueForm Debug/i;

describe("ConstrueFormDebugPanel", () => {
  it("renders without crashing when no props are provided", () => {
    render(<ConstrueFormDebugPanel />);
    screen.getByRole("button", { name: TOGGLE_BUTTON });
  });

  it("shows the status badge with the provided status", () => {
    render(<ConstrueFormDebugPanel status="resolved" />);
    screen.getByText("resolved");
  });

  it("defaults status badge to idle when status prop is omitted", () => {
    render(<ConstrueFormDebugPanel />);
    screen.getByText("idle");
  });

  it("shows model id in the header after toggling panel open", () => {
    render(<ConstrueFormDebugPanel modelId="claim" status="resolved" />);
    screen.getByText("claim");
  });

  it("shows confidence percentage in the header after passing resolution", () => {
    const resolution = {
      confidence: 0.85,
      fieldRelevance: {},
      hiddenFields: new Set<string>(),
      modelId: "claim",
      requiredFields: new Set<string>(),
      values: {},
    };
    render(<ConstrueFormDebugPanel resolution={resolution} />);
    screen.getByText("85% conf");
  });

  it("shows error message inside the expanded panel when error prop is provided", () => {
    render(
      <ConstrueFormDebugPanel error="Provider unavailable" status="error" />
    );
    fireEvent.click(screen.getByRole("button", { name: TOGGLE_BUTTON }));
    screen.getByText("Provider unavailable");
  });
});

describe("production guard", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("renders nothing when NODE_ENV is production", () => {
    vi.stubEnv("NODE_ENV", "production");
    const { container } = render(<ConstrueFormDebugPanel prompt="secret" />);
    expect(container.innerHTML).toBe("");
  });

  it("renders in production only with enableInProduction", () => {
    vi.stubEnv("NODE_ENV", "production");
    render(<ConstrueFormDebugPanel enableInProduction />);
    screen.getByRole("button", { name: TOGGLE_BUTTON });
  });
});
