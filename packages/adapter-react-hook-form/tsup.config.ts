import { defineConfig } from "tsup";

export default defineConfig({
  entry: ["src/index.ts"],
  format: ["esm"],
  dts: true,
  clean: true,
  external: [
    "react",
    "react-hook-form",
    "@construe/engine",
    "@construe/form",
    "@construe/shared",
  ],
});
