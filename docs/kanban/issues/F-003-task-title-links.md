---
id: F-003
title: 任务标题中的 URL 渲染为链接
type: feature
priority: P2
size: S
status: done
created: 2026-11-29
updated: 2026-11-29
blocked: none
---

## Goal

任务行与详情面板中，标题里的 http(s) URL 渲染为可点击链接（新标签打开），其余文本保持纯文本转义。补齐 MS To Do 原型里标题内嵌链接的观感。

## Background

原型任务行里 URL 呈现为链接（如 GitHub 链接）；本项目标题是纯文本。安全边界：只放行 `http://` / `https://` scheme，`javascript:` 等一律不渲染为链接；非 URL 部分仍由 React 自动转义，不引入 `dangerouslySetInnerHTML`。零协议改动。

## Acceptance Criteria

- [x] 标题中的 http(s) URL 渲染为 `<a>`，新标签打开，带 `rel="noopener noreferrer"`
- [x] 非 http/https scheme 不渲染为链接
- [x] 非 URL 部分保持纯文本（自动转义）
- [x] TaskRow 与 TaskDetail 行为一致
- [x] `npm run typecheck / test / build` 全部 exit 0

## Subtasks

- [x] URL 解析工具函数（只认 http/https）
- [x] TaskRow / TaskDetail 接入
- [x] 解析纯函数测试（含恶意 scheme 用例）

## Dependencies

- DOC-001

## Test Cases

### TC-001: 解析纯函数

Steps:
1. 输入含 `https://…`、`http://…`、`javascript:alert(1)`、纯文本混合的标题
2. 调用解析函数

Expected:
- 只拆出 http/https 链接段；恶意 scheme 作为纯文本保留

Result: ✅ 通过。`web/src/lib/links.test.ts` 共 21 个用例（实现期 17 个 + 审查轮补充 4 个）：https/http 各一、恶意 scheme（`javascript:alert(1)`）、混合多 URL、URL 后中文/半角句号（句号归文本）、URL 在结尾、空格分隔的两个连续 URL、全角括号包裹、空串、无 URL 短文本、大写 `HTTPS://`、伪协议 `javascript://https://x` 整段文本、字母紧贴 URL（`abchttps://…`）、中文紧贴 URL 正常成链、裸 `https://` 校验失败保持文本、全角引号粘句截断；审查轮补：配对括号保留（维基百科式 URL）、括号失衡只剥到配平、authority 段直贴非 ASCII 截断、path 段中文不受影响。

实现期补充用例：

- **button → span 改造**：`<a>` 不能嵌在 `<button>` 里（HTML 内容模型禁止交互元素嵌套），`TaskRow` 的 `.task-title`、`TaskDetail` 的 `.subtask-title` 与 `.link-btn` 三处标题按钮改为 `span role="button" tabIndex={0}`，键盘 Enter/Space 经 `handleTitleButtonKeyDown` 触发，且只在事件落在容器自身时生效（焦点在内部链接上时不再误开详情）。
- **尾标点剥离**：候选 URL 尾部的全角/半角标点（。、，；：！？（）引号等）剥离归文本段；候选内部出现全角标点则直接截断——`new URL` 会把 `https://example.com。明天见` 的「。后缀」IDNA 成合法主机名导致整段误判为链接，必须在全角标点处截断，剩余部分归文本。

## Development Log

### 2026-11-29

- 建卡：来自原型评审 B1 项，1–2 小时级。

### 2026-11-29（实现）

- 新增 `web/src/lib/links.ts`：`parseTitleSegments` 纯函数拆分标题为文本段/链接段。正则 `https?://[^\s]+`（大小写不敏感）找候选，逐个过 `new URL()` + protocol 白名单二次校验。关键决策：
  - **全角标点截断**：实现中发现 `new URL('https://example.com。明天见')` 因 IDNA 而合法（全角句号被视为主机名分隔符），中文句子不加空格直接粘在 URL 后时会整段误判为链接；增加规则——候选内部出现全角标点即在第一个全角标点处截断，剩余归文本段。URL 路径里的非 ASCII 字符（如维基百科中文词条）不受影响。
  - **token 边界**：候选起点前一个字符若是 scheme 字符集 / `:` / `/`（如 `javascript://https://x`、`abchttps://example.com`），说明 URL 嵌在更大 token 里，整段保持纯文本；中文紧贴 URL（`详情见https://…`）正常成链。
  - `href` 直接用原文（不取 `url.href` 归一化），显示与跳转文本一致，浏览器导航时自行归一化。
- 新增 `web/src/ui/TaskTitleText.tsx`：文本段用 `Fragment` 原样渲染（React 自动转义，无 `dangerouslySetInnerHTML`）；链接段渲染 `<a className="task-link" target="_blank" rel="noopener noreferrer">`，`onClick` stopPropagation 防止冒泡打开详情。同时导出 `handleTitleButtonKeyDown` 供 role="button" 容器复用。
- **button → span 改造**（关键决策）：HTML 内容模型禁止 `<button>` 内嵌 `<a>`（交互元素不能嵌套），要渲染链接就必须放弃 button。三处标题改为 `span role="button" tabIndex={0}`：
  - `TaskRow.tsx` 任务卡标题（`.task-title`）；
  - `TaskDetail.tsx` 子任务行标题（`.subtask-title`）与父任务回跳（`.link-btn`）。
  - 键盘 Enter/Space 经 `handleTitleButtonKeyDown` 激活，`event.target !== event.currentTarget` 保证焦点在内部链接上时不误触。详情主标题是编辑态 `<input>`，保持不动。
  - 样式：`.task-title` / `.subtask-title` / `.link-btn` 现有声明对 span 全部有效（flex item 自动撑满、cursor: pointer 已有），全局 `:focus-visible` 焦点环对 span 同样生效，classic/fluent 视觉不变；新增 `.task-link`（accent 色 + 下划线）及已完成态 `color: inherit` 跟随标题淡出。
- 其余使用 TaskRow 的视图（ListView/TodayView/AllView/PlannedView/ImportantView/CompletedView/SearchResults）自动继承，未逐个改动。`PairCodePanel` 的 `link-btn` 是普通开关按钮（非标题），保持 button 不动。
- i18n 无新增文案（链接无 aria-label，URL 文本本身即可读）。

### 2026-11-29（独立审查）

- 审查结论：无 P0 / P1，安全性专项全部通过（构造绕过逐条实测失败），可提交；4 个 P2 中 3 个当场修复，1 个记录在案：
  - P2-1（已修）：尾剥离按字符集逐个剥、不做括号配对，`https://en.wikipedia.org/wiki/X_(y)` 成链后缺右括号（404）。改为剥 `)` / `）` 前先做括号计数、仅失衡时剥（GitHub autolink 做法），配对括号保留在链接里，外层多余的归文本。补 2 个用例。
  - P2-2（已修）：裸主机后直贴中文无标点（`https://example.com明天见`）整段被 IDNA 误判成链接。增加 authority 段（第一个 `/` 之前）非 ASCII 截断。已知取舍：纯中文域名（不带路径）不再成链——任务标题里「文本直贴 URL」远比中文域名常见。补 2 个用例。
  - P2-3（已修）：卡面用例数 18 实为 17，簿记更正（审查轮补 4 例后共 21）。
  - P2-4（记录在案）：role="button" 容器内嵌可聚焦 `<a>` 属 ARIA 不鼓励的交互嵌套，读屏器可能把链接读进按钮可访问名——HTML 硬禁 button>a，span+role 是最小改动，实际可用，不整改。
- Space 键 keyup 激活（APG 建议与原生 button 一致）记为可选优化，现有 keydown 实现无滚动副作用，不改。

## Bugs

| ID | Severity | Description | Status | Resolution |
|---|---|---|---|---|
| BUG-1 | P2 | 尾标点剥离不做括号配对，维基百科式带括号 URL 成链后缺右括号（href 失衡 404） | Fixed | 剥 `)` / `）` 前括号计数、仅失衡时剥；补配对保留与失衡剥离 2 用例 |
| BUG-2 | P2 | 裸主机后直贴中文无标点时整段被 IDNA 误判成链接（`https://example.com明天见`） | Fixed | authority 段非 ASCII 截断；补截断与 path 段中文 2 用例；纯中文域名不成链记为已知取舍 |
| BUG-3 | P2 | 卡面 Test Cases / Verification 写「18 个用例」，实际 17 个 | Fixed | 更正为实际数（审查轮补 4 例后共 21） |

## Verification

- Related files: `web/src/lib/links.ts`、`web/src/lib/links.test.ts`、`web/src/ui/TaskTitleText.tsx`、`web/src/ui/TaskRow.tsx`、`web/src/ui/TaskDetail.tsx`、`web/src/styles.css`
- How to run/verify: `npm run typecheck && npm run test && npm run build`；`npm run dev:web` 手工核对链接点击行为
- Results: 2026-11-29 三条全部 exit 0（typecheck 通过；vitest 25 个文件 184 个用例全过，其中 links.test.ts 21 个；build 成功，`web/dist/sw.js` 预缓存 23 条，NavigationRoute / manifest NetworkFirst / branding CacheFirst / api NetworkOnly 路由齐全）。零协议改动，未触碰 shared/ 与 relay/。手工真机核对（点击不冒泡、新标签打开、classic/fluent 视觉）待 `npm run dev:web` 自验。
