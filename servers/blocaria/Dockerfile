# Servidor (Colyseus + SQLite) do apps/blocaria. Na VPS: vps-infra/miniapps.
FROM node:22-alpine
ENV NODE_ENV=production BANCO=/dados/blocaria.db
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev
COPY src/ src/
# O volume montado em /dados herda este dono.
RUN mkdir /dados && chown node:node /dados
VOLUME /dados
USER node
EXPOSE 2567
HEALTHCHECK --interval=30s --timeout=3s CMD wget -qO- http://127.0.0.1:2567/__healthcheck >/dev/null || exit 1
CMD ["node", "--disable-warning=ExperimentalWarning", "src/index.js"]
