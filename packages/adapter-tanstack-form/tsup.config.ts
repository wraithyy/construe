import { defineConfig } from "tsup";

export default defineConfig({
  entry: ["src/index.ts"],
  format: ["esm"],
  dts: true,
  clean: true,
  external: [
    "@tanstack/react-form",
    "react",
    "@construe/engine",
    "@construe/form",
    "@construe/shared",
  ],
});
