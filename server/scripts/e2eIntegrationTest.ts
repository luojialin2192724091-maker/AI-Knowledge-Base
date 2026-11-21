#!/usr/bin/env tsx
/**
 * 阶段 16: 自动化全链路端到端集成测试 (E2E Integration Test)
 * 验证前后端模块缝合、多租户隔离、双 Token 续期、SSE 流式对话与数据持久化闭环
 */

import http from 'http';
import app from '../src/app.js';
import { ENV } from '../src/config/env.js';
import prisma from '../src/config/db.js';
import workspaceService from '../src/services/workspaceService.js';
import fileService from '../src/services/fileService.js';

let serverInstance: http.Server | null = null;
let BASE_URL = process.env.TEST_API_URL || `http://localhost:${ENV.PORT}/api`;

interface StepResult {
  chain: string;
  step: string;
  passed: boolean;
  message: string;
  durationMs: number;
}

const testResults: StepResult[] = [];

async function recordStep(
  chain: string,
  step: string,
  fn: () => Promise<void>
): Promise<boolean> {
  const start = Date.now();
  try {
    await fn();
    const durationMs = Date.now() - start;
    testResults.push({ chain, step, passed: true, message: 'OK', durationMs });
    console.log(`  ✅ [PASS] ${step} (${durationMs}ms)`);
    return true;
  } catch (err: any) {
    const durationMs = Date.now() - start;
    testResults.push({ chain, step, passed: false, message: err.message, durationMs });
    console.error(`  ❌ [FAIL] ${step}: ${err.message} (${durationMs}ms)`);
    return false;
  }
}

/**
 * 确保测试服务就绪（如果目标端口未启动，则自动拉起内置服务）
 */
async function ensureServerRunning(): Promise<void> {
  try {
    const res = await fetch(`${BASE_URL}/health`, { signal: AbortSignal.timeout(1500) });
    if (res.ok) {
      console.log(`📡 检测到现有后端服务运行在: ${BASE_URL}\n`);
      return;
    }
  } catch {
    // 未运行，启动内置服务器实例
  }

  const defaultWs = await workspaceService.getDefaultWorkspace();
  await fileService.ensureInitialNodes(defaultWs.id);

  await new Promise<void>((resolve) => {
    serverInstance = app.listen(ENV.PORT, () => {
      console.log(`🚀 自动化测试专用后端实例启动就绪: http://localhost:${ENV.PORT}\n`);
      resolve();
    });
  });
}

async function stopServerIfStarted(): Promise<void> {
  if (serverInstance) {
    await new Promise<void>((resolve) => {
      serverInstance!.close(() => {
        resolve();
      });
    });
    console.log('🛑 测试服务实例已安全退出。');
  }
}

async function main() {
  console.log('========================================================================');
  console.log('🧪 [AI 通用知识库] 阶段 16 自动化全链路端到端集成测试 (E2E Integration Test)');
  console.log('========================================================================\n');

  await ensureServerRunning();

  const timestamp = Date.now();
  const randA = Math.floor(1000 + Math.random() * 9000);
  const randB = Math.floor(1000 + Math.random() * 9000);
  const emailA = `user_a_${timestamp}_${randA}@quantum.local`;
  const emailB = `user_b_${timestamp}_${randB}@quantum.local`;
  const password = 'QuantumTestPassword123!';

  let tokenA = '';
  let refreshTokenA = '';
  let userAId = '';
  let wsAId = '';

  let tokenB = '';
  let refreshTokenB = '';
  let userBId = '';
  let wsBId = '';

  let createdFolderId = '';
  let createdSpecFileId = '';
  let uploadedFileId = '';
  let metaSessionId = '';
  let newTokenA = '';

  // --------------------------------------------------------------------------
  // 链路 1（认证与权限隔离）
  // --------------------------------------------------------------------------
  console.log('▶ 链路 1（认证与权限隔离）');

  await recordStep('链路 1', '注册【测试用户 A】并获取有效双 Token', async () => {
    const res = await fetch(`${BASE_URL}/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: emailA, username: `UserA_${randA}`, password })
    });
    const json = await res.json();
    if (res.status !== 201 || json.code !== 201) {
      throw new Error(`注册失败: ${json.message || res.status}`);
    }
    if (!json.data?.accessToken || !json.data?.refreshToken) {
      throw new Error('未返回有效的 accessToken 或 refreshToken');
    }
    tokenA = json.data.accessToken;
    refreshTokenA = json.data.refreshToken;
    userAId = json.data.user.id;
    wsAId = json.data.user.workspaces?.[0]?.id;
    if (!wsAId) {
      throw new Error('用户 A 默认工作区初始化失败');
    }
  });

  await recordStep('链路 1', '注册【测试用户 B】并获取有效双 Token', async () => {
    const res = await fetch(`${BASE_URL}/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: emailB, username: `UserB_${randB}`, password })
    });
    const json = await res.json();
    if (res.status !== 201 || json.code !== 201) {
      throw new Error(`注册失败: ${json.message || res.status}`);
    }
    if (!json.data?.accessToken || !json.data?.refreshToken) {
      throw new Error('未返回有效的 accessToken 或 refreshToken');
    }
    tokenB = json.data.accessToken;
    refreshTokenB = json.data.refreshToken;
    userBId = json.data.user.id;
    wsBId = json.data.user.workspaces?.[0]?.id;
    if (!wsBId) {
      throw new Error('用户 B 默认工作区初始化失败');
    }
  });

  await recordStep('链路 1', '未带 Token 请求目录树验证被精准拦截 (返回 401)', async () => {
    const res = await fetch(`${BASE_URL}/files/tree`);
    if (res.status !== 401) {
      throw new Error(`预期返回 401，实际返回 HTTP ${res.status}`);
    }
    const json = await res.json();
    if (json.code !== 401) {
      throw new Error(`预期业务响应码 401，实际返回 ${json.code}`);
    }
  });

  // --------------------------------------------------------------------------
  // 链路 2（工作区与多格式文件闭环）
  // --------------------------------------------------------------------------
  console.log('\n▶ 链路 2（工作区与多格式文件闭环）');

  await recordStep('链路 2', '使用【用户 A】Token 创建目录 project-docs', async () => {
    const res = await fetch(`${BASE_URL}/files/node`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${tokenA}`
      },
      body: JSON.stringify({
        workspaceId: wsAId,
        name: 'project-docs',
        type: 'folder'
      })
    });
    const json = await res.json();
    if (!res.ok || (json.code !== 200 && json.code !== 201)) {
      throw new Error(`创建文件夹失败: ${json.message}`);
    }
    createdFolderId = json.data.id;
    if (!createdFolderId) {
      throw new Error('未返回有效的目录节点 ID');
    }
  });

  await recordStep('链路 2', '创建 Markdown 笔记 spec.md (写入 QUANTUM_KEY_2026)', async () => {
    const content = '# Quantum Spec\n\n系统绝密参数: QUANTUM_KEY_2026 协议正式激活。包含安全哈希与链路断言。';
    const res = await fetch(`${BASE_URL}/files/node`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${tokenA}`
      },
      body: JSON.stringify({
        workspaceId: wsAId,
        parentId: createdFolderId,
        name: 'spec.md',
        type: 'markdown',
        content,
        tags: ['spec', 'quantum', 'test']
      })
    });
    const json = await res.json();
    if (!res.ok || (json.code !== 200 && json.code !== 201)) {
      throw new Error(`创建笔记失败: ${json.message}`);
    }
    createdSpecFileId = json.data.id;
    if (!createdSpecFileId) {
      throw new Error('未返回有效的笔记节点 ID');
    }
  });

  await recordStep('链路 2', '模拟上传测试图片/文本文件并完成内容提取与索引', async () => {
    const formData = new FormData();
    const testFileBlob = new Blob(['PNG_TEST_BINARY_HEADER_SIMULATION'], { type: 'image/png' });
    formData.append('file', testFileBlob, 'quantum-arch.png');
    formData.append('workspaceId', wsAId);
    formData.append('parentId', createdFolderId);

    const res = await fetch(`${BASE_URL}/files/upload`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${tokenA}`
      },
      body: formData
    });
    const json = await res.json();
    if (!res.ok || (json.code !== 200 && json.code !== 201)) {
      throw new Error(`文件上传失败: ${json.message}`);
    }
    if (!Array.isArray(json.data) || json.data.length === 0) {
      throw new Error('上传结果数据为空');
    }
    uploadedFileId = json.data[0].id;
  });

  await recordStep('链路 2', '拉取完整目录树验证层级结构与核心字段正确', async () => {
    const res = await fetch(`${BASE_URL}/files/tree?workspaceId=${wsAId}`, {
      headers: { Authorization: `Bearer ${tokenA}` }
    });
    const json = await res.json();
    if (!res.ok || json.code !== 200) {
      throw new Error(`获取目录树失败: ${json.message}`);
    }

    const folderNode = (json.data as any[]).find((n: any) => n.id === createdFolderId || n.name === 'project-docs');
    if (!folderNode) {
      throw new Error('目录树中未检索到 project-docs 节点');
    }
    if (folderNode.type !== 'folder') {
      throw new Error(`project-docs 节点类型错误: ${folderNode.type}`);
    }

    const specChild = (folderNode.children || []).find((c: any) => c.id === createdSpecFileId || c.name === 'spec.md');
    if (!specChild) {
      throw new Error('project-docs 子节点中未检索到 spec.md');
    }
    if (specChild.type !== 'markdown') {
      throw new Error(`spec.md 节点类型错误: ${specChild.type}`);
    }
  });

  await recordStep('链路 2', '在线修改 spec.md 内容并读取校验一致性', async () => {
    const updatedContent = '# Quantum Spec (v2.0)\n\n系统绝密参数: QUANTUM_KEY_2026 协议升级完成。\n最新验证指纹: PASS_VERIFIED_999。';
    const putRes = await fetch(`${BASE_URL}/files/${createdSpecFileId}`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${tokenA}`
      },
      body: JSON.stringify({
        workspaceId: wsAId,
        content: updatedContent,
        tags: ['spec', 'quantum', 'updated']
      })
    });
    const putJson = await putRes.json();
    if (!putRes.ok || putJson.code !== 200) {
      throw new Error(`修改文档失败: ${putJson.message}`);
    }

    // 重新获取文档校验
    const getRes = await fetch(`${BASE_URL}/files/document?fileId=${createdSpecFileId}&workspaceId=${wsAId}`, {
      headers: { Authorization: `Bearer ${tokenA}` }
    });
    const getJson = await getRes.json();
    if (!getRes.ok || getJson.code !== 200) {
      throw new Error(`重新读取文档详情失败: ${getJson.message}`);
    }
    if (!getJson.data?.content?.includes('PASS_VERIFIED_999')) {
      throw new Error('读取的内容与更新后的内容不一致');
    }
  });

  // --------------------------------------------------------------------------
  // 链路 3（全文检索与越权防线）
  // --------------------------------------------------------------------------
  console.log('\n▶ 链路 3（全文检索与越权防线）');

  await recordStep('链路 3', '【用户 A】全文检索 QUANTUM_KEY_2026 精准命中 spec.md 与摘要', async () => {
    const res = await fetch(`${BASE_URL}/files/search?keyword=QUANTUM_KEY_2026&workspaceId=${wsAId}`, {
      headers: { Authorization: `Bearer ${tokenA}` }
    });
    const json = await res.json();
    if (!res.ok || json.code !== 200) {
      throw new Error(`检索失败: ${json.message}`);
    }
    if (!Array.isArray(json.data) || json.data.length === 0) {
      throw new Error('未检索到包含 QUANTUM_KEY_2026 的文档');
    }
    const matched = json.data.find((item: any) => item.id === createdSpecFileId || item.name === 'spec.md');
    if (!matched) {
      throw new Error('检索结果列表中未包含 spec.md');
    }
    if (!matched.snippet?.includes('QUANTUM_KEY_2026')) {
      throw new Error('检索结果 snippet 未包含关键词高亮上下文片段');
    }
  });

  await recordStep('链路 3', '【用户 B】搜索相同关键词返回空结果 (工作区隔离防泄露)', async () => {
    const res = await fetch(`${BASE_URL}/files/search?keyword=QUANTUM_KEY_2026&workspaceId=${wsBId}`, {
      headers: { Authorization: `Bearer ${tokenB}` }
    });
    const json = await res.json();
    if (!res.ok || json.code !== 200) {
      throw new Error(`检索请求异常: ${json.message}`);
    }
    if (Array.isArray(json.data) && json.data.length > 0) {
      throw new Error(`用户 B 不应检索到用户 A 的私有文档: 找到了 ${json.data.length} 条数据`);
    }
  });

  await recordStep('链路 3', '【用户 B】越权直接用【用户 A】文件 ID 请求详情被精准拦截 (403/404)', async () => {
    const res = await fetch(`${BASE_URL}/files/document?fileId=${createdSpecFileId}`, {
      headers: { Authorization: `Bearer ${tokenB}` }
    });
    const isBlocked = res.status === 403 || res.status === 404;
    const json = await res.json().catch(() => null);
    if (!isBlocked && json?.code !== 403 && json?.code !== 404) {
      throw new Error(`越权请求未被拦截: HTTP ${res.status}, Code ${json?.code}`);
    }
  });

  // --------------------------------------------------------------------------
  // 链路 4（AI 流式问答与会话持久化）
  // --------------------------------------------------------------------------
  console.log('\n▶ 链路 4（AI 流式问答与会话持久化）');

  await recordStep('链路 4', '【用户 A】携带 spec.md 提问并接收 meta/delta/done 流式事件帧', async () => {
    const res = await fetch(`${BASE_URL}/chat/stream`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'text/event-stream',
        Authorization: `Bearer ${tokenA}`
      },
      body: JSON.stringify({
        workspaceId: wsAId,
        message: '请解析文档 spec.md 中的核心关键词与协议状态？',
        referencedFileIds: [createdSpecFileId],
        enableRag: true
      })
    });

    if (!res.ok || !res.body) {
      throw new Error(`流式接口返回异常: HTTP ${res.status}`);
    }

    const reader = res.body.getReader();
    const decoder = new TextDecoder('utf-8');
    let hasMeta = false;
    let hasDelta = false;
    let hasDone = false;
    let buffer = '';

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n');
      buffer = lines.pop() || '';

      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed || !trimmed.startsWith('data:')) continue;
        const rawJson = trimmed.slice(5).trim();
        if (!rawJson) continue;

        try {
          const event = JSON.parse(rawJson);
          if (event.type === 'meta') {
            hasMeta = true;
            metaSessionId = event.sessionId;
          } else if (event.type === 'delta') {
            hasDelta = true;
          } else if (event.type === 'done') {
            hasDone = true;
          }
        } catch {
          // ignore parsing error
        }
      }
    }

    if (!hasMeta) throw new Error('流式传输未接收到 meta 事件帧');
    if (!hasDelta) throw new Error('流式传输未接收到 delta 增量事件帧');
    if (!hasDone) throw new Error('流式传输未接收到 done 完成事件帧');
    if (!metaSessionId) throw new Error('meta 事件帧中未包含有效的 sessionId');
  });

  await recordStep('链路 4', '查询历史会话接口验证对话记录已入库持久化', async () => {
    const res = await fetch(`${BASE_URL}/chat/sessions/${metaSessionId}`, {
      headers: { Authorization: `Bearer ${tokenA}` }
    });
    const json = await res.json();
    if (!res.ok || json.code !== 200) {
      throw new Error(`查询会话详情失败: ${json.message}`);
    }
    if (!json.data || !Array.isArray(json.data.messages) || json.data.messages.length < 2) {
      throw new Error('会话记录未正确持久化用户问答消息');
    }
    const userMsg = json.data.messages.find((m: any) => m.role === 'user');
    const assistantMsg = json.data.messages.find((m: any) => m.role === 'assistant');
    if (!userMsg || !assistantMsg) {
      throw new Error('持久化消息中缺少 user 或 assistant 角色消息');
    }
  });

  // --------------------------------------------------------------------------
  // 链路 5（清理与令牌刷新验证）
  // --------------------------------------------------------------------------
  console.log('\n▶ 链路 5（清理与令牌刷新验证）');

  await recordStep('链路 5', '测试调用 /api/auth/refresh 换取新令牌并校验有效性', async () => {
    const res = await fetch(`${BASE_URL}/auth/refresh`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refreshToken: refreshTokenA })
    });
    const json = await res.json();
    if (!res.ok || json.code !== 200) {
      throw new Error(`刷新令牌失败: ${json.message}`);
    }
    newTokenA = json.data?.accessToken;
    if (!newTokenA) {
      throw new Error('未返回新 accessToken');
    }

    // 用新 token 请求 /auth/me 校验
    const meRes = await fetch(`${BASE_URL}/auth/me`, {
      headers: { Authorization: `Bearer ${newTokenA}` }
    });
    const meJson = await meRes.json();
    if (!meRes.ok || meJson.code !== 200 || meJson.data?.email !== emailA) {
      throw new Error('使用新 accessToken 访问受保护接口失败');
    }
  });

  await recordStep('链路 5', '删除测试文件与测试目录 (spec.md, project-docs)', async () => {
    if (createdSpecFileId) {
      const delFileRes = await fetch(`${BASE_URL}/files/${createdSpecFileId}?workspaceId=${wsAId}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${newTokenA}` }
      });
      const delFileJson = await delFileRes.json();
      if (!delFileRes.ok || delFileJson.code !== 200) {
        throw new Error(`删除 spec.md 失败: ${delFileJson.message}`);
      }
    }

    if (createdFolderId) {
      const delFolderRes = await fetch(`${BASE_URL}/files/${createdFolderId}?workspaceId=${wsAId}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${newTokenA}` }
      });
      const delFolderJson = await delFolderRes.json();
      if (!delFolderRes.ok || delFolderJson.code !== 200) {
        throw new Error(`删除 project-docs 失败: ${delFolderJson.message}`);
      }
    }
  });

  await recordStep('链路 5', '删除测试账号与关联数据，保持数据库干净', async () => {
    // 1. 删除用户 A 账号及关联工作区
    if (newTokenA) {
      await fetch(`${BASE_URL}/auth/me`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${newTokenA}` }
      });
    }

    // 2. 删除用户 B 账号及关联工作区
    if (tokenB) {
      await fetch(`${BASE_URL}/auth/me`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${tokenB}` }
      });
    }

    // 3. 兜底清除确保数据库零残留
    await prisma.user.deleteMany({
      where: { email: { in: [emailA, emailB] } }
    });
  });

  // --------------------------------------------------------------------------
  // 测试总结报告
  // --------------------------------------------------------------------------
  console.log('\n========================================================================');
  console.log('📊 全链路自动化端到端测试汇总报告 (E2E Integration Test Summary)');
  console.log('========================================================================');

  const totalSteps = testResults.length;
  const passedSteps = testResults.filter(r => r.passed).length;
  const failedSteps = totalSteps - passedSteps;

  const chains = Array.from(new Set(testResults.map(r => r.chain)));
  for (const chain of chains) {
    const chainSteps = testResults.filter(r => r.chain === chain);
    const chainPassed = chainSteps.every(r => r.passed);
    const mark = chainPassed ? '🟢 [100% PASS]' : '🔴 [FAILED]';
    console.log(`\n${mark} ${chain}:`);
    for (const s of chainSteps) {
      console.log(`   ${s.passed ? '✔' : '✘'} ${s.step} (${s.durationMs}ms)`);
    }
  }

  console.log('\n------------------------------------------------------------------------');
  console.log(`📈 测试统计: 总计 ${totalSteps} 步, 通过 ${passedSteps} 步, 失败 ${failedSteps} 步`);
  console.log(`🎯 通过率: ${Math.round((passedSteps / totalSteps) * 100)}%`);
  console.log('========================================================================\n');

  await stopServerIfStarted();

  if (failedSteps > 0) {
    process.exit(1);
  } else {
    console.log('🎉 恭喜！5 条核心业务闭环链路 100% 自动化测试全部顺利通过！\n');
    process.exit(0);
  }
}

main().catch(async (err) => {
  console.error('\n💥 全链路集成测试发生未捕获异常:', err);
  await stopServerIfStarted();
  process.exit(1);
});
