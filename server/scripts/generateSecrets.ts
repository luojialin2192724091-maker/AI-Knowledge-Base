#!/usr/bin/env tsx
/**
 * 阶段 14: 生产级密码学强随机密钥生成器 (generateSecrets.ts)
 * 基于 Node.js 原生 crypto.randomBytes 生成高熵密钥与密码
 */

import crypto from 'crypto';
import fs from 'fs';
import path from 'path';

export interface GeneratedSecrets {
  jwtAccessSecret: string;
  jwtRefreshSecret: string;
  storageEncryptionKey: string;
  dbStrongPassword: string;
  generatedAt: string;
}

/**
 * 生成密码学强度的安全随机密码 (大小写字母 + 数字混合，无混淆符号)
 */
export function generateStrongPassword(length = 24): string {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  const randomBytes = crypto.randomBytes(length);
  let result = '';
  for (let i = 0; i < length; i++) {
    result += chars[randomBytes[i] % chars.length];
  }
  return result;
}

/**
 * 生成全套生产级密钥
 */
export function generateSecrets(): GeneratedSecrets {
  return {
    jwtAccessSecret: crypto.randomBytes(64).toString('hex'), // 128 字符高熵 Hex
    jwtRefreshSecret: crypto.randomBytes(64).toString('hex'), // 128 字符高熵 Hex
    storageEncryptionKey: crypto.randomBytes(32).toString('hex'), // 64 字符 Hex (256-bit AES)
    dbStrongPassword: generateStrongPassword(24),
    generatedAt: new Date().toISOString()
  };
}

export function main() {
  const secrets = generateSecrets();

  console.log('\n' + '='.repeat(76));
  console.log(' 🔐 [AI 通用知识库] 生产级密码学强随机密钥已生成');
  console.log('='.repeat(76));
  console.log(` 生成时间: ${secrets.generatedAt}`);
  console.log(' 安全规范: 采用 Node.js 原生 crypto.randomBytes 密码学高熵安全伪随机数\n');

  console.log('--- [可直接复制至 .env / 云平台环境变量配置] ---');
  console.log(`JWT_ACCESS_SECRET=${secrets.jwtAccessSecret}`);
  console.log(`JWT_REFRESH_SECRET=${secrets.jwtRefreshSecret}`);
  console.log(`JWT_EXPIRES_IN=7d`);
  console.log(`STORAGE_ENCRYPTION_KEY=${secrets.storageEncryptionKey}`);
  console.log(`DB_STRONG_PASSWORD=${secrets.dbStrongPassword}`);
  console.log('---------------------------------------------------\n');

  console.log('💡 说明：');
  console.log('  1. JWT_ACCESS_SECRET: 64 字节 (128 hex 字符) 高熵密钥，用于 API 访问凭证签名与鉴权；');
  console.log('  2. JWT_REFRESH_SECRET: 64 字节 (128 hex 字符) 高熵密钥，用于长效会话刷新校验；');
  console.log('  3. STORAGE_ENCRYPTION_KEY: 32 字节 (256-bit) 密钥，用于敏感资料与附件对称加密；');
  console.log('  4. DB_STRONG_PASSWORD: 24 位高强度混合数据库访问密码 (适用于云端 PostgreSQL / MySQL)。\n');

  // 若带参数 --write，自动更新或写入到当前环境的 .env.development 文件中
  const shouldWrite = process.argv.includes('--write') || process.argv.includes('-w');
  const targetEnvFile = path.resolve(process.cwd(), '.env.development');

  if (shouldWrite) {
    let envContent = '';
    if (fs.existsSync(targetEnvFile)) {
      envContent = fs.readFileSync(targetEnvFile, 'utf-8');
      envContent = envContent
        .replace(/JWT_ACCESS_SECRET=.*$/m, `JWT_ACCESS_SECRET=${secrets.jwtAccessSecret}`)
        .replace(/JWT_REFRESH_SECRET=.*$/m, `JWT_REFRESH_SECRET=${secrets.jwtRefreshSecret}`)
        .replace(/STORAGE_ENCRYPTION_KEY=.*$/m, `STORAGE_ENCRYPTION_KEY=${secrets.storageEncryptionKey}`);

      if (!envContent.includes('JWT_ACCESS_SECRET=')) {
        envContent += `\nJWT_ACCESS_SECRET=${secrets.jwtAccessSecret}\nJWT_REFRESH_SECRET=${secrets.jwtRefreshSecret}\nJWT_EXPIRES_IN=7d\nSTORAGE_ENCRYPTION_KEY=${secrets.storageEncryptionKey}\n`;
      }
    } else {
      envContent = `# AI Universal Knowledge Base - Local Development Secrets\nNODE_ENV=development\nPORT=3000\nDATABASE_URL="file:./dev.db"\nJWT_ACCESS_SECRET=${secrets.jwtAccessSecret}\nJWT_REFRESH_SECRET=${secrets.jwtRefreshSecret}\nJWT_EXPIRES_IN=7d\nSTORAGE_ENCRYPTION_KEY=${secrets.storageEncryptionKey}\nLLM_BASE_URL=https://api.deepseek.com\nLLM_API_KEY=\nLLM_MODEL_NAME=deepseek-chat\nCORS_ORIGINS="http://localhost:5173,http://localhost:3000"\n`;
    }
    fs.writeFileSync(targetEnvFile, envContent, 'utf-8');
    console.log(`✅ 已自动将生成的密钥写入: ${targetEnvFile} (已被 .gitignore 保护)\n`);
  }
}

// Direct execution
main();
