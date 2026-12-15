FROM node:22-alpine AS build
WORKDIR /app
COPY package.json ./
RUN npm install --omit=dev
COPY dist ./dist

FROM gcr.io/distroless/nodejs22-debian12
WORKDIR /app
COPY --from=build /app /app
EXPOSE 3001
USER nonroot
# The server binds to loopback by default; inside a container it must listen on all interfaces.
# Keep CONSTRUE_AUTH_TOKEN set and do not publish the port beyond your internal network.
ENV CONSTRUE_HOST=0.0.0.0
CMD ["dist/cli.js"]
