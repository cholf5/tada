#!/usr/bin/env node
/**
 * 一键发版（仓库发布）。
 *
 * 做的事：预检 → CI 同等校验 → 版本号 → CHANGELOG → 提交 → 打 tag →
 * push → 用 gh 创建 GitHub Release。
 *
 * 不做的事：Cloudflare 部署（npm run deploy / wrangler）需要账号，按项目约定
 * 不在这里自动执行。发版完成后由维护者自行决定是否部署。
 *
 * 用法：
 *   npm run release -- --dry-run
 *   npm run release -- --yes
 *   npm run release -- --yes --version 1.2.0
 *
 * 详细说明见 .claude/skills/tada-release/SKILL.md。
 */

import { spawnSync } from 'node:child_process';
import {
  existsSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import readline from 'node:readline';
import { fileURLToPath } from 'node:url';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
process.chdir(repoRoot);

const isWindows = process.platform === 'win32';
const NPM = isWindows ? 'npm.cmd' : 'npm';
const NPM_CLI = process.env.npm_execpath || '';
const GH = isWindows ? 'gh.exe' : 'gh';
const GIT = 'git';

const SEMVER_RE = /^(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?$/;
const RELEASE_COMMIT_RE = /^(?:docs:\s*发布 v|chore\(release\):)/;

/** 变更分组：顺序也是 CHANGELOG 里的展示顺序。 */
const SECTIONS = [
  ['feat', '新功能'],
  ['fix', '修复'],
  ['perf', '性能'],
  ['refactor', '重构'],
  ['docs', '文档'],
  ['test', '测试'],
];
const KNOWN_TYPES = new Set(SECTIONS.map(([type]) => type));

function parseArgs(argv) {
  const opts = {
    dryRun: false,
    yes: false,
    version: null,
    bump: null,
    branch: 'main',
    skipChecks: false,
    skipAudit: false,
    noPush: false,
    noRelease: false,
    from: null,
    check: false,
    allowEmpty: false,
    help: false,
  };

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    const takeValue = (name) => {
      const value = argv[i + 1];
      if (!value || value.startsWith('--')) {
        throw new Error(`${name} 需要一个值`);
      }
      i += 1;
      return value;
    };

    switch (arg) {
      case '--dry-run':
        opts.dryRun = true;
        break;
      case '--yes':
      case '-y':
        opts.yes = true;
        break;
      case '--version':
        opts.version = takeValue('--version');
        break;
      case '--bump':
        opts.bump = takeValue('--bump');
        break;
      case '--branch':
        opts.branch = takeValue('--branch');
        break;
      case '--skip-checks':
        opts.skipChecks = true;
        break;
      case '--skip-audit':
        opts.skipAudit = true;
        break;
      case '--no-push':
        opts.noPush = true;
        break;
      case '--no-release':
        opts.noRelease = true;
        break;
      case '--from':
        opts.from = takeValue('--from');
        break;
      case '--check':
        opts.check = true;
        break;
      case '--allow-empty':
        opts.allowEmpty = true;
        break;
      case '--help':
      case '-h':
        opts.help = true;
        break;
      default:
        throw new Error(`未知参数：${arg}`);
    }
  }

  if (opts.bump && !['major', 'minor', 'patch', 'auto'].includes(opts.bump)) {
    throw new Error('--bump 只接受 major、minor、patch 或 auto');
  }

  return opts;
}

function run(command, argv, { capture = false, allowFail = false, shell = false } = {}) {
  const result = spawnSync(command, argv, {
    cwd: repoRoot,
    encoding: 'utf8',
    stdio: capture ? ['ignore', 'pipe', 'pipe'] : 'inherit',
    shell,
  });

  if (result.error) {
    if (allowFail) return result;
    throw new Error(`无法执行 ${command}：${result.error.message}`);
  }
  if (result.status !== 0) {
    if (allowFail) return result;
    const detail = capture ? (result.stderr || result.stdout || '').trim() : '';
    throw new Error(
      `${command} ${argv.join(' ')} 执行失败${detail ? `：${detail}` : ''}`,
    );
  }
  return result;
}

function git(argv, options) {
  return run(GIT, argv, options);
}

function gitText(argv, options = {}) {
  return run(GIT, argv, { ...options, capture: true }).stdout.trim();
}

function npm(argv) {
  // 通过 npm run 启动时拿到 npm-cli.js 的路径，直接用 node 跑，
  // 避免 Windows 上 spawn .cmd 需要 shell: true（会触发弃用警告）。
  if (NPM_CLI) {
    return run(process.execPath, [NPM_CLI, ...argv]);
  }
  if (isWindows) {
    return run(process.env.ComSpec || 'cmd.exe', [
      '/d',
      '/s',
      '/c',
      ['npm', ...argv].join(' '),
    ]);
  }
  return run(NPM, argv);
}

function gh(argv, options = {}) {
  return run(GH, argv, options);
}

function normalizeVersion(value) {
  const version = String(value).trim().replace(/^v/, '');
  if (!SEMVER_RE.test(version)) {
    throw new Error(`版本号不合法：${value}（需要形如 1.2.3）`);
  }
  return version;
}

function parseVersion(version) {
  const match = SEMVER_RE.exec(version);
  return {
    major: Number(match[1]),
    minor: Number(match[2]),
    patch: Number(match[3]),
    pre: match[4] || '',
  };
}

function compareVersion(a, b) {
  const left = parseVersion(a);
  const right = parseVersion(b);
  for (const key of ['major', 'minor', 'patch']) {
    if (left[key] !== right[key]) return left[key] - right[key];
  }
  if (!left.pre && !right.pre) return 0;
  if (!left.pre) return 1;
  if (!right.pre) return -1;
  return left.pre.localeCompare(right.pre, 'en');
}

function bumpVersion(version, bump) {
  const parsed = parseVersion(version);
  if (bump === 'major') return `${parsed.major + 1}.0.0`;
  if (bump === 'minor') return `${parsed.major}.${parsed.minor + 1}.0`;
  return `${parsed.major}.${parsed.minor}.${parsed.patch + 1}`;
}

function today() {
  const date = new Date();
  const pad = (value) => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function latestTag() {
  const result = git(
    ['describe', '--tags', '--abbrev=0', '--match', 'v[0-9]*'],
    { capture: true, allowFail: true },
  );
  return result.status === 0 ? result.stdout.trim() : null;
}

function collectCommits(fromRef) {
  const range = fromRef ? `${fromRef}..HEAD` : 'HEAD';
  const output = gitText([
    'log',
    '--no-merges',
    '--pretty=format:%s%x1f%b%x1e',
    range,
  ]);

  return output
    .split('\x1e')
    .map((record) => record.trim())
    .filter(Boolean)
    .map((record) => {
      const [subject, ...body] = record.split('\x1f');
      return { subject: subject.trim(), body: body.join('\x1f').trim() };
    })
    .filter(({ subject }) => !RELEASE_COMMIT_RE.test(subject))
    .map(({ subject, body }) => {
      const match = /^([a-zA-Z]+)(?:\(([^)]*)\))?(!)?:\s*(.+)$/.exec(subject);
      const type = match ? match[1].toLowerCase() : 'other';
      return {
        type,
        scope: match ? match[2] || '' : '',
        message: match ? match[4] : subject,
        breaking:
          Boolean(match && match[3]) ||
          /(^|\n)BREAKING[ -]CHANGE:/.test(body),
      };
    });
}

function inferBump(commits) {
  if (commits.some((commit) => commit.breaking)) return 'major';
  if (commits.some((commit) => commit.type === 'feat')) return 'minor';
  return 'patch';
}

function formatCommit(commit) {
  return commit.scope ? `**${commit.scope}**：${commit.message}` : commit.message;
}

function sectionTitle(type) {
  return SECTIONS.find(([known]) => known === type)?.[1] ?? '其他';
}

function buildSection(version, date, commits, isInitial) {
  const lines = [`## v${version} - ${date}`, ''];

  if (isInitial) {
    lines.push('首个公开版本。', '');
  }

  const breaking = commits.filter((commit) => commit.breaking);
  if (breaking.length > 0) {
    lines.push('### 破坏性变更', '');
    for (const commit of breaking) lines.push(`- ${formatCommit(commit)}`);
    lines.push('');
  }

  for (const [type, title] of SECTIONS) {
    const items = commits.filter((commit) => commit.type === type);
    if (items.length === 0) continue;
    lines.push(`### ${title}`, '');
    for (const commit of items) lines.push(`- ${formatCommit(commit)}`);
    lines.push('');
  }

  const others = commits.filter((commit) => !KNOWN_TYPES.has(commit.type));
  if (others.length > 0) {
    lines.push('### 其他', '');
    for (const commit of others) {
      lines.push(`- ${commit.scope ? `**${commit.scope}**：` : ''}${commit.message}`);
    }
    lines.push('');
  }

  if (commits.length === 0) {
    lines.push('本版本没有代码提交。', '');
  }

  return `${lines.join('\n').trimEnd()}\n`;
}

function updateChangelog(section) {
  const file = 'CHANGELOG.md';
  const header =
    '# 更新日志\n\n本项目遵循 [语义化版本](https://semver.org/lang/zh-CN/)。\n';

  if (!existsSync(file)) {
    writeFileSync(file, `${header}\n${section}`, 'utf8');
    return;
  }

  const old = readFileSync(file, 'utf8').replace(/\r\n/g, '\n');
  const insertAt = old.indexOf('\n## ');
  const next =
    insertAt === -1
      ? `${old.trimEnd()}\n\n${section}`
      : `${old.slice(0, insertAt + 1)}${section}\n${old.slice(insertAt + 1)}`;

  writeFileSync(file, next.replace(/\n{3,}/g, '\n\n'), 'utf8');
}

function writeVersion(version) {
  const pkgPath = 'package.json';
  const pkg = JSON.parse(readFileSync(pkgPath, 'utf8'));
  pkg.version = version;
  writeFileSync(pkgPath, `${JSON.stringify(pkg, null, 2)}\n`, 'utf8');

  const lockPath = 'package-lock.json';
  if (!existsSync(lockPath)) return;
  const lock = JSON.parse(readFileSync(lockPath, 'utf8'));
  lock.version = version;
  if (lock.packages?.['']) lock.packages[''].version = version;
  writeFileSync(lockPath, `${JSON.stringify(lock, null, 2)}\n`, 'utf8');
}

function githubRepo() {
  let url = '';
  const remote = git(['remote', 'get-url', 'origin'], {
    capture: true,
    allowFail: true,
  });
  if (remote.status === 0) url = remote.stdout.trim();
  if (!url) {
    try {
      url = JSON.parse(readFileSync('package.json', 'utf8')).repository?.url ?? '';
    } catch {
      // 读不到就当作没有公开仓库地址，Release notes 里不生成 compare 链接
    }
  }

  const clean = url.replace(/\.git$/, '').replace(/\/$/, '');
  const match = /github\.com[:/]([^/]+)\/([^/]+)$/.exec(clean);
  return match ? `${match[1]}/${match[2]}` : null;
}

function summarize(commits) {
  const counts = new Map();
  for (const commit of commits) {
    counts.set(commit.type, (counts.get(commit.type) ?? 0) + 1);
  }
  return [...counts.entries()]
    .map(([type, count]) => `${sectionTitle(type)} ${count}`)
    .join(' · ');
}

function printPlan({ current, target, from, commits, isInitial }) {
  console.log('\n发版计划');
  console.log(`  当前版本：${current}`);
  console.log(`  目标版本：${target}`);
  console.log(
    `  提交范围：${from ? `${from}..HEAD` : '首个版本（全部提交）'}，共 ${commits.length} 个`,
  );
  if (commits.length > 0) {
    console.log(`  变更概览：${summarize(commits)}`);
  }
  console.log(
    '  执行动作：校验 → 更新 CHANGELOG → 提交 → 打 tag → push → GitHub Release',
  );

  if (isInitial) {
    console.log('  注意：仓库还没有任何 v* tag，本次会作为首个公开版本。');
  }
  if (opts.noPush) {
    console.log('  --no-push：只做本地提交和 tag，不推送。');
  } else if (opts.noRelease) {
    console.log('  --no-release：推送 tag，但不创建 GitHub Release。');
  }
  if (opts.skipChecks) {
    console.log('  --skip-checks：跳过类型检查、测试、审计和构建。');
  }
  if (opts.dryRun) {
    console.log('  --dry-run：只预览，不修改任何文件。');
  }
}

function runChecks() {
  console.log('\n[1/4] 类型检查');
  npm(['run', 'typecheck']);

  console.log('\n[2/4] 测试');
  npm(['run', 'test']);

  if (opts.skipAudit) {
    console.log('\n[3/4] 跳过生产依赖审计（--skip-audit）');
  } else {
    console.log('\n[3/4] 生产依赖审计');
    npm(['audit', '--omit=dev', '--audit-level=high']);
  }

  console.log('\n[4/4] 构建 PWA');
  npm(['run', 'build']);
}

async function confirm(target) {
  if (opts.yes) return;
  if (!process.stdin.isTTY) {
    throw new Error('非交互环境需要显式加 --yes 才会发布');
  }

  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
  });
  const answer = await new Promise((resolve) => {
    rl.question(`\n确认发布 v${target}？将提交、打 tag 并 push 到 origin。[y/N] `, resolve);
  });
  rl.close();

  if (!/^y(es)?$/i.test(answer.trim())) {
    throw new Error('已取消');
  }
}

function preflight() {
  const major = Number(process.versions.node.split('.')[0]);
  if (major < 24) {
    throw new Error(`需要 Node.js ≥ 24，当前是 ${process.versions.node}`);
  }

  git(['rev-parse', '--is-inside-work-tree'], { capture: true });

  const branch = gitText(['symbolic-ref', '--short', 'HEAD']);
  if (branch !== opts.branch) {
    throw new Error(
      `当前分支是 ${branch}，发版只允许在 ${opts.branch} 上进行（可用 --branch 覆盖）`,
    );
  }

  const status = gitText(['status', '--porcelain']);
  if (status) {
    throw new Error(`工作区不干净，先提交或清理：\n${status}`);
  }

  const name = git(['config', '--get', 'user.name'], {
    capture: true,
    allowFail: true,
  });
  const email = git(['config', '--get', 'user.email'], {
    capture: true,
    allowFail: true,
  });
  if (!name.stdout?.trim() || !email.stdout?.trim()) {
    throw new Error('git 未配置 user.name / user.email，无法创建发布提交');
  }

  if (!existsSync('node_modules')) {
    if (opts.dryRun) {
      throw new Error('缺少 node_modules，先执行 npm ci 再预览');
    }
    console.log('未找到 node_modules，先执行 npm ci …');
    npm(['ci']);
  }

  console.log('同步远端标签 …');
  git(['fetch', 'origin', '--tags', '--prune']);

  const counts = git(
    ['rev-list', '--left-right', '--count', `origin/${opts.branch}...HEAD`],
    { capture: true, allowFail: true },
  );
  if (counts.status !== 0) {
    throw new Error(`找不到远端分支 origin/${opts.branch}`);
  }
  const [behind, ahead] = counts.stdout.trim().split(/\s+/).map(Number);
  if (behind > 0) {
    throw new Error(
      `本地分支落后 origin/${opts.branch} ${behind} 个提交，先 git pull --ff-only`,
    );
  }
  if (ahead > 0) {
    console.log(`本地比远端多 ${ahead} 个提交，会随本次发版一起推送。`);
  }

  if (!opts.noPush && !opts.noRelease) {
    const auth = spawnSync(GH, ['auth', 'status'], {
      cwd: repoRoot,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    if (auth.error) {
      throw new Error('找不到 gh 命令；安装 GitHub CLI，或用 --no-release');
    }
    if (auth.status !== 0) {
      throw new Error('gh 未登录；先执行 gh auth login，或用 --no-release');
    }
  }
}

async function main() {
  if (opts.help) {
    console.log(`一键发版（仓库发布）

用法：
  npm run release -- --dry-run
  npm run release -- --yes
  npm run release -- --yes --version 1.2.0
  npm run release -- --yes --bump minor

参数：
  --dry-run          只预览版本号、提交范围和 CHANGELOG，不修改文件
  --check            预览时也跑完整校验（默认预览不跑）
  --yes, -y          跳过交互确认（非交互环境必须加）
  --version <x.y.z>  指定目标版本
  --bump <type>      major / minor / patch / auto（默认 auto）
  --branch <name>    发版分支，默认 main
  --from <ref>       CHANGELOG 的起始提交，默认上一个 v* tag
  --skip-checks      跳过类型检查、测试、审计和构建（不推荐）
  --skip-audit       只跳过 npm audit
  --no-push          只做本地提交和 tag，不 push
  --no-release       推送 tag，但不创建 GitHub Release
  --allow-empty      没有新提交时也允许发版
  --help, -h         显示本帮助

说明：
  只做仓库发布，不执行 Cloudflare 部署。部署需要账号，按项目约定单独执行。`);
    return;
  }

  preflight();

  const pkg = JSON.parse(readFileSync('package.json', 'utf8'));
  const current = normalizeVersion(pkg.version || '0.0.0');
  const from = opts.from || latestTag();
  const commits = collectCommits(from);
  const isInitial = !from;

  if (commits.length === 0 && !opts.allowEmpty) {
    throw new Error(
      `自 ${from || '仓库起点'} 以来没有可发布的提交；确需空发版请加 --allow-empty`,
    );
  }

  let target;
  if (opts.version) {
    target = normalizeVersion(opts.version);
  } else if (opts.bump && opts.bump !== 'auto') {
    target = bumpVersion(current, opts.bump);
  } else if (isInitial) {
    target = current;
  } else {
    target = bumpVersion(current, inferBump(commits));
  }

  if (compareVersion(target, current) < 0) {
    throw new Error(`目标版本 v${target} 低于当前版本 v${current}`);
  }
  if (from && compareVersion(target, current) <= 0) {
    throw new Error(`目标版本 v${target} 必须高于当前版本 v${current}`);
  }

  const tag = `v${target}`;
  const existingTag = git(['tag', '--list', tag], { capture: true }).stdout.trim();
  if (existingTag) {
    throw new Error(`tag ${tag} 已存在，不能重复发布`);
  }

  printPlan({ current, target, from, commits, isInitial });

  if (opts.dryRun) {
    console.log('\n变更预览：\n');
    console.log(buildSection(target, today(), commits, isInitial));
  }

  const shouldCheck = !opts.skipChecks && (!opts.dryRun || opts.check);
  if (shouldCheck) {
    runChecks();
  }

  if (opts.dryRun) {
    console.log(
      shouldCheck
        ? '\n预览结束，校验通过（--dry-run，未修改文件）。'
        : '\n预览结束（--dry-run，未跑校验；未修改文件）。',
    );
    return;
  }

  await confirm(target);

  const date = today();
  const section = buildSection(target, date, commits, isInitial);
  const repo = githubRepo();
  const releaseNotes =
    repo && from
      ? `${section}\n**完整变更**：https://github.com/${repo}/compare/${from}...${tag}\n`
      : section;

  console.log(`\n写入版本号 v${target} 与 CHANGELOG …`);
  writeVersion(target);
  updateChangelog(section);

  console.log('创建发布提交 …');
  git(['add', 'package.json', 'package-lock.json', 'CHANGELOG.md']);
  const staged = gitText(['diff', '--cached', '--name-only']);
  if (!staged) {
    throw new Error('没有可提交的变更');
  }
  git(['commit', '-m', `docs: 发布 ${tag}`]);

  console.log(`打 tag ${tag} …`);
  git(['tag', '-a', tag, '-m', tag]);

  if (opts.noPush) {
    console.log(`\n已创建本地提交和 tag ${tag}（--no-push）。`);
    console.log(`需要时手动推送：git push --atomic origin ${opts.branch} refs/tags/${tag}`);
    return;
  }

  console.log(`推送 ${opts.branch} 和 ${tag} …`);
  git(['push', '--atomic', 'origin', opts.branch, `refs/tags/${tag}`]);

  if (opts.noRelease) {
    console.log(`\n已推送 tag ${tag}（--no-release，未创建 GitHub Release）。`);
    return;
  }

  console.log('创建 GitHub Release …');
  const tempDir = mkdtempSync(path.join(tmpdir(), 'tada-release-'));
  const notesFile = path.join(tempDir, 'notes.md');
  try {
    writeFileSync(notesFile, releaseNotes, 'utf8');
    gh([
      'release',
      'create',
      tag,
      '--title',
      tag,
      '--notes-file',
      notesFile,
      '--verify-tag',
      '--latest',
    ]);
  } finally {
    rmSync(tempDir, { recursive: true, force: true });
  }

  const url = gh(
    ['release', 'view', tag, '--json', 'url', '--jq', '.url'],
    { capture: true },
  ).stdout.trim();

  console.log(`\n发版完成：${tag}`);
  if (url) console.log(`Release：${url}`);
  console.log('Cloudflare 部署未执行；需要时再运行 npm run deploy。');
}

const opts = parseArgs(process.argv.slice(2));

try {
  await main();
} catch (error) {
  console.error(`\n发版中止：${error.message}`);
  process.exitCode = 1;
}
