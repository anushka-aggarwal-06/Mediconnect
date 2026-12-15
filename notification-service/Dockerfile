FROM node:22-alpine
WORKDIR /app
COPY package.json server.js ./
USER node
EXPOSE 6001
HEALTHCHECK --interval=30s --timeout=3s CMD wget -qO- http://localhost:6001/health || exit 1
CMD ["node", "server.js"]
