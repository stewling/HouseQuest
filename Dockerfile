FROM node:24-alpine

WORKDIR /app

COPY package.json server.js ./
COPY src ./src
COPY public ./public

RUN mkdir -p /app/data

ENV PORT=3000
ENV DATA_DIR=/app/data

EXPOSE 3000

CMD ["node", "server.js"]
