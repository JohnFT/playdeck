# Build context: repository root (the app imports ../../packages).
FROM node:22-alpine AS build
WORKDIR /repo
COPY packages ./packages
COPY apps/web/package*.json ./apps/web/
RUN cd apps/web && npm ci
COPY apps/web ./apps/web
RUN cd apps/web && npx ng build

FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production PORT=4000
COPY --from=build /repo/apps/web/dist/web ./dist/web
EXPOSE 4000
CMD ["node", "dist/web/server/server.mjs"]
