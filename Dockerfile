# --- Build: React-App bauen ---
# Die gebaute Web-App ist plattformunabhängig: diese Stufe läuft nativ, auch beim arm64-Build (kein npm unter Emulation)
FROM --platform=$BUILDPLATFORM node:22-alpine AS build
WORKDIR /app
COPY package.json ./
RUN npm install --no-audit --no-fund
COPY build.js ./
COPY shared ./shared
COPY web ./web
RUN npm run build

# --- Laufzeit: nur Server + fertige App, keine Abhängigkeiten nötig ---
FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production PORT=3000
COPY package.json ./
COPY server ./server
COPY shared ./shared
COPY --from=build /app/web/dist ./web/dist
RUN mkdir -p data && chown -R node:node data
# Kein USER node: Der Server startet als root, übergibt den Datenordner (auch ein frisch
# angelegtes ./data aus docker compose) an node und läuft danach als node weiter (server/rechte.js).
VOLUME ["/app/data"]
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s \
  CMD node -e "fetch('http://localhost:'+(process.env.PORT||3000)+'/api/personen').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "server/index.js"]
