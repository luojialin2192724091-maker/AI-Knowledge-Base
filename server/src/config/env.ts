import path from 'path';
import fs from 'fs';
import dotenv from 'dotenv';

dotenv.config();

// 智能探测项目根目录与 server 目录
const cwd = process.cwd();
const isInsideServer = path.basename(cwd) === 'server';
const serverRoot = isInsideServer ? cwd : path.resolve(cwd, 'server');
const defaultStorageDir = path.resolve(serverRoot, 'storage');
const defaultKbDir = isInsideServer ? path.resolve(cwd, '../knowledge_base') : path.resolve(cwd, 'knowledge_base');

// 确保基础存储目录就绪
if (!fs.existsSync(defaultStorageDir)) {
  fs.mkdirSync(defaultStorageDir, { recursive: true });
}

export const ENV = {
  NODE_ENV: process.env.NODE_ENV || 'development',
  PORT: Number(process.env.PORT) || 3000,
  DATABASE_URL: process.env.DATABASE_URL || 'file:./dev.db',
  JWT_SECRET: process.env.JWT_SECRET || 'ai_kb_secret_key_2026',
  SERVER_ROOT: serverRoot,
  STORAGE_DIR: process.env.STORAGE_DIR
    ? path.resolve(process.env.STORAGE_DIR)
    : defaultStorageDir,
  KB_DIR: process.env.KB_DIR
    ? path.resolve(process.env.KB_DIR)
    : defaultKbDir,
  LLM_BASE_URL: process.env.LLM_BASE_URL || 'https://api.deepseek.com',
  LLM_API_KEY: process.env.LLM_API_KEY || '',
  LLM_MODEL_NAME: process.env.LLM_MODEL_NAME || 'deepseek-chat'
};

export default ENV;
