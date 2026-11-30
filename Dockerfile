# Stadio 1: dipendenze (immagine completa: se manca il binario precompilato
# di better-sqlite3 per la tua architettura, qui c'è il necessario per compilarlo)
FROM node:22-bookworm AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force

# Stadio 2: immagine finale leggera
FROM node:22-bookworm-slim
ENV NODE_ENV=production \
    TZ=Europe/Rome \
    DATA_DIR=/data \
    PORT=8080
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY package.json ./
COPY server ./server
COPY shared ./shared
COPY public ./public

# Niente USER né VOLUME qui: server/start.js parte come root solo per sistemare i
# permessi del disco dati (i servizi cloud lo montano come root), poi passa subito
# all'utente "node". Il disco si collega da docker-compose o dal servizio cloud.
RUN mkdir -p /data && chown node:node /data
EXPOSE 8080

HEALTHCHECK --interval=60s --timeout=5s \
  CMD node -e "fetch('http://localhost:'+(process.env.PORT||8080)+'/api/status').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

CMD ["node", "server/start.js"]
