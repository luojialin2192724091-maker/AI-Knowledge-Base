import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { ENV } from '../config/env.js';

export interface TokenPayload {
  userId: string;
  email: string;
}

export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
}

const SALT_ROUNDS = 12;

/**
 * 密码加盐哈希（加盐轮数 12）
 */
export async function hashPassword(plain: string): Promise<string> {
  return bcrypt.hash(plain, SALT_ROUNDS);
}

/**
 * 校验明文密码与哈希
 */
export async function verifyPassword(plain: string, hash: string): Promise<boolean> {
  return bcrypt.compare(plain, hash);
}

/**
 * 签发 JWT 双令牌 (短效 AccessToken 15m + 长效 RefreshToken 7d)
 */
export function signTokens(payload: TokenPayload): AuthTokens {
  const accessSecret = ENV.JWT_ACCESS_SECRET;
  const refreshSecret = ENV.JWT_REFRESH_SECRET || ENV.JWT_ACCESS_SECRET;

  const accessToken = jwt.sign(
    { userId: payload.userId, email: payload.email },
    accessSecret,
    { expiresIn: '15m' }
  );

  const refreshToken = jwt.sign(
    { userId: payload.userId, email: payload.email },
    refreshSecret,
    { expiresIn: '7d' }
  );

  return { accessToken, refreshToken };
}

/**
 * 校验 AccessToken
 */
export function verifyAccessToken(token: string): TokenPayload | null {
  try {
    const decoded = jwt.verify(token, ENV.JWT_ACCESS_SECRET) as TokenPayload;
    return decoded;
  } catch {
    return null;
  }
}

/**
 * 校验 RefreshToken
 */
export function verifyRefreshToken(token: string): TokenPayload | null {
  try {
    const refreshSecret = ENV.JWT_REFRESH_SECRET || ENV.JWT_ACCESS_SECRET;
    const decoded = jwt.verify(token, refreshSecret) as TokenPayload;
    return decoded;
  } catch {
    return null;
  }
}
