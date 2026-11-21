import fs from 'fs';
import path from 'path';
import bcrypt from 'bcryptjs';
import { PrismaClient } from '@prisma/client';
import { extractTextFromPdf } from '../src/utils/pdfExtractor.js';
import { ENV } from '../src/config/env.js';

const prisma = new PrismaClient();

// 文件类型判断
function detectFileType(filename: string): 'folder' | 'markdown' | 'pdf' | 'image' | 'code' | 'other' {
  const ext = (path.extname(filename) || '').toLowerCase();
  if (['.md', '.markdown'].includes(ext)) return 'markdown';
  if (ext === '.pdf') return 'pdf';
  if (['.png', '.jpg', '.jpeg', '.gif', '.svg', '.webp'].includes(ext)) return 'image';
  if (['.js', '.ts', '.py', '.c', '.cpp', '.h', '.html', '.css', '.json', '.sh'].includes(ext)) return 'code';
  return 'other';
}

async function main() {
  console.log('🌱 开始执行知识库数据库 Seed 初始化...');

  const defaultPasswordHash = await bcrypt.hash('Admin123456', 12);

  // 1. 查找或创建默认演示用户 (admin@knowledge.local)
  let user = await prisma.user.findFirst({
    where: { email: 'admin@knowledge.local' }
  });

  if (!user) {
    user = await prisma.user.create({
      data: {
        email: 'admin@knowledge.local',
        username: 'Leon Vasari',
        passwordHash: defaultPasswordHash
      }
    });
    console.log(`👤 创建默认演示用户成功: ${user.username} (${user.email})`);
  } else {
    await prisma.user.update({
      where: { id: user.id },
      data: { passwordHash: defaultPasswordHash }
    });
    console.log(`👤 默认演示用户已更新密码哈希: ${user.username} (${user.email})`);
  }

  // 2. 查找或创建默认知识库工作区
  let workspace = await prisma.workspace.findFirst({
    where: { userId: user.id }
  });

  if (!workspace) {
    workspace = await prisma.workspace.create({
      data: {
        userId: user.id,
        name: 'AI 通用知识库',
        rootDir: path.resolve(ENV.STORAGE_DIR, 'workspaces')
      }
    });
    console.log(`📁 创建默认工作区成功: [${workspace.id}] ${workspace.name}`);
  } else {
    console.log(`📁 默认工作区已存在: [${workspace.id}] ${workspace.name}`);
  }

  // 3. 准备工作区磁盘物理存储路径
  const wsStorageDir = path.resolve(ENV.STORAGE_DIR, 'workspaces', workspace.id);
  if (!fs.existsSync(wsStorageDir)) {
    fs.mkdirSync(wsStorageDir, { recursive: true });
  }

  // 4. 将本地演示演示文件导入并登记索引
  const kbSourceDir = ENV.KB_DIR;
  let importedFolders = 0;
  let importedFiles = 0;

  if (fs.existsSync(kbSourceDir)) {
    console.log(`📦 检测到本地演示源目录: ${kbSourceDir}，开始递归同步至 ${wsStorageDir}...`);

    // 目录路径与数据库节点 ID 映射表
    const folderIdMap = new Map<string, string>();

    // 递归遍历并导入
    async function traverseAndImport(currentSrcDir: string, currentRelDir: string, parentNodeId: string | null) {
      const items = fs.readdirSync(currentSrcDir);

      for (const item of items) {
        // 排除隐藏文件或临时文件
        if (item.startsWith('.')) continue;

        const srcPath = path.join(currentSrcDir, item);
        const relPath = currentRelDir ? `${currentRelDir}/${item}` : item;
        const stat = fs.statSync(srcPath);

        if (stat.isDirectory()) {
          const destDir = path.resolve(wsStorageDir, relPath);
          if (!fs.existsSync(destDir)) {
            fs.mkdirSync(destDir, { recursive: true });
          }

          let folderNode = await prisma.fileNode.findFirst({
            where: { workspaceId: workspace!.id, path: relPath }
          });

          if (!folderNode) {
            folderNode = await prisma.fileNode.create({
              data: {
                workspaceId: workspace!.id,
                parentId: parentNodeId,
                name: item,
                path: relPath,
                type: 'folder',
                size: 0,
                storagePath: destDir,
                tags: JSON.stringify(['category', item.split('_')[0]])
              }
            });
            importedFolders++;
          }

          folderIdMap.set(relPath, folderNode.id);
          await traverseAndImport(srcPath, relPath, folderNode.id);
        } else if (stat.isFile()) {
          const destFile = path.resolve(wsStorageDir, relPath);
          fs.copyFileSync(srcPath, destFile);

          const type = detectFileType(item);
          let contentIndex: string | null = null;

          if (type === 'markdown' || type === 'code') {
            try {
              contentIndex = fs.readFileSync(destFile, 'utf-8');
            } catch {
              // ignore
            }
          } else if (type === 'pdf') {
            try {
              const buf = fs.readFileSync(destFile);
              contentIndex = await extractTextFromPdf(buf);
            } catch {
              // ignore
            }
          }

          const existingFile = await prisma.fileNode.findFirst({
            where: { workspaceId: workspace!.id, path: relPath }
          });

          const tags = [type, path.extname(item).replace('.', '')].filter(Boolean);

          if (!existingFile) {
            await prisma.fileNode.create({
              data: {
                workspaceId: workspace!.id,
                parentId: parentNodeId,
                name: item,
                path: relPath,
                type,
                size: stat.size,
                storagePath: destFile,
                contentIndex,
                tags: JSON.stringify(tags)
              }
            });
            importedFiles++;
          } else {
            // 同步最新磁盘路径与全文索引
            await prisma.fileNode.update({
              where: { id: existingFile.id },
              data: {
                size: stat.size,
                storagePath: destFile,
                contentIndex: contentIndex || existingFile.contentIndex,
                updatedAt: new Date()
              }
            });
          }
        }
      }
    }

    await traverseAndImport(kbSourceDir, '', null);
  }

  console.log('====================================================');
  console.log('🎉 数据库 Seed 初始化完成!');
  console.log(`📊 统计: 成功导入/更新 ${importedFolders} 个文件夹, ${importedFiles} 个文件`);
  console.log(`📁 存储根路径: ${wsStorageDir}`);
  console.log('====================================================');
}

main()
  .catch(err => {
    console.error('❌ Seed 初始化失败:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
