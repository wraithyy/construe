import react from "@astrojs/react";
import starlight from "@astrojs/starlight";
import { defineConfig } from "astro/config";
import mermaid from "astro-mermaid";
import starlightTypeDoc, { typeDocSidebarGroup } from "starlight-typedoc";

const base = "/construe";

// Content links are written root-absolute ("/engine/models/"); Astro does not
// apply `base` to markdown links, so without this they 404 on GitHub Pages.
const withBase = (href) =>
  typeof href === "string" &&
  href.startsWith("/") &&
  !href.startsWith("//") &&
  !href.startsWith(`${base}/`)
    ? base + href
    : href;

const rehypeBaseLinks = () => {
  const walk = (node) => {
    if (node.type === "element" && node.tagName === "a") {
      node.properties.href = withBase(node.properties.href);
    }
    // MDX components such as <LinkCard href="/..." />
    for (const attr of node.attributes ?? []) {
      if (attr.name === "href") {
        attr.value = withBase(attr.value);
      }
    }
    for (const child of node.children ?? []) {
      walk(child);
    }
  };
  return walk;
};

export default defineConfig({
  site: "https://wraithyy.github.io",
  base,
  markdown: { rehypePlugins: [rehypeBaseLinks] },
  redirects: {
    "/concepts/intent-flow/": "/construe/engine/intent-flow/",
    "/concepts/models/": "/construe/engine/models/",
    "/concepts/providers/": "/construe/engine/providers/",
    "/concepts/confidence-tiers/": "/construe/engine/confidence-tiers/",
    "/concepts/packages/": "/construe/engine/packages/",
    "/concepts/rules/": "/construe/form/rules/",
    "/concepts/adapters/": "/construe/form/adapters/",
    "/concepts/query/": "/construe/query/overview/",
    "/concepts/security/": "/construe/deploy/security/",
    "/concepts/server-side/": "/construe/deploy/server-side/",
    "/recipes/adapter-tanstack-form/": "/construe/form/adapter-tanstack-form/",
    "/recipes/adapter-react-hook-form/":
      "/construe/form/adapter-react-hook-form/",
    "/recipes/ui-native-html/": "/construe/form/ui-native-html/",
    "/recipes/ui-shadcn/": "/construe/form/ui-shadcn/",
    "/recipes/ui-mui/": "/construe/form/ui-mui/",
    "/recipes/ui-mantine/": "/construe/form/ui-mantine/",
    "/recipes/accident-report/": "/construe/form/accident-report/",
    "/recipes/travel-booking/": "/construe/form/travel-booking/",
    "/playground/": "/construe/form/playground/",
    "/recipes/server-side-key/": "/construe/deploy/server-side-key/",
    "/recipes/server-tanstack-start/":
      "/construe/deploy/server-tanstack-start/",
    "/recipes/server-next/": "/construe/deploy/server-next/",
    "/recipes/server-hono/": "/construe/deploy/server-hono/",
    "/recipes/server-http-sidecar/": "/construe/deploy/server-http-sidecar/",
    "/recipes/server-spring/": "/construe/deploy/server-spring/",
    "/query-playground/": "/construe/query/playground/",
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
        light: "./src/assets/logo-light.svg",
        dark: "./src/assets/logo-dark.svg",
        replacesTitle: false,
      },
      favicon: "/favicon.svg",
      expressiveCode: {
        themes: ["github-dark-default", "github-light-default"],
        styleOverrides: { borderRadius: "6px" },
      },
      description:
        "Natural language → validated structured output. One engine, two products: Construe Form and Construe Query.",
      social: [
        {
          icon: "github",
          label: "GitHub",
          href: "https://github.com/wraithyy/construe",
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
            { label: "Extras", link: "/engine/extras/" },
            { label: "Errors & timeouts", link: "/engine/errors/" },
            { label: "Packages", link: "/engine/packages/" },
          ],
        },
        {
          label: "Construe Form",
          items: [
            { label: "Overview", link: "/form/overview/" },
            { label: "Conditional rules", link: "/form/rules/" },
            { label: "Live suggestions", link: "/form/suggestions/" },
            { label: "Without React", link: "/form/headless/" },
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
            { label: "Over HTTP", link: "/query/server/" },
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
          typeDoc: {
            name: "Construe API",
            // starlight-typedoc drops every per-module README.md when there are
            // several entry points, but the root page still links to them.
            // A name other than README keeps the module pages; "index" would
            // not do, because the links would then point at ".../index/".
            entryFileName: "overview",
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
            href: "https://fonts.googleapis.com/css2?family=IBM+Plex+Sans:wght@400;500;600&family=IBM+Plex+Mono:wght@400;500&display=swap",
          },
        },
      ],
    }),
  ],
});
