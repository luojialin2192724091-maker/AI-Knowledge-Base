import path from 'path';
import dotenv from 'dotenv';

dotenv.config();

export const ENV = {
  NODE_ENV: process.env.NODE_ENV || 'development',
  PORT: Number(process.env.PORT) || 3001,
  DATABASE_URL: process.env.DATABASE_URL || 'file:./dev.db',
  JWT_SECRET: process.env.JWT_SECRET || 'ai_kb_secret_key_2026',
  STORAGE_DIR: process.env.STORAGE_DIR
    ? path.resolve(process.env.STORAGE_DIR)
    : path.resolve(process.cwd(), 'storage/uploads'),
  KB_DIR: process.env.KB_DIR
    ? path.resolve(process.env.KB_DIR)
    : path.resolve(process.cwd(), 'knowledge_base')
};

export default ENV;
