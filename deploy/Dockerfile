# سوالف — صورة التشغيل. لا تحتاج npm install: مفيش أي اعتمادية وقت التشغيل،
# وأيقونات f7 متنسّخة جوّه public/vendor/f7.
FROM node:22.24.0-bookworm-slim

ENV NODE_ENV=production \
    PORT=3000 \
    HOST=0.0.0.0 \
    DATA_DIR=/data \
    LOG_FILE=/data/server.log

WORKDIR /app

COPY package.json ./
COPY server.js seed.js ./
COPY src ./src
COPY public ./public

RUN mkdir -p /data && chown -R node:node /data /app
USER node

EXPOSE 3000
VOLUME ["/data"]

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||3000)+'/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

CMD ["node", "server.js"]
