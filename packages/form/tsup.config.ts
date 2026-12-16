import { defineConfig } from "tsup";

export default defineConfig({
  entry: ["src/index.ts"],
  format: ["esm"],
  dts: true,
  clean: true,
  jsx: "react-jsx",
  external: [
    "react",
    "react-dom",
    "@construe/engine",
    "@construe/form-core",
    "@construe/shared",
  ],
});
