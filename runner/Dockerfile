FROM node:20-bookworm-slim

WORKDIR /app
COPY package*.json ./
RUN npm install --omit=dev && npx playwright-core install chromium --with-deps

COPY . .
ENV PORT=7860
ENV MAX_CONCURRENT=12
EXPOSE 7860

CMD ["node", "server.mjs"]
