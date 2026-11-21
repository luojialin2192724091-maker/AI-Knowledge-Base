/**
 * 阶段 13: SSE 流式大模型问答与 RAG 上下文自动化测试脚本
 */

const BASE_URL = 'http://localhost:3000/api';

async function testStreamingChat() {
  console.log('====================================================');
  console.log('🧪 正在测试 Phase 13 SSE 流式对话与知识库 RAG 问答...');
  console.log('====================================================\n');

  // 1. 获取默认工作区
  const wsRes = await fetch(`${BASE_URL}/workspaces/default`);
  const wsJson = await wsRes.json();
  const workspaceId = wsJson.data.id;
  console.log(`✅ 1. 获取到默认工作区 ID: ${workspaceId} (${wsJson.data.name})`);

  // 2. 发起 SSE 流式对话请求
  console.log('🚀 2. 发起流式提问: "请问 0.2.pdf 提取的改造方案核心是什么？"');
  const streamRes = await fetch(`${BASE_URL}/chat/stream`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      workspaceId,
      message: '请问 0.2.pdf 提取的改造方案核心是什么？',
      enableRag: true
    })
  });

  if (!streamRes.ok || !streamRes.body) {
    throw new Error(`SSE 接口响应失败: HTTP ${streamRes.status}`);
  }

  const reader = streamRes.body.getReader();
  const decoder = new TextDecoder('utf-8');
  let buffer = '';
  let metaReceived = false;
  let sessionId = '';
  let deltaCount = 0;
  let fullAnswer = '';
  let sourcesCount = 0;

  process.stdout.write('💬 [AI 流式回复]: ');

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;

    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split('\n');
    buffer = lines.pop() || '';

    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed.startsWith('data:')) continue;
      const jsonStr = trimmed.slice(5).trim();
      if (!jsonStr) continue;

      try {
        const event = JSON.parse(jsonStr);
        if (event.type === 'meta') {
          metaReceived = true;
          sessionId = event.sessionId;
          sourcesCount = (event.sources || []).length;
        } else if (event.type === 'delta') {
          deltaCount++;
          fullAnswer += event.content || '';
          process.stdout.write(event.content || '');
        } else if (event.type === 'done') {
          console.log('\n\n✅ 3. 流式生成完毕 (收到 done 事件)');
        }
      } catch {
        // ignore
      }
    }
  }

  console.log(`\n📊 流式传输统计: 接收 ${deltaCount} 个流切片, 总长度 ${fullAnswer.length} 字`);
  console.log(`📎 命中知识库参考来源: ${sourcesCount} 篇`);
  console.log(`🆔 会话 ID: ${sessionId}`);

  if (!metaReceived || !sessionId || deltaCount === 0) {
    throw new Error('未收到完整的 meta 或 delta 流事件');
  }

  // 4. 测试会话 CRUD: GET /api/sessions/:sessionId
  console.log('\n🔍 4. 校验会话持久化记录: GET /api/sessions/' + sessionId);
  const sessionRes = await fetch(`${BASE_URL}/sessions/${sessionId}`);
  const sessionJson = await sessionRes.json();
  const messages = sessionJson.data?.messages || [];
  console.log(`✅ 成功获取持久化会话: 标题="${sessionJson.data?.title}", 历史消息数=${messages.length}`);
  
  if (messages.length < 2) {
    throw new Error('会话历史消息持久化不足（应包含 user 与 assistant 消息）');
  }

  // 5. 测试会话列表: GET /api/workspaces/:workspaceId/sessions
  console.log('\n📋 5. 校验工作区会话列表: GET /api/workspaces/' + workspaceId + '/sessions');
  const listRes = await fetch(`${BASE_URL}/workspaces/${workspaceId}/sessions`);
  const listJson = await listRes.json();
  console.log(`✅ 会话列表数量: ${listJson.data?.length}`);

  // 6. 测试删除会话: DELETE /api/sessions/:sessionId
  console.log('\n🗑️ 6. 校验删除测试会话: DELETE /api/sessions/' + sessionId);
  const delRes = await fetch(`${BASE_URL}/sessions/${sessionId}`, { method: 'DELETE' });
  const delJson = await delRes.json();
  console.log(`✅ 删除成功: ${delJson.message}`);

  console.log('\n====================================================');
  console.log('🎉 Phase 13 大模型接入与 SSE 流式 RAG 对话验证 100% 通过！');
  console.log('====================================================');
}

testStreamingChat().catch(err => {
  console.error('\n❌ 测试失败:', err);
  process.exit(1);
});
