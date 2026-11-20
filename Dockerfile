# Multi-stage Dockerfile for AI Knowledge App Server
FROM node:22-alpine

WORKDIR /app

# Install dependencies
COPY package*.json ./
RUN npm install --omit=dev

# Copy application files
COPY server/ ./server/
COPY public/ ./public/
COPY knowledge_base/ ./knowledge_base/
COPY AI_Knowledge_App.apk* ./

# Expose server port
EXPOSE 3000

ENV NODE_ENV=production
ENV PORT=3000

# Start server
CMD ["node", "server/index.js"]
