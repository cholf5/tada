---
name: tada-release
description: 发布 Tada 新版本。用户说「发版」「发布新版本」「打个 tag」「release」「publish」时使用：跑与 CI 相同的校验，更新版本号和 CHANGELOG，提交、打 tag、push，并用 gh 创建 GitHub Release。Cloudflare 部署不在本 skill 内。
---

# Tada 发版

唯一入口是仓库根目录的 `npm run release`。它只做**仓库发布**：校验、版本号、CHANGELOG、提交、tag、push、GitHub Release。它**不会**执行 Cloudflare 部署，也不会碰任何需要账号的 wrangler 命令。

## 流程

### 1. 预检并预览

在仓库根目录运行：

```bash
npm run release -- --dry-run
```

- 用户指定了版本：追加 `--version 1.2.0`
- 用户说「升个小版本 / 大版本」：追加 `--bump minor` 或 `--bump major`
- 用户没指定：不要加参数，脚本会自动推断

预览会输出目标版本、提交范围、变更概览和 CHANGELOG 全文。先把它读给用户看，不要直接发布。

### 2. 只确认一次

向用户确认这一组信息：

- 目标版本（例如 `v1.1.0`）
- 自上一个 tag 以来的提交数量
- CHANGELOG 里最重要的 2–4 条
- 接下来会提交、打 tag、push 到 origin，并创建 GitHub Release

用户明确说「直接发」「不用确认」时，可以跳过这次确认。除此之外不要省略。

### 3. 正式发布

```bash
npm run release -- --yes
```

如果第 1 步用过 `--version` 或 `--bump`，这里带同样的参数。脚本会重新跑一遍完整校验，任何一步失败都会停下。

### 4. 回报结果

告诉用户：

- 发布版本和 tag
- GitHub Release 地址（脚本会打印）
- 部署是另一件事：需要时再运行 `npm run deploy`

## 版本规则

- tag 格式固定为 `vX.Y.Z`。
- 仓库还没有任何 `v*` tag 时，目标版本取 `package.json` 的当前版本（目前是 `1.1.0`）。
- 已有 tag 时，默认按提交推断：有破坏性变更升 major，有 `feat:` 升 minor，其余升 patch。
- `--version` 和 `--bump` 可以覆盖推断。
- 绝不重复使用已存在的 tag。

## 参数

| 参数 | 作用 |
|---|---|
| `--dry-run` | 只预览，不改文件 |
| `--check` | 预览时也跑完整校验 |
| `--yes` / `-y` | 跳过交互确认；非交互环境必须加 |
| `--version <x.y.z>` | 指定版本 |
| `--bump <major\|minor\|patch\|auto>` | 指定升级幅度 |
| `--branch <name>` | 发版分支，默认 `main` |
| `--from <ref>` | 指定 CHANGELOG 起点，默认上一个 `v*` tag |
| `--no-push` | 只做本地提交和 tag |
| `--no-release` | 推送 tag，但不创建 GitHub Release |
| `--skip-audit` | 只跳过 `npm audit` |
| `--skip-checks` | 跳过全部校验，不推荐 |
| `--allow-empty` | 没有新提交时也允许发版 |

## 边界与脱敏

这些是硬约束：

- 不在 skill、脚本、模板里写死账号名、仓库地址、设备名、Cloudflare 子域、`database_id`、token 或配对码。
- 仓库地址在运行时从 `git remote` 或 `package.json` 读取，不复制到新文件里。
- 不读取、不打印 `relay/wrangler.toml`、`.dev.vars`、`gh auth` 输出或环境变量。
- Release notes 只包含 commit 摘要和公开的仓库链接。发现 commit message 里有敏感信息时先停下，让用户处理，不要原样发出去。
- 不执行 `wrangler login`、`wrangler deploy`、`wrangler d1 create` 等需要账号的命令。

## 失败恢复

- **校验失败**：修问题、提交、重新发。不要用 `--skip-checks` 绕过。
- **commit/tag 已创建，但 push 失败**：不要重跑脚本（tag 已存在，会直接中止）。手动推送：
  ```bash
  git push --atomic origin main refs/tags/vX.Y.Z
  ```
- **push 成功，但 Release 创建失败**：手动补：
  ```bash
  gh release create vX.Y.Z --title vX.Y.Z --notes-file CHANGELOG.md --verify-tag --latest
  ```
  这样会把整份 CHANGELOG 作为 notes；需要更精确时，从 `CHANGELOG.md` 里截取本次版本的那一节再传。
- **工作区不干净**：先提交或清理，再发版。脚本不会替你 stash。

## 部署不是发版

Cloudflare 部署需要账号和本机 `relay/wrangler.toml`，按项目约定单独执行。只有用户明确要求部署时，才运行 `npm run deploy`；数据库迁移先看 `docs/DEPLOY.md`。发版 skill 不自动部署。
