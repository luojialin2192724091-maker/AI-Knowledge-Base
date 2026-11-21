async function testAuth() {
  const BASE = 'http://localhost:3000/api';

  // 1. Health
  const rHealth = await fetch(`${BASE}/health`).then(r => r.json());
  console.log('1. Health check:', rHealth.code === 200 ? '✅ [PASS]' : '❌ [FAIL]');

  // 2. Unauthenticated access blocked
  const rUnauth = await fetch(`${BASE}/workspaces`);
  console.log('2. Unauthenticated blocked (401):', rUnauth.status === 401 ? '✅ [PASS]' : '❌ [FAIL]');

  // 3. Login
  const rLogin = await fetch(`${BASE}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'admin@knowledge.local', password: 'Admin123456' })
  }).then(r => r.json());
  console.log('3. Login with bcrypt hash:', rLogin.code === 200 && rLogin.data.accessToken ? '✅ [PASS]' : '❌ [FAIL]');

  const token = rLogin.data.accessToken;
  const refreshToken = rLogin.data.refreshToken;

  // 4. Me endpoint
  const rMe = await fetch(`${BASE}/auth/me`, {
    headers: { Authorization: 'Bearer ' + token }
  }).then(r => r.json());
  console.log('4. Profile /auth/me check:', rMe.code === 200 && rMe.data.email === 'admin@knowledge.local' ? '✅ [PASS]' : '❌ [FAIL]');

  // 5. Protected workspaces endpoint
  const rWs = await fetch(`${BASE}/workspaces`, {
    headers: { Authorization: 'Bearer ' + token }
  }).then(r => r.json());
  console.log('5. Protected workspaces check:', rWs.code === 200 && Array.isArray(rWs.data) ? '✅ [PASS]' : '❌ [FAIL]');

  // 6. Refresh token
  const rRefresh = await fetch(`${BASE}/auth/refresh`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ refreshToken })
  }).then(r => r.json());
  console.log('6. Refresh token check:', rRefresh.code === 200 && rRefresh.data.accessToken ? '✅ [PASS]' : '❌ [FAIL]');

  // 7. Register new user
  const rand = Math.floor(Math.random() * 100000);
  const rReg = await fetch(`${BASE}/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: `user${rand}@example.com`, username: `User${rand}`, password: `Password123` })
  }).then(r => r.json());
  console.log('7. Register & auto-init workspace check:', rReg.code === 201 && rReg.data.accessToken ? '✅ [PASS]' : '❌ [FAIL]');
}

testAuth().catch(console.error);
