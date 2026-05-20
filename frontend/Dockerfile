# --- STAGE 1: Build ---
FROM node:22-alpine AS builder
ENV NODE_ENV=production
WORKDIR /app
COPY package*.json ./
RUN npm ci --include=dev
COPY . .
RUN npm run build

# --- STAGE 2: Serve ---
FROM alpine:3.20
WORKDIR /static
COPY --from=builder /app/dist ./dist
CMD ["sh", "-c", "cp -r ./dist/* /usr/share/nginx/html/ && echo 'Assets copied.' && sleep infinity"]