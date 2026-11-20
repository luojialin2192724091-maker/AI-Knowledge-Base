import http from 'http';
import fs from 'fs';
import path from 'path';

const BASE_URL = 'http://127.0.0.1:3000';

function request(url, options = {}, postData = null) {
  return new Promise((resolve, reject) => {
    const start = performance.now();
    const u = new URL(url);
    const reqOptions = {
      hostname: u.hostname,
      port: u.port || 80,
      path: u.pathname + u.search,
      method: options.method || 'GET',
      headers: options.headers || {}
    };

    if (postData) {
      reqOptions.headers['Content-Type'] = 'application/json';
      reqOptions.headers['Content-Length'] = Buffer.byteLength(postData);
    }

    const req = http.request(reqOptions, (res) => {
      let data = '';
      res.on('data', chunk => { data += chunk; });
      res.on('end', () => {
        const duration = performance.now() - start;
        resolve({
          statusCode: res.statusCode,
          duration,
          data
        });
      });
    });

    req.on('error', err => reject(err));
    if (postData) req.write(postData);
    req.end();
  });
}

function calculateStats(latencies) {
  latencies.sort((a, b) => a - b);
  const sum = latencies.reduce((a, b) => a + b, 0);
  const avg = sum / latencies.length;
  const min = latencies[0];
  const max = latencies[latencies.length - 1];
  const p50 = latencies[Math.floor(latencies.length * 0.50)];
  const p90 = latencies[Math.floor(latencies.length * 0.90)];
  const p95 = latencies[Math.floor(latencies.length * 0.95)];
  const p99 = latencies[Math.floor(latencies.length * 0.99)];
  return { avg, min, max, p50, p90, p95, p99, count: latencies.length };
}

async function runBenchmark(name, totalRequests, concurrency, fn) {
  console.log(`\n======================================================`);
  console.log(`🚀 开始测试: [${name}]`);
  console.log(`   请求总量: ${totalRequests} | 并发数: ${concurrency}`);
  console.log(`------------------------------------------------------`);

  const latencies = [];
  let successCount = 0;
  let failCount = 0;
  let currentIndex = 0;

  const startTime = performance.now();

  async function worker() {
    while (currentIndex < totalRequests) {
      const idx = currentIndex++;
      try {
        const res = await fn(idx);
        if (res.statusCode >= 200 && res.statusCode < 400) {
          successCount++;
          latencies.push(res.duration);
        } else {
          failCount++;
        }
      } catch (err) {
        failCount++;
      }
    }
  }

  const workers = Array.from({ length: concurrency }, () => worker());
  await Promise.all(workers);

  const totalTimeSec = (performance.now() - startTime) / 1000;
  const qps = (totalRequests / totalTimeSec).toFixed(2);
  const stats = calculateStats(latencies);

  console.log(`✅ 测试完成!`);
  console.log(`   耗时: ${totalTimeSec.toFixed(2)}s | 吞吐量 (QPS): ${qps} req/s`);
  console.log(`   成功: ${successCount} | 失败: ${failCount} (失败率: ${((failCount / totalRequests) * 100).toFixed(2)}%)`);
  console.log(`   平均延迟: ${stats.avg.toFixed(2)}ms`);
  console.log(`   P50: ${stats.p50.toFixed(2)}ms | P95: ${stats.p95.toFixed(2)}ms | P99: ${stats.p99.toFixed(2)}ms`);
  console.log(`   Min: ${stats.min.toFixed(2)}ms | Max: ${stats.max.toFixed(2)}ms`);

  return { name, totalRequests, concurrency, totalTimeSec, qps, successCount, failCount, stats };
}

async function runAllTests() {
  const memBefore = process.memoryUsage();
  console.log('📌 初始内存占用:', (memBefore.rss / 1024 / 1024).toFixed(2), 'MB');

  const results = [];

  // Test 1: Status endpoint (Lightweight API)
  results.push(await runBenchmark(
    'GET /api/status (基础状态接口并发压测)',
    500,
    50,
    () => request(`${BASE_URL}/api/status`)
  ));

  // Test 2: Tree generation (File system read & traversal)
  results.push(await runBenchmark(
    'GET /api/tree (知识库全目录树深度遍历压测)',
    200,
    20,
    () => request(`${BASE_URL}/api/tree`)
  ));

  // Test 3: Read Document (INDEX.md)
  results.push(await runBenchmark(
    'GET /api/file (文档读取与解析高频并发)',
    300,
    30,
    () => request(`${BASE_URL}/api/file?path=INDEX.md`)
  ));

  // Test 4: Concurrent File Creation & Auto-indexing
  console.log('\n📝 准备测试并发写入与自动索引...');
  results.push(await runBenchmark(
    'POST /api/file (并发写入笔记与实时触发索引)',
    100,
    10,
    (idx) => {
      const payload = JSON.stringify({
        path: `99_AI_Inbox/new_drafts/stress_test_doc_${idx}.md`,
        content: `# 并发压测文档 ${idx}\n\n压测写入时间: ${new Date().toISOString()}\n\n这是高并发压测生成的自动化内容。`
      });
      return request(`${BASE_URL}/api/file`, { method: 'POST' }, payload);
    }
  ));

  // Clean up created test files
  console.log('\n🧹 正在清理压测临时文件...');
  let cleaned = 0;
  for (let i = 0; i < 100; i++) {
    try {
      await request(`${BASE_URL}/api/file?path=99_AI_Inbox/new_drafts/stress_test_doc_${i}.md`, { method: 'DELETE' });
      cleaned++;
    } catch (e) {}
  }
  console.log(`   已成功清理 ${cleaned} 个压测临时文件，总索引已自动更新`);

  // Test 5: Big Markdown File test (100KB+ text document)
  console.log('\n📚 准备测试超大长文档 (100KB+) 写入与读取性能...');
  const bigContent = '# 📚 超长知识库综合档案\n\n' + ('## 章节小结\n这是压力测试自动生成的长文档章节内容。包含了大量段落、表格与代码块。\n\n| ID | 指标 | 状态 |\n|---|---|---|\n| 1 | CPU | 正常 |\n| 2 | RAM | 良好 |\n\n```javascript\nfunction test() { return true; }\n```\n\n'.repeat(300));
  
  const bigStart = performance.now();
  await request(`${BASE_URL}/api/file`, { method: 'POST' }, JSON.stringify({
    path: '99_AI_Inbox/new_drafts/big_document_test.md',
    content: bigContent
  }));
  const bigWriteTime = performance.now() - bigStart;

  const bigReadStart = performance.now();
  const readRes = await request(`${BASE_URL}/api/file?path=99_AI_Inbox/new_drafts/big_document_test.md`);
  const bigReadTime = performance.now() - bigReadStart;

  // Clean big test file
  await request(`${BASE_URL}/api/file?path=99_AI_Inbox/new_drafts/big_document_test.md`, { method: 'DELETE' });

  console.log(`✅ 100KB+ 超长文档测试完成:`);
  console.log(`   文件体积: ${(bigContent.length / 1024).toFixed(2)} KB`);
  console.log(`   写入与全库更新耗时: ${bigWriteTime.toFixed(2)} ms`);
  console.log(`   读取耗时: ${bigReadTime.toFixed(2)} ms`);

  const memAfter = process.memoryUsage();
  console.log('\n📌 压测后内存占用:', (memAfter.rss / 1024 / 1024).toFixed(2), 'MB');
  console.log('======================================================\n');

  // Save report JSON for formatting
  fs.writeFileSync('stress-test-report.json', JSON.stringify({
    timestamp: new Date().toISOString(),
    results,
    bigDocTest: {
      sizeKb: (bigContent.length / 1024).toFixed(2),
      writeTimeMs: bigWriteTime.toFixed(2),
      readTimeMs: bigReadTime.toFixed(2)
    },
    memory: {
      beforeRssMb: (memBefore.rss / 1024 / 1024).toFixed(2),
      afterRssMb: (memAfter.rss / 1024 / 1024).toFixed(2)
    }
  }, null, 2));
}

runAllTests().catch(console.error);
