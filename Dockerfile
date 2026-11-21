# =========================================================================
# AI Universal Knowledge Base - Multi-Stage Production Dockerfile
# 阶段 17: 云端部署与上线（生产级多阶段打包、静态资源一体化托管）
# =========================================================================

# -------------------------------------------------------------------------
# Stage 1: 前端静态资源构建 (frontend-builder)
# -------------------------------------------------------------------------
FROM node:20-alpine AS frontend-builder
WORKDIR /app

# 安装前端依赖
COPY package*.json ./
RUN npm ci || npm install

# 复制前端源码与构建配置文件
COPY index.html vite.config.ts tsconfig.json ./
COPY src/ ./src/
COPY public/ ./public/

# 设置生产 API 请求前缀并编译前端
ENV VITE_API_BASE_URL=/api
RUN npm run build

# -------------------------------------------------------------------------
# Stage 2: 后端 TypeScript 编译与 Prisma 生成 (backend-builder)
# -------------------------------------------------------------------------
FROM node:20-alpine AS backend-builder
WORKDIR /app/server

# 安装 OpenSSL 供 Prisma 编译支持
RUN apk add --no-cache openssl

# 复制依赖声明与 Prisma 模型定义
COPY server/package*.json ./
COPY server/prisma/ ./prisma/
RUN npm ci || npm install

# 生成 Prisma Client 代码
RUN npx prisma generate --schema=prisma/schema.prisma

# 复制后端源码与 TypeScript 配置并编译
COPY server/tsconfig.json ./
COPY server/src/ ./src/
RUN npm run build

# -------------------------------------------------------------------------
# Stage 3: 生产运行时镜像 (production)
# -------------------------------------------------------------------------
FROM node:20-alpine AS production
WORKDIR /app/server

# 安装 OpenSSL (Prisma 运行引擎必需) 与 dumb-init
RUN apk add --no-cache openssl dumb-init

# 生产环境默认环境变量配置
ENV NODE_ENV=production
ENV PORT=3000
ENV FRONTEND_DIST_DIR=/app/dist
ENV STORAGE_DIR=/app/server/storage
ENV KB_DIR=/app/server/knowledge_base

# 仅安装生产运行所需依赖 (不包含开发构建工具)
COPY server/package*.json ./
COPY server/prisma/ ./prisma/
COPY server/scripts/prepareDb.js ./scripts/
RUN npm ci --omit=dev || npm install --omit=dev

# 动态适配数据库 Provider 并预生成客户端
RUN node scripts/prepareDb.js auto && npx prisma generate --schema=prisma/schema.prisma

# 复制 Stage 2 编译输出的后端产物
COPY --from=backend-builder /app/server/dist/ ./dist/

# 复制 Stage 1 构建输出的前端静态资源至 /app/dist (供 app.ts 直接托管)
COPY --from=frontend-builder /app/dist/ /app/dist/

# 创建持久化存储目录
RUN mkdir -p /app/server/storage /app/server/knowledge_base

# 暴露服务端口 (Render 启动时自动注入 PORT 环境变量)
EXPOSE 3000

# 启动指令：自动完成数据库迁移并启动服务
CMD ["sh", "-c", "node scripts/prepareDb.js auto && npx prisma generate --schema=prisma/schema.prisma && (npx prisma migrate deploy --schema=prisma/schema.prisma || npx prisma db push --schema=prisma/schema.prisma --skip-generate) && node dist/app.js"]
