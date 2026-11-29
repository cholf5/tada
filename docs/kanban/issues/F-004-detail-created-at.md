---
id: F-004
title: 详情面板显示创建时间
type: feature
priority: P3
size: S
status: todo
created: 2026-11-29
updated: 2026-11-29
blocked: none
---

## Goal

TaskDetail 底部显示任务创建时间（对应原型 footer「创建于 2023年四月 6日周四」），格式跟随当前语言。仅 UI 展示，零协议改动。

## Background

`createdAt` 已在数据模型里（`shared/src/entities.ts`），UI 未展示。复用现有 i18n 日期格式（`web/src/lib/` 与 `web/src/lib/i18n`）。子任务详情如已有类似 footer 则对齐口径。

## Acceptance Criteria

- [ ] TaskDetail 显示创建时间，中文 / English 两种语言格式正确
- [ ] 不新增同步字段、不改协议
- [ ] `npm run typecheck / test / build` 全部 exit 0

## Subtasks

- [ ] TaskDetail footer 加创建时间行
- [ ] i18n 文案（中 / 英）

## Dependencies

- DOC-001

## Test Cases

<!-- 展示型改动，不适用强制测试：以三条验证 + 手工核对两种语言代替。 -->

## Development Log

### 2026-11-29

- 建卡：来自原型评审 B2 项，1–2 小时级。

## Bugs

| ID | Severity | Description | Status | Resolution |
|---|---|---|---|---|

## Verification

- Related files: `web/src/ui/TaskDetail.tsx`、`web/src/lib/i18n`
- How to run/verify: `npm run typecheck && npm run test && npm run build`；切换语言手工核对格式
- Results: 待实现时填写
