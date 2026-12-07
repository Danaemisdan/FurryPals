FROM node:20-bookworm-slim

WORKDIR /app
COPY package*.json ./
RUN npm install --omit=dev && npx playwright-core install chromium --with-deps

COPY . .
ENV PORT=8787
EXPOSE 8787

CMD ["node", "server.mjs"]
