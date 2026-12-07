FROM node:20-bookworm-slim

ENV PLAYWRIGHT_BROWSERS_PATH=/ms-playwright
WORKDIR /app
COPY package*.json ./
RUN npm install --omit=dev \
  && npx playwright-core install chromium --with-deps \
  && chmod -R a+rX /ms-playwright

COPY . .
ENV PORT=7860
ENV MAX_CONCURRENT=12
EXPOSE 7860

CMD ["node", "server.mjs"]
