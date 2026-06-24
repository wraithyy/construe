import react from "@astrojs/react";
import starlight from "@astrojs/starlight";
import catppuccin from "@catppuccin/starlight";
import { defineConfig } from "astro/config";
import mermaid from "astro-mermaid";
import starlightTypeDoc, { typeDocSidebarGroup } from "starlight-typedoc";

export default defineConfig({
  site: "https://wraithyy.github.io",
  base: "/IntentForm",
  redirects: {
    "/concepts/intent-flow/": "/IntentForm/engine/intent-flow/",
    "/concepts/models/": "/IntentForm/engine/models/",
    "/concepts/providers/": "/IntentForm/engine/providers/",
    "/concepts/confidence-tiers/": "/IntentForm/engine/confidence-tiers/",
    "/concepts/packages/": "/IntentForm/engine/packages/",
    "/concepts/rules/": "/IntentForm/form/rules/",
    "/concepts/adapters/": "/IntentForm/form/adapters/",
    "/concepts/query/": "/IntentForm/query/overview/",
    "/concepts/security/": "/IntentForm/deploy/security/",
    "/concepts/server-side/": "/IntentForm/deploy/server-side/",
    "/recipes/adapter-tanstack-form/": "/IntentForm/form/adapter-tanstack-form/",
    "/recipes/adapter-react-hook-form/": "/IntentForm/form/adapter-react-hook-form/",
    "/recipes/ui-native-html/": "/IntentForm/form/ui-native-html/",
    "/recipes/ui-shadcn/": "/IntentForm/form/ui-shadcn/",
    "/recipes/ui-mui/": "/IntentForm/form/ui-mui/",
    "/recipes/ui-mantine/": "/IntentForm/form/ui-mantine/",
    "/recipes/accident-report/": "/IntentForm/form/accident-report/",
    "/recipes/travel-booking/": "/IntentForm/form/travel-booking/",
    "/playground/": "/IntentForm/form/playground/",
    "/recipes/server-side-key/": "/IntentForm/deploy/server-side-key/",
    "/recipes/server-tanstack-start/": "/IntentForm/deploy/server-tanstack-start/",
    "/recipes/server-next/": "/IntentForm/deploy/server-next/",
    "/recipes/server-hono/": "/IntentForm/deploy/server-hono/",
    "/recipes/server-http-sidecar/": "/IntentForm/deploy/server-http-sidecar/",
    "/recipes/server-spring/": "/IntentForm/deploy/server-spring/",
    "/query-playground/": "/IntentForm/query/playground/",
  },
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
            { label: "Why Construe", link: "/why/" },
            { label: "Quick Start", link: "/quick-start/" },
          ],
        },
        {
          label: "The Engine",
          items: [
            { label: "How it works", link: "/engine/intent-flow/" },
            { label: "Models & registry", link: "/engine/models/" },
            { label: "Providers", link: "/engine/providers/" },
            { label: "Confidence tiers", link: "/engine/confidence-tiers/" },
            { label: "Packages", link: "/engine/packages/" },
          ],
        },
        {
          label: "Construe Form",
          items: [
            { label: "Overview", link: "/form/overview/" },
            { label: "Conditional rules", link: "/form/rules/" },
            {
              label: "Form adapters",
              items: [
                { label: "Overview", link: "/form/adapters/" },
                {
                  label: "TanStack Form",
                  link: "/form/adapter-tanstack-form/",
                },
                {
                  label: "React Hook Form",
                  link: "/form/adapter-react-hook-form/",
                },
              ],
            },
            {
              label: "UI libraries",
              items: [
                { label: "Native HTML", link: "/form/ui-native-html/" },
                { label: "shadcn/ui", link: "/form/ui-shadcn/" },
                { label: "MUI", link: "/form/ui-mui/" },
                { label: "Mantine", link: "/form/ui-mantine/" },
              ],
            },
            {
              label: "Examples",
              items: [
                { label: "Accident report", link: "/form/accident-report/" },
                { label: "Travel booking", link: "/form/travel-booking/" },
              ],
            },
            { label: "Form Playground", link: "/form/playground/" },
          ],
        },
        {
          label: "Construe Query",
          items: [
            { label: "Overview", link: "/query/overview/" },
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
            { label: "Query Playground", link: "/query/playground/" },
          ],
        },
        {
          label: "Deployment & Security",
          items: [
            { label: "Security & keys", link: "/deploy/security/" },
            { label: "Server-side setup", link: "/deploy/server-side/" },
            {
              label: "Server integration",
              items: [
                {
                  label: "Keep API key server-side",
                  link: "/deploy/server-side-key/",
                },
                {
                  label: "TanStack Start",
                  link: "/deploy/server-tanstack-start/",
                },
                { label: "Next.js", link: "/deploy/server-next/" },
                { label: "Hono", link: "/deploy/server-hono/" },
                {
                  label: "HTTP sidecar",
                  link: "/deploy/server-http-sidecar/",
                },
                { label: "Spring Boot", link: "/deploy/server-spring/" },
              ],
            },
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
