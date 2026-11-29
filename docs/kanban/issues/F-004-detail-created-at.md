---
id: F-004
title: 详情面板显示创建时间
type: feature
priority: P3
size: S
status: done
created: 2026-11-29
updated: 2026-11-29
blocked: none
---

## Goal

TaskDetail 底部显示任务创建时间（对应原型 footer「创建于 2023年四月 6日周四」），格式跟随当前语言。仅 UI 展示，零协议改动。

## Background

`createdAt` 已在数据模型里（`shared/src/entities.ts`），UI 未展示。复用现有 i18n 日期格式（`web/src/lib/` 与 `web/src/lib/i18n`）。子任务详情如已有类似 footer 则对齐口径。

## Acceptance Criteria

- [x] TaskDetail 显示创建时间，中文 / English 两种语言格式正确
- [x] 不新增同步字段、不改协议
- [x] `npm run typecheck / test / build` 全部 exit 0

## Subtasks

- [x] TaskDetail footer 加创建时间行
- [x] i18n 文案（中 / 英）

## Dependencies

- DOC-001

## Test Cases

<!-- 原计划「展示型改动不适用强制测试」，实际实现时在 dates.test.ts 补了 formatCreatedAt 的 3 个纯函数用例：中文 / 英文输出关键子串断言（测试输入用不带 Z 的本地时间 ISO 串，避免 CI 时区差导致跨日脆断言）、无效日期返回空串。 -->

## Development Log

### 2026-11-29

- 建卡：来自原型评审 B2 项，1–2 小时级。
- 实现：`web/src/lib/dates.ts` 新增 `formatCreatedAt`（对齐 `formatLastSync` 的写法，Invalid Date 返回空串）；`TaskDetail.tsx` footer 左侧加 `.footer-created` 行，任务详情与子任务详情共用（都显示）；i18n 新增 `detail.createdAt`（zh「创建于 {date}」/ en「Created {date}」）；`styles.css` 新增 `.footer-created`（12px 次级文本色，`margin-right: auto` 把按钮推到右侧）。零协议改动。

## Bugs

| ID | Severity | Description | Status | Resolution |
|---|---|---|---|---|

## Verification

- Related files: `web/src/ui/TaskDetail.tsx`、`web/src/lib/i18n`、`web/src/lib/dates.ts`、`web/src/styles.css`
- How to run/verify: `npm run typecheck && npm run test && npm run build`；切换语言手工核对格式
- Results: 2026-11-29 三条验证全部 exit 0（shared 25 / relay 85 / web 187 用例通过，其中 dates.test.ts 新增 3 个）；build 成功，`web/dist/sw.js` 预缓存 23 条、含本次构建的 index 资源。语言样例：zh「创建于 2023年4月6日星期四」、en「Created Thursday, April 6, 2023」。
