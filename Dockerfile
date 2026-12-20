# Mini apps estaticos servidos por nginx. Na VPS: vps-infra/miniapps.
#
# BASE e o caminho publico (o Caddy repassa sem tirar o prefixo), assim os
# redirects do nginx (/app/miniapps/x -> /app/miniapps/x/) ficam certos.
FROM nginx:1.27-alpine
ARG BASE=/app/miniapps
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY apps/ /usr/share/nginx/html${BASE}/
HEALTHCHECK --interval=30s --timeout=3s CMD wget -qO- http://localhost${BASE}/ >/dev/null || exit 1
