import { defineConfig } from "tsup";

export default defineConfig({
  entry: ["src/index.ts", "src/cli.ts"],
  format: ["esm"],
  dts: true,
  clean: true,
  external: [
    "@construe/provider-openai",
    "@construe/provider-anthropic",
    "@construe/provider-google",
    "@construe/provider-ollama",
    "@construe/engine",
    "@construe/server",
    "@construe/shared",
  ],
});
