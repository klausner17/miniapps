# Servidor (Colyseus) do apps/pe-na-tabua. Na VPS: vps-infra/miniapps.
FROM node:22-alpine
ENV NODE_ENV=production
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev
COPY src/ src/
USER node
EXPOSE 2567
HEALTHCHECK --interval=30s --timeout=3s CMD wget -qO- http://127.0.0.1:2567/__healthcheck >/dev/null || exit 1
CMD ["node", "src/index.js"]
