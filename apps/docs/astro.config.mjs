import react from "@astrojs/react";
import starlight from "@astrojs/starlight";
import catppuccin from "@catppuccin/starlight";
import { defineConfig } from "astro/config";
import mermaid from "astro-mermaid";
import starlightTypeDoc, { typeDocSidebarGroup } from "starlight-typedoc";

export default defineConfig({
  site: "https://wraithyy.github.io",
  base: "/IntentForm",
  vite: {
    resolve: { dedupe: ["react", "react-dom"] },
    optimizeDeps: { include: ["react", "react-dom", "react-dom/client"] },
  },
  integrations: [
    mermaid({ theme: "dark", autoTheme: true }),
    react(),
    starlight({
      title: "Construe",
      logo: {
        src: "./src/assets/logo.png",
        replacesTitle: false,
      },
      favicon: "/favicon.png",
      description:
        "Natural language → validated structured output. One engine, two products: Construe Form and Construe Query.",
      social: [
        {
          icon: "github",
          label: "GitHub",
          href: "https://github.com/wraithyy/IntentForm",
        },
      ],
      sidebar: [
        {
          label: "Start",
          items: [
            { label: "Overview", link: "/" },
            { label: "Quick Start", link: "/quick-start/" },
          ],
        },
        {
          label: "The Engine",
          items: [
            { label: "How it works", link: "/concepts/intent-flow/" },
            { label: "Models & registry", link: "/concepts/models/" },
            { label: "Providers", link: "/concepts/providers/" },
            { label: "Confidence tiers", link: "/concepts/confidence-tiers/" },
            { label: "Packages", link: "/concepts/packages/" },
            { label: "Security & keys", link: "/concepts/security/" },
            { label: "Server-side setup", link: "/concepts/server-side/" },
            {
              label: "Server integration",
              items: [
                {
                  label: "Keep API key server-side",
                  link: "/recipes/server-side-key/",
                },
                {
                  label: "TanStack Start",
                  link: "/recipes/server-tanstack-start/",
                },
                { label: "Next.js", link: "/recipes/server-next/" },
                { label: "Hono", link: "/recipes/server-hono/" },
                {
                  label: "HTTP sidecar",
                  link: "/recipes/server-http-sidecar/",
                },
                { label: "Spring Boot", link: "/recipes/server-spring/" },
              ],
            },
          ],
        },
        {
          label: "Construe Form",
          items: [
            { label: "Conditional rules", link: "/concepts/rules/" },
            {
              label: "Form adapters",
              items: [
                { label: "Overview", link: "/concepts/adapters/" },
                {
                  label: "TanStack Form",
                  link: "/recipes/adapter-tanstack-form/",
                },
                {
                  label: "React Hook Form",
                  link: "/recipes/adapter-react-hook-form/",
                },
              ],
            },
            {
              label: "UI libraries",
              items: [
                { label: "Native HTML", link: "/recipes/ui-native-html/" },
                { label: "shadcn/ui", link: "/recipes/ui-shadcn/" },
                { label: "MUI", link: "/recipes/ui-mui/" },
                { label: "Mantine", link: "/recipes/ui-mantine/" },
              ],
            },
            {
              label: "Examples",
              items: [
                { label: "Accident report", link: "/recipes/accident-report/" },
                { label: "Travel booking", link: "/recipes/travel-booking/" },
              ],
            },
            { label: "Form Playground", link: "/playground/" },
          ],
        },
        {
          label: "Construe Query",
          items: [
            { label: "Overview", link: "/concepts/query/" },
            {
              label: "Appliers",
              items: [
                { label: "Overview", link: "/query/appliers/" },
                {
                  label: "applyToArray",
                  link: "/query/appliers/apply-to-array/",
                },
                {
                  label: "toPredicate",
                  link: "/query/appliers/to-predicate/",
                },
                { label: "toSorter", link: "/query/appliers/to-sorter/" },
                { label: "toSQL", link: "/query/appliers/to-sql/" },
                {
                  label: "toTanStackTableState",
                  link: "/query/appliers/to-tanstack-table/",
                },
                {
                  label: "toAgGridFilterModel",
                  link: "/query/appliers/to-ag-grid/",
                },
                {
                  label: "toURLSearchParams",
                  link: "/query/appliers/to-url-params/",
                },
              ],
            },
            {
              label: "Example: product search",
              link: "/query/product-search/",
            },
            { label: "Query Playground", link: "/query-playground/" },
          ],
        },
        {
          label: "Reference",
          items: [typeDocSidebarGroup],
        },
      ],
      plugins: [
        catppuccin({
          dark: { flavor: "mocha", accent: "mauve" },
          light: { flavor: "latte", accent: "mauve" },
        }),
        starlightTypeDoc({
          entryPoints: [
            "../../packages/engine/src/index.ts",
            "../../packages/form/src/index.ts",
            "../../packages/query/src/index.ts",
            "../../packages/shared/src/index.ts",
          ],
          tsconfig: "./tsconfig.typedoc.json",
          output: "api",
          sidebar: {
            label: "API Reference",
            collapsed: true,
          },
          typeDocOptions: {
            name: "Construe API",
            skipErrorChecking: true,
            entryPointStrategy: "resolve",
          },
        }),
      ],
      customCss: ["./src/styles/custom.css"],
      components: {
        Hero: "./src/components/hero.astro",
      },
      head: [
        {
          tag: "link",
          attrs: { rel: "preconnect", href: "https://fonts.googleapis.com" },
        },
        {
          tag: "link",
          attrs: {
            rel: "preconnect",
            href: "https://fonts.gstatic.com",
            crossorigin: true,
          },
        },
        {
          tag: "link",
          attrs: {
            rel: "stylesheet",
            href: "https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,500;12..96,700;12..96,800&family=Outfit:wght@400;500;600&family=JetBrains+Mono:wght@400;600&display=swap",
          },
        },
      ],
    }),
  ],
});
