FROM node:22-slim

WORKDIR /app

ENV NODE_ENV=production
ENV PORT=8080

COPY package.json package-lock.json* bun.lock* ./
RUN npm install --no-audit --no-fund

COPY tsconfig.json vite.config.ts index.html server.ts ./
COPY firebase-applet-config.json metadata.json ./
COPY src ./src
COPY public ./public

RUN npm run build && npm prune --omit=dev

EXPOSE 8080

CMD ["node", "server.ts"]
