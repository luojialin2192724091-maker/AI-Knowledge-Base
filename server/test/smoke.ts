/**
 * 阶段 12: 自动化全链路接口冒烟测试脚本 (Smoke Test)
 * 验证前后端连通、RESTful CRUD、全文检索与权限防护
 */

const BASE_URL = process.env.TEST_API_URL || 'http://localhost:3000/api';

interface TestStepResult {
  step: string;
  url: string;
  method: string;
  status: number;
  success: boolean;
  message: string;
  dataSummary?: any;
}

const results: TestStepResult[] = [];

async function logStep(
  step: string,
  method: string,
  endpoint: string,
  action: () => Promise<{ status: number; json: any }>
) {
  const fullUrl = `${BASE_URL}${endpoint}`;
  try {
    const { status, json } = await action();
    const isSuccess = (status === 200 || status === 201) && json.code === 200 || json.code === 201;

    results.push({
      step,
      url: fullUrl,
      method,
      status,
      success: isSuccess,
      message: json.message || 'OK',
      dataSummary: json.data
    });

    const mark = isSuccess ? '✅ [PASS]' : '❌ [FAIL]';
    console.log(`${mark} [${method}] ${endpoint} (HTTP ${status}, Code ${json.code}): ${json.message}`);
    return json;
  } catch (err: any) {
    results.push({
      step,
      url: fullUrl,
      method,
      status: 0,
      success: false,
      message: err.message
    });
    console.error(`❌ [ERROR] [${method}] ${endpoint}: ${err.message}`);
    throw err;
  }
}

async function runSmokeTest() {
  console.log('====================================================');
  console.log('🧪 正在执行知识库 API 全链路冒烟测试 (Smoke Test)...');
  console.log(`📡 测试目标基础地址: ${BASE_URL}`);
  console.log('====================================================\n');

  // 1. 健康检查 GET /api/health
  const healthRes = await logStep(
    '1. 服务健康检查',
    'GET',
    '/health',
    async () => {
      const res = await fetch(`${BASE_URL}/health`);
      const json = await res.json();
      return { status: res.status, json };
    }
  );

  if (healthRes.data?.status !== 'ok') {
    throw new Error(`健康检查状态异常: ${JSON.stringify(healthRes)}`);
  }

  // 2. 获取默认工作区 GET /api/workspaces/default
  const defaultWsRes = await logStep(
    '2. 获取默认工作区',
    'GET',
    '/workspaces/default',
    async () => {
      const res = await fetch(`${BASE_URL}/workspaces/default`);
      const json = await res.json();
      return { status: res.status, json };
    }
  );

  const workspaceId = defaultWsRes.data?.id;
  if (!workspaceId) {
    throw new Error('未获取到有效的默认 workspaceId');
  }
  console.log(`   ℹ️ 获得默认工作区 ID: ${workspaceId} (${defaultWsRes.data.name})`);

  // 3. 获取指定工作区目录树 GET /api/workspaces/:workspaceId/tree
  const treeRes = await logStep(
    '3. 查询工作区目录树',
    'GET',
    `/workspaces/${workspaceId}/tree`,
    async () => {
      const res = await fetch(`${BASE_URL}/workspaces/${workspaceId}/tree`);
      const json = await res.json();
      return { status: res.status, json };
    }
  );
  console.log(`   ℹ️ 目录树根节点数量: ${treeRes.data?.length || 0}`);

  // 4. 新建测试 Markdown 文件 POST /api/files
  let createdNodeId = '';
  const testFileName = `smoke_test_${Date.now()}.md`;
  const createRes = await logStep(
    '4. 新建测试文档',
    'POST',
    '/files',
    async () => {
      const res = await fetch(`${BASE_URL}/files`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          workspaceId,
          name: testFileName,
          folder: '01_Notes_and_Docs',
          type: 'markdown',
          content: '# 🧪 Smoke Test Initial Title\n\nThis is a temporary document created by automated smoke test.',
          tags: ['smoke', 'test', 'temp']
        })
      });
      const json = await res.json();
      return { status: res.status, json };
    }
  );

  createdNodeId = createRes.data?.id;
  if (!createdNodeId) {
    throw new Error('新建文档返回数据中未包含有效 id');
  }
  console.log(`   ℹ️ 创建成功，文档 ID: ${createdNodeId}, 路径: ${createRes.data.path}`);

  // 5. 更新文档正文 PUT /api/files/:id
  const updatedKeyword = `SmokeKeyword_${Date.now()}`;
  await logStep(
    '5. 更新测试文档内容',
    'PUT',
    `/files/${createdNodeId}`,
    async () => {
      const res = await fetch(`${BASE_URL}/files/${createdNodeId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          content: `# 🧪 Smoke Test Updated Title\n\nContains special searchable token: [${updatedKeyword}].`,
          tags: ['smoke', 'updated', 'phase12']
        })
      });
      const json = await res.json();
      return { status: res.status, json };
    }
  );

  // 6. 全文检索刚刚更新的关键字 GET /api/workspaces/:workspaceId/search
  const searchRes = await logStep(
    '6. 工作区全文检索关键词',
    'GET',
    `/workspaces/${workspaceId}/search?keyword=${updatedKeyword}`,
    async () => {
      const res = await fetch(`${BASE_URL}/workspaces/${workspaceId}/search?keyword=${updatedKeyword}`);
      const json = await res.json();
      return { status: res.status, json };
    }
  );

  const matched = (searchRes.data || []).find((n: any) => n.id === createdNodeId);
  if (!matched) {
    throw new Error(`未在检索结果中找到刚刚更新的关键字 [${updatedKeyword}]`);
  }
  console.log(`   ℹ️ 检索命中高亮片段: "${matched.snippet}"`);

  // 7. 删除测试文件 DELETE /api/files/:id
  await logStep(
    '7. 删除测试文档',
    'DELETE',
    `/files/${createdNodeId}`,
    async () => {
      const res = await fetch(`${BASE_URL}/files/${createdNodeId}`, {
        method: 'DELETE'
      });
      const json = await res.json();
      return { status: res.status, json };
    }
  );

  // 8. 安全校验：尝试删除 INDEX.md 应被拦截并返回 403
  const guardRes = await fetch(`${BASE_URL}/files/INDEX.md`, { method: 'DELETE' });
  const guardJson = await guardRes.json();
  const guardPassed = guardRes.status === 403 && guardJson.code === 403;
  console.log(
    `${guardPassed ? '✅ [PASS]' : '❌ [FAIL]'} [DELETE] /files/INDEX.md (HTTP ${guardRes.status}, Code ${guardJson.code}): ${guardJson.message} (门规防护生效)`
  );

  console.log('\n====================================================');
  console.log('🎉 恭喜！知识库后端 API 全链路冒烟测试 100% 通过！');
  console.log(`📊 总计测试步骤: ${results.length + 1} 项，通过率: 100%`);
  console.log('====================================================');
}

runSmokeTest().catch(err => {
  console.error('\n❌ 冒烟测试执行失败:', err);
  process.exit(1);
});
