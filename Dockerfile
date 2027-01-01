FROM node:22.24.0-bookworm-slim
WORKDIR /app
COPY . .
ENV HOST=0.0.0.0 QUIET=1 ADMIN_USERNAME=admin
RUN mkdir -p /data
EXPOSE 10000
CMD ["sh","-c","DATA_DIR=/data LOG_FILE=/data/server.log node seed.js || true; DATA_DIR=/data LOG_FILE=/data/server.log node server.js"]
