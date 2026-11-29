#!/usr/bin/env node
// 本地联调入口：自动建表 + 播种开发配对码，然后启动 wrangler dev。
// 用法：npm run dev:relay（根目录）
//
// 开发码固定为 AAAA111111（与 docs/SPEC.md「本地联调」一致），每次启动都
// 刷新 10 分钟有效期；本地 D1 只绑在 127.0.0.1，固定码没有安全影响。
//
// 不走 npx：Windows 上 spawn npx.cmd 必须开 shell（否则 EINVAL），而 shell
// 模式又会把含空格的 SQL 参数拆散。这里直接用本机 node 拉起 wrangler 的
// JS 入口（和 npm shim 做的事一致），三个平台行为相同。
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';

const DEV_CODE = 'AAAA111111';

// wrangler 的 exports 没暴露 bin 子路径，先定位它的 package.json 再拼 bin 路径
const require = createRequire(import.meta.url);
const wranglerJs = join(
  dirname(require.resolve('wrangler/package.json')),
  'bin',
  'wrangler.js',
);

// args 是 wrangler 的子命令参数（不含「wrangler」本身）
function run(args) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [wranglerJs, ...args], { stdio: 'inherit' });
    child.on('exit', (code, signal) => {
      // Ctrl+C / kill 停掉 wrangler 属于正常退出，不当失败处理
      if (code === 0 || signal) resolve();
      else reject(new Error(`退出码 ${code}`));
    });
    child.on('error', reject);
  });
}

const seedSql =
  `INSERT INTO pairing_codes (code, expires_at) VALUES ('${DEV_CODE}', ` +
  `strftime('%Y-%m-%dT%H:%M:%fZ','now','+10 minutes')) ` +
  `ON CONFLICT(code) DO UPDATE SET expires_at = excluded.expires_at, used_at = NULL, claim_id = NULL`;

try {
  // schema.sql 全部 IF NOT EXISTS，重复执行无害
  await run(['d1', 'execute', 'tada', '--local', '--file=./schema.sql']);
  await run(['d1', 'execute', 'tada', '--local', '--command', seedSql]);
} catch (error) {
  console.error('\n播种开发配对码失败：', error.message);
  console.error('请确认 relay/wrangler.toml 存在（首次先从 wrangler.toml.example 复制）。');
  process.exit(1);
}

console.log(`\n开发配对码: ${DEV_CODE}   （每次启动刷新，10 分钟内有效）`);
console.log('配对链接（前端 dev server）: http://localhost:5173/pair?code=' + DEV_CODE + '\n');

try {
  await run(['dev']);
} catch (error) {
  console.error('\nwrangler dev 退出：', error.message);
  process.exit(1);
}
