FROM node:22-alpine
WORKDIR /app
COPY package.json gateway.js ./
USER node
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=3s CMD wget -qO- http://localhost:8080/_gateway/health || exit 1
CMD ["node", "gateway.js"]
