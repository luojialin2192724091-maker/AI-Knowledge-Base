import path from 'path';
import fs from 'fs';
import dotenv from 'dotenv';
import { z } from 'zod';

/**
 * 阶段 14: 后端环境变量强校验配置模块 (env.ts)
 * 启动时执行严格安全 Schema 校验 (Fail-Fast 机制)，杜绝弱密钥或漏配密钥裸奔上线
 */

// 1. 智能解析项目根目录与 server 目录
const cwd = process.cwd();
const isInsideServer = path.basename(cwd) === 'server';
const serverRoot = isInsideServer ? cwd : path.resolve(cwd, 'server');
const repoRoot = isInsideServer ? path.resolve(cwd, '..') : cwd;

// 2. 环境文件级联加载 (优先读取系统环境变量，其次匹配 .env.development / .env.production / .env)
const nodeEnv = process.env.NODE_ENV || 'development';
const candidateEnvFiles = [
  path.resolve(serverRoot, `.env.${nodeEnv}.local`),
  path.resolve(serverRoot, `.env.${nodeEnv}`),
  path.resolve(serverRoot, '.env.local'),
  path.resolve(serverRoot, '.env'),
  path.resolve(repoRoot, `.env.${nodeEnv}`),
  path.resolve(repoRoot, '.env')
];

for (const envPath of candidateEnvFiles) {
  if (fs.existsSync(envPath)) {
    dotenv.config({ path: envPath });
  }
}

// 兼容历史命名: 若提供了 JWT_SECRET 但未显式设置 JWT_ACCESS_SECRET
if (!process.env.JWT_ACCESS_SECRET && process.env.JWT_SECRET) {
  process.env.JWT_ACCESS_SECRET = process.env.JWT_SECRET;
}

// 3. 定义严格的环境变量 Zod Schema 规则
const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  PORT: z.coerce.number().default(3000),
  DATABASE_URL: z.string().optional().default('file:./dev.db').transform(val => (!val || val.trim() === '' ? 'file:./dev.db' : val)),
  JWT_ACCESS_SECRET: z.string({
    required_error: 'JWT_ACCESS_SECRET 身份鉴权密钥为必填项'
  }).min(32, 'JWT_ACCESS_SECRET 密钥长度不得少于 32 位字符 (请执行 npm run gen:secrets 生成生产级高熵密钥)'),
  JWT_REFRESH_SECRET: z.string().min(32, 'JWT_REFRESH_SECRET 刷新密钥长度不得少于 32 位字符').optional(),
  JWT_EXPIRES_IN: z.string().default('7d'),
  STORAGE_ENCRYPTION_KEY: z.string().optional(),
  STORAGE_DIR: z.string().default('./storage'),
  KB_DIR: z.string().default('../knowledge_base'),
  LLM_BASE_URL: z.string().url('LLM_BASE_URL 必须为合法的 URL 地址').default('https://api.deepseek.com'),
  LLM_API_KEY: z.string().default(''),
  LLM_MODEL_NAME: z.string().default('deepseek-chat'),
  CORS_ORIGINS: z.string().default('http://localhost:5173,http://localhost:3000')
});

// 4. 执行强校验 (Fail-Fast)
const rawConfig = {
  NODE_ENV: process.env.NODE_ENV,
  PORT: process.env.PORT,
  DATABASE_URL: process.env.DATABASE_URL,
  JWT_ACCESS_SECRET: process.env.JWT_ACCESS_SECRET,
  JWT_REFRESH_SECRET: process.env.JWT_REFRESH_SECRET,
  JWT_EXPIRES_IN: process.env.JWT_EXPIRES_IN,
  STORAGE_ENCRYPTION_KEY: process.env.STORAGE_ENCRYPTION_KEY,
  STORAGE_DIR: process.env.STORAGE_DIR,
  KB_DIR: process.env.KB_DIR,
  LLM_BASE_URL: process.env.LLM_BASE_URL,
  LLM_API_KEY: process.env.LLM_API_KEY,
  LLM_MODEL_NAME: process.env.LLM_MODEL_NAME,
  CORS_ORIGINS: process.env.CORS_ORIGINS
};

const parseResult = envSchema.safeParse(rawConfig);

if (!parseResult.success) {
  console.error('\n' + '❌'.repeat(36));
  console.error(' 🚨 [安全防御拦截] 后端服务启动失败：环境变量强校验未通过 (Fail-Fast 触发)');
  console.error('❌'.repeat(36));
  console.error(' 以下环境变量缺失或未达到密码学安全强度要求：\n');

  for (const issue of parseResult.error.issues) {
    const field = issue.path.join('.') || 'CONFIG';
    console.error(`  ✖ [${field}]: ${issue.message}`);
  }

  console.error('\n💡 快速修复指南：');
  console.error('  1. 请在终端执行命令生成密码学强随机密钥：');
  console.error('     npm run gen:secrets');
  console.error('  2. 将生成的密钥配置填入 server/.env 或 server/.env.development (已被 .gitignore 安全忽略)。');
  console.error('  3. 生产部署时，请在云控制台 (如 Render Environment Variables) 直接注入上述变量。\n');

  process.exit(1);
}

const validated = parseResult.data;

// 5. 路径归一化与目录准备
const absoluteStorageDir = path.isAbsolute(validated.STORAGE_DIR)
  ? validated.STORAGE_DIR
  : path.resolve(serverRoot, validated.STORAGE_DIR);

const absoluteKbDir = path.isAbsolute(validated.KB_DIR)
  ? validated.KB_DIR
  : path.resolve(serverRoot, validated.KB_DIR);

if (!fs.existsSync(absoluteStorageDir)) {
  fs.mkdirSync(absoluteStorageDir, { recursive: true });
}

export const ENV = {
  ...validated,
  // 保持向后兼容历史调用
  JWT_SECRET: validated.JWT_ACCESS_SECRET,
  SERVER_ROOT: serverRoot,
  REPO_ROOT: repoRoot,
  STORAGE_DIR: absoluteStorageDir,
  KB_DIR: absoluteKbDir
};

export type EnvConfig = typeof ENV;

if (ENV.NODE_ENV !== 'test') {
  console.log(`🛡️ [Config] 环境变量强校验通过: NODE_ENV=${ENV.NODE_ENV}, PORT=${ENV.PORT}, DB=${ENV.DATABASE_URL.split(':')[0]}`);
}

export default ENV;
