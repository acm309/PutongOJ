FROM node:24 AS builder
WORKDIR /app

RUN npm i -g pnpm@11.17.0

COPY package.json pnpm-workspace.yaml pnpm-lock.yaml .npmrc ./
COPY apps/server/package.json apps/server/
COPY apps/docs/package.json apps/docs/
COPY apps/web/package.json apps/web/
COPY apps/worker/package.json apps/worker/
COPY apps/judger/package.json apps/judger/
COPY packages/db/package.json packages/db/
COPY packages/infra/package.json packages/infra/
COPY packages/shared/package.json packages/shared/

RUN pnpm install --frozen-lockfile

COPY . .

RUN git rev-parse --short HEAD > version.txt \
    && date +%s%3N > build_time.txt \
    && env \
      VITE_BUILD_SHA=$(cat version.txt) \
      VITE_BUILD_TIME=$(cat build_time.txt) \
      pnpm build

FROM node:24-alpine AS runtime
WORKDIR /app

COPY package.json pnpm-workspace.yaml pnpm-lock.yaml .npmrc ./
COPY apps/server/package.json apps/server/
COPY apps/worker/package.json apps/worker/
COPY apps/judger/package.json apps/judger/
COPY packages/db/package.json packages/db/
COPY packages/infra/package.json packages/infra/
COPY packages/shared/package.json packages/shared/

RUN npm i -g pnpm@11.17.0 && pnpm install --prod --frozen-lockfile

COPY --from=builder /app/apps/server/dist ./apps/server/dist
COPY --from=builder /app/apps/worker/dist ./apps/worker/dist
COPY --from=builder /app/apps/judger/dist ./apps/judger/dist
COPY --from=builder /app/apps/web/dist ./apps/server/public
COPY --from=builder /app/apps/docs/.vitepress/dist ./apps/server/public/docs
COPY --from=builder /app/packages/db/dist ./packages/db/dist
COPY --from=builder /app/packages/infra/dist ./packages/infra/dist
COPY --from=builder /app/packages/shared/dist ./packages/shared/dist

COPY --from=builder /app/version.txt .
COPY --from=builder /app/build_time.txt .

COPY setup.js .
COPY apps/server/entrypoint.sh .
RUN chmod +x entrypoint.sh
RUN mkdir -p /app/apps/server/data /app/logs /app/apps/server/public/uploads

EXPOSE 3000/tcp
VOLUME [ "/app/apps/server/data", "/app/logs", "/app/apps/server/public/uploads" ]

ENTRYPOINT [ "/app/entrypoint.sh" ]
