---
id: F-003
title: 任务标题中的 URL 渲染为链接
type: feature
priority: P2
size: S
status: todo
created: 2026-11-29
updated: 2026-11-29
blocked: none
---

## Goal

任务行与详情面板中，标题里的 http(s) URL 渲染为可点击链接（新标签打开），其余文本保持纯文本转义。补齐 MS To Do 原型里标题内嵌链接的观感。

## Background

原型任务行里 URL 呈现为链接（如 GitHub 链接）；本项目标题是纯文本。安全边界：只放行 `http://` / `https://` scheme，`javascript:` 等一律不渲染为链接；非 URL 部分仍由 React 自动转义，不引入 `dangerouslySetInnerHTML`。零协议改动。

## Acceptance Criteria

- [ ] 标题中的 http(s) URL 渲染为 `<a>`，新标签打开，带 `rel="noopener noreferrer"`
- [ ] 非 http/https scheme 不渲染为链接
- [ ] 非 URL 部分保持纯文本（自动转义）
- [ ] TaskRow 与 TaskDetail 行为一致
- [ ] `npm run typecheck / test / build` 全部 exit 0

## Subtasks

- [ ] URL 解析工具函数（只认 http/https）
- [ ] TaskRow / TaskDetail 接入
- [ ] 解析纯函数测试（含恶意 scheme 用例）

## Dependencies

- DOC-001

## Test Cases

### TC-001: 解析纯函数

Steps:
1. 输入含 `https://…`、`http://…`、`javascript:alert(1)`、纯文本混合的标题
2. 调用解析函数

Expected:
- 只拆出 http/https 链接段；恶意 scheme 作为纯文本保留

<!-- 实现阶段补充其余用例。 -->

## Development Log

### 2026-11-29

- 建卡：来自原型评审 B1 项，1–2 小时级。

## Bugs

| ID | Severity | Description | Status | Resolution |
|---|---|---|---|---|

## Verification

- Related files: `web/src/ui/TaskRow.tsx`、`web/src/ui/TaskDetail.tsx`、`web/src/lib/`（解析函数）
- How to run/verify: `npm run typecheck && npm run test && npm run build`；`npm run dev:web` 手工核对链接点击行为
- Results: 待实现时填写
