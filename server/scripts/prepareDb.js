#!/usr/bin/env node
/**
 * 阶段 17: 数据库 Provider 智能动态切换与预热脚本 (prepareDb.js)
 * 支持在本地开发 (SQLite) 与云端生产部署 (PostgreSQL on Render) 之间无缝切换
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const serverDir = path.resolve(__dirname, '..');
const schemaPath = path.join(serverDir, 'prisma', 'schema.prisma');
const lockPath = path.join(serverDir, 'prisma', 'migrations', 'migration_lock.toml');
const migrationDir = path.join(serverDir, 'prisma', 'migrations', '20261121080032_init');
const migrationPath = path.join(migrationDir, 'migration.sql');

// 1. 判断目标数据库驱动类型
const arg = process.argv[2]?.toLowerCase();
let target = 'sqlite';

if (arg === 'postgresql' || arg === 'postgres' || arg === 'pg') {
  target = 'postgresql';
} else if (arg === 'sqlite') {
  target = 'sqlite';
} else {
  // auto 模式：根据环境变量 DATABASE_URL 前缀自动推断
  const dbUrl = process.env.DATABASE_URL || '';
  if (dbUrl.startsWith('postgresql://') || dbUrl.startsWith('postgres://')) {
    target = 'postgresql';
  } else {
    target = 'sqlite';
  }
}

console.log(`\n🔧 [Prisma Config] 配置目标数据库 Provider: ${target.toUpperCase()}`);

// 2. 更新 schema.prisma
if (fs.existsSync(schemaPath)) {
  let schema = fs.readFileSync(schemaPath, 'utf8');
  schema = schema.replace(/provider\s*=\s*["'](?:sqlite|postgresql)["']/, `provider = "${target}"`);
  fs.writeFileSync(schemaPath, schema, 'utf8');
  console.log(`  ✅ 已配置 prisma/schema.prisma -> provider = "${target}"`);
}

// 3. 更新 migration_lock.toml
if (fs.existsSync(lockPath)) {
  let lock = fs.readFileSync(lockPath, 'utf8');
  lock = lock.replace(/provider\s*=\s*["'](?:sqlite|postgresql)["']/, `provider = "${target}"`);
  fs.writeFileSync(lockPath, lock, 'utf8');
  console.log(`  ✅ 已更新 migration_lock.toml -> provider = "${target}"`);
}

// 4. 适配初始化迁移 SQL 语法 (PostgreSQL vs SQLite)
const pgMigrationSql = `-- CreateTable
CREATE TABLE "users" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "username" TEXT NOT NULL,
    "passwordHash" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "workspaces" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "rootDir" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "workspaces_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "file_nodes" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "parentId" TEXT,
    "name" TEXT NOT NULL,
    "path" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "size" INTEGER NOT NULL DEFAULT 0,
    "storagePath" TEXT NOT NULL,
    "tags" TEXT NOT NULL DEFAULT '[]',
    "contentIndex" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "file_nodes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "chat_sessions" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "workspaceId" TEXT,
    "title" TEXT NOT NULL,
    "messages" TEXT NOT NULL DEFAULT '[]',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "chat_sessions_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");
CREATE INDEX "workspaces_userId_idx" ON "workspaces"("userId");
CREATE INDEX "file_nodes_workspaceId_idx" ON "file_nodes"("workspaceId");
CREATE INDEX "file_nodes_parentId_idx" ON "file_nodes"("parentId");
CREATE INDEX "file_nodes_path_idx" ON "file_nodes"("path");
CREATE INDEX "file_nodes_type_idx" ON "file_nodes"("type");
CREATE INDEX "chat_sessions_userId_idx" ON "chat_sessions"("userId");
CREATE INDEX "chat_sessions_workspaceId_idx" ON "chat_sessions"("workspaceId");

-- AddForeignKey
ALTER TABLE "workspaces" ADD CONSTRAINT "workspaces_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "file_nodes" ADD CONSTRAINT "file_nodes_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "workspaces"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "file_nodes" ADD CONSTRAINT "file_nodes_parentId_fkey" FOREIGN KEY ("parentId") REFERENCES "file_nodes"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "chat_sessions" ADD CONSTRAINT "chat_sessions_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "chat_sessions" ADD CONSTRAINT "chat_sessions_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "workspaces"("id") ON DELETE SET NULL ON UPDATE CASCADE;
`;

const sqliteMigrationSql = `-- CreateTable
CREATE TABLE "users" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "email" TEXT NOT NULL,
    "username" TEXT NOT NULL,
    "passwordHash" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "workspaces" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "userId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "rootDir" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "workspaces_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "file_nodes" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "workspaceId" TEXT NOT NULL,
    "parentId" TEXT,
    "name" TEXT NOT NULL,
    "path" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "size" INTEGER NOT NULL DEFAULT 0,
    "storagePath" TEXT NOT NULL,
    "tags" TEXT NOT NULL DEFAULT '[]',
    "contentIndex" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "file_nodes_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "workspaces" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "file_nodes_parentId_fkey" FOREIGN KEY ("parentId") REFERENCES "file_nodes" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "chat_sessions" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "userId" TEXT NOT NULL,
    "workspaceId" TEXT,
    "title" TEXT NOT NULL,
    "messages" TEXT NOT NULL DEFAULT '[]',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "chat_sessions_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "chat_sessions_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "workspaces" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateIndex
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");
CREATE INDEX "workspaces_userId_idx" ON "workspaces"("userId");
CREATE INDEX "file_nodes_workspaceId_idx" ON "file_nodes"("workspaceId");
CREATE INDEX "file_nodes_parentId_idx" ON "file_nodes"("parentId");
CREATE INDEX "file_nodes_path_idx" ON "file_nodes"("path");
CREATE INDEX "file_nodes_type_idx" ON "file_nodes"("type");
CREATE INDEX "chat_sessions_userId_idx" ON "chat_sessions"("userId");
CREATE INDEX "chat_sessions_workspaceId_idx" ON "chat_sessions"("workspaceId");
`;

if (fs.existsSync(migrationDir)) {
  fs.writeFileSync(migrationPath, target === 'postgresql' ? pgMigrationSql : sqliteMigrationSql, 'utf8');
  console.log(`  ✅ 已匹配 ${target} 数据库迁移 SQL 规范定义\n`);
}
