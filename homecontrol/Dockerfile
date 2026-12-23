FROM node:22-alpine
ENV NODE_ENV=production HOMECONTROL_DATA_DIR=/data
WORKDIR /app
COPY app/package.json app/package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force
COPY app/ ./
LABEL io.hass.type="addon" io.hass.name="Home Control"
CMD ["node", "src/main.js"]
