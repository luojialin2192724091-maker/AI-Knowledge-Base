import prisma from '../config/db.js';
import { RegisterUserDTO, LoginUserDTO } from '../types/dtos.js';
import { AppError } from '../middlewares/errorHandler.js';

export class AuthService {
  /**
   * 用户注册
   */
  async register(dto: RegisterUserDTO) {
    if (!dto.email || !dto.password || !dto.username) {
      throw new AppError('邮箱、用户名和密码均为必填项', 400);
    }

    const existing = await prisma.user.findUnique({
      where: { email: dto.email }
    });

    if (existing) {
      throw new AppError('该邮箱已被注册，请直接登录', 409);
    }

    // 简单密码哈希演示（在企业生产环境可配合 bcrypt/argon2）
    const passwordHash = `hashed_${Buffer.from(dto.password).toString('base64')}`;

    const user = await prisma.user.create({
      data: {
        email: dto.email,
        username: dto.username,
        passwordHash
      },
      select: {
        id: true,
        email: true,
        username: true,
        createdAt: true
      }
    });

    const token = `token_${Buffer.from(JSON.stringify({ id: user.id, email: user.email })).toString('base64')}`;

    return {
      user,
      token
    };
  }

  /**
   * 用户登录
   */
  async login(dto: LoginUserDTO) {
    if (!dto.email || !dto.password) {
      throw new AppError('邮箱和密码不能为空', 400);
    }

    const user = await prisma.user.findUnique({
      where: { email: dto.email }
    });

    if (!user) {
      throw new AppError('用户不存在或密码错误', 401);
    }

    const inputHash = `hashed_${Buffer.from(dto.password).toString('base64')}`;
    if (user.passwordHash !== inputHash) {
      throw new AppError('用户不存在或密码错误', 401);
    }

    const token = `token_${Buffer.from(JSON.stringify({ id: user.id, email: user.email })).toString('base64')}`;

    return {
      user: {
        id: user.id,
        email: user.email,
        username: user.username,
        createdAt: user.createdAt
      },
      token
    };
  }

  /**
   * 获取当前登录用户信息
   */
  async getCurrentUser(userId: string) {
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        email: true,
        username: true,
        createdAt: true,
        workspaces: true
      }
    });

    if (!user) {
      throw new AppError('未找到该用户信息', 404);
    }

    return user;
  }
}

export const authService = new AuthService();
export default authService;
