FROM node:22.24.0-bookworm-slim
WORKDIR /app
COPY . .
ENV HOST=0.0.0.0 QUIET=1 ADMIN_USERNAME=admin
RUN mkdir -p /data
EXPOSE 10000
CMD ["sh","-c","DATA_DIR=/seed node seed.js >/dev/null 2>&1 || true; mkdir -p /data/avatars; cp -r /seed/avatars/. /data/avatars/ 2>/dev/null || true; cp /seed/demo-members.json /data/ 2>/dev/null || true; DATA_DIR=/data LOG_FILE=/data/server.log node server.js"]
