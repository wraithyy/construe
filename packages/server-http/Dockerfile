# Build from the monorepo root:
#   docker build -f packages/server-http/Dockerfile -t construe/server-http .
# Image tags below are mutable: operators should pin base images by digest
# (image:tag@sha256:...) in their own registry/CI before production use.

FROM node:22-bookworm-slim AS build
RUN corepack enable && corepack prepare pnpm@10 --activate
WORKDIR /repo
ENV CI=true
COPY . .
RUN pnpm install --frozen-lockfile
RUN pnpm --filter @construe/server-http... build \
 && pnpm --filter @construe/provider-openai build
# --legacy: pnpm 10 only deploys workspaces with inject-workspace-packages=true otherwise.
RUN pnpm --filter @construe/server-http --prod deploy --legacy /out
# The OpenAI provider and its SDK are an optional peer of server-http, so deploy
# --prod omits them. Other providers: copy and install them the same way.
RUN cp -r packages/provider-openai /out/node_modules/@construe/provider-openai \
 && rm -rf /out/node_modules/@construe/provider-openai/node_modules \
 && mkdir /sdk && npm install --prefix /sdk --ignore-scripts openai@^4.55.4 \
 && cp -rn /sdk/node_modules/. /out/node_modules/

FROM gcr.io/distroless/nodejs22-debian12
WORKDIR /app
COPY --from=build /out /app
EXPOSE 3001
USER nonroot
# The server binds to loopback by default; inside a container it must listen on all interfaces.
# CONSTRUE_AUTH_TOKEN (32+ chars) is mandatory; do not publish the port beyond your internal network.
ENV CONSTRUE_HOST=0.0.0.0
CMD ["dist/cli.js"]
