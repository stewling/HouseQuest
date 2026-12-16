FROM node:24-alpine

ARG BUILD_SHA=""
ARG BUILD_DATE=""

RUN apk add --no-cache tzdata

WORKDIR /app

COPY package.json CHANGELOG.md server.js ./
COPY src ./src
COPY public ./public

RUN mkdir -p /app/data

ENV HOST=0.0.0.0
ENV PORT=3000
ENV DATA_DIR=/app/data
ENV APP_BUILD_SHA=$BUILD_SHA
ENV APP_BUILD_DATE=$BUILD_DATE

EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:' + (process.env.PORT || 3000) + '/').then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"

CMD ["node", "server.js"]
