FROM node:24-slim
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev
COPY src ./src
COPY web ./web
COPY data-demo ./data-demo
RUN rm -rf data-demo/kunci data-demo/uji && mkdir /data && chown node:node /data
ENV HOST=0.0.0.0 PORT=3100 PAJAKAGENT_DB=/data/pemeriksaan.sqlite
USER node
EXPOSE 3100
CMD ["node","src/web.mjs"]
