import prisma from '../config/db.js';
import { CreateWorkspaceDTO } from '../types/dtos.js';
import { AppError } from '../middlewares/errorHandler.js';
import { ENV } from '../config/env.js';

export class WorkspaceService {
  /**
   * 获取或自动创建默认系统用户（用于单机/离线模式免登录体验）
   */
  async getDefaultUser() {
    let user = await prisma.user.findFirst();
    if (!user) {
      user = await prisma.user.create({
        data: {
          email: 'admin@ai-kb.local',
          username: 'Leon Vasari',
          passwordHash: 'default_admin_hash_placeholder'
        }
      });
    }
    return user;
  }

  /**
   * 获取或初始化默认知识库工作区
   */
  async getDefaultWorkspace() {
    let ws = await prisma.workspace.findFirst({
      include: {
        _count: {
          select: { files: true, chatSessions: true }
        }
      }
    });

    if (!ws) {
      const defaultUser = await this.getDefaultUser();
      ws = await prisma.workspace.create({
        data: {
          userId: defaultUser.id,
          name: '默认 AI 通用知识库',
          rootDir: ENV.KB_DIR
        },
        include: {
          _count: {
            select: { files: true, chatSessions: true }
          }
        }
      });
    }

    return ws;
  }

  /**
   * 查询所有工作区
   */
  async getWorkspaces(userId?: string) {
    const where = userId ? { userId } : {};
    return prisma.workspace.findMany({
      where,
      include: {
        _count: {
          select: { files: true, chatSessions: true }
        }
      },
      orderBy: { createdAt: 'desc' }
    });
  }

  /**
   * 根据 ID 查询单个工作区
   */
  async getWorkspaceById(id: string) {
    const ws = await prisma.workspace.findUnique({
      where: { id },
      include: {
        _count: {
          select: { files: true, chatSessions: true }
        }
      }
    });

    if (!ws) {
      throw new AppError(`工作区 [${id}] 不存在`, 404);
    }
    return ws;
  }

  /**
   * 创建新工作区
   */
  async createWorkspace(dto: CreateWorkspaceDTO, userId?: string) {
    if (!dto.name || !dto.name.trim()) {
      throw new AppError('工作区名称不能为空', 400);
    }

    let uid = userId;
    if (!uid) {
      const defaultUser = await this.getDefaultUser();
      uid = defaultUser.id;
    }

    return prisma.workspace.create({
      data: {
        userId: uid,
        name: dto.name.trim(),
        rootDir: dto.rootDir || ENV.KB_DIR
      }
    });
  }
}

export const workspaceService = new WorkspaceService();
export default workspaceService;
