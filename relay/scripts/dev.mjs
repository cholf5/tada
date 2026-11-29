#!/usr/bin/env node
// 本地联调入口：自动建表 + 播种开发配对码，然后启动 wrangler dev。
// 用法：npm run dev:relay（根目录）
//
// 开发码固定为 AAAA111111（与 docs/SPEC.md「本地联调」一致），每次启动都
// 刷新 10 分钟有效期；本地 D1 只绑在 127.0.0.1，固定码没有安全影响。
import { spawn } from 'node:child_process';

const DEV_CODE = 'AAAA111111';
const npx = process.platform === 'win32' ? 'npx.cmd' : 'npx';

function run(args) {
  return new Promise((resolve, reject) => {
    const child = spawn(npx, args, { stdio: 'inherit' });
    child.on('exit', (code) => (code === 0 ? resolve() : reject(new Error(`退出码 ${code}`))));
    child.on('error', reject);
  });
}

const seedSql =
  `INSERT INTO pairing_codes (code, expires_at) VALUES ('${DEV_CODE}', ` +
  `strftime('%Y-%m-%dT%H:%M:%fZ','now','+10 minutes')) ` +
  `ON CONFLICT(code) DO UPDATE SET expires_at = excluded.expires_at, used_at = NULL, claim_id = NULL`;

try {
  // schema.sql 全部 IF NOT EXISTS，重复执行无害
  await run(['wrangler', 'd1', 'execute', 'tada', '--local', '--file=./schema.sql']);
  await run(['wrangler', 'd1', 'execute', 'tada', '--local', '--command', seedSql]);
} catch (error) {
  console.error('\n播种开发配对码失败：', error.message);
  console.error('请确认 relay/wrangler.toml 存在（首次先从 wrangler.toml.example 复制）。');
  process.exit(1);
}

console.log(`\n开发配对码: ${DEV_CODE}   （每次启动刷新，10 分钟内有效）`);
console.log('配对链接（前端 dev server）: http://localhost:5173/pair?code=' + DEV_CODE + '\n');

await run(['wrangler', 'dev']);
