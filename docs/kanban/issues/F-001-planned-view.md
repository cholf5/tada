---
id: F-001
title: 计划内视图
type: feature
priority: P1
size: M
status: todo
created: 2026-11-29
updated: 2026-11-29
blocked: none
---

## Goal

侧栏新增「计划内」视图：聚合所有设置了截止日期且未完成的顶层任务，按日期分组展示，补齐 MS To Do 原型中「计划内」的差距。零协议改动。

## Background

原型评审（2026-11-29）确认的差距：本项目只有「今天」（`dueAt <= 今天`）和「全部」（按列表分组），没有按截止日期聚合的视图。设计要点：复用 `web/src/ui/TodayView.tsx:41` 已有的 overdue / dueToday 分组写法，扩展出未来日期组；不动实体、不动 relay。

## Acceptance Criteria

- [ ] 侧栏出现「计划内」入口，带未完成计数
- [ ] 视图只列 `dueAt != null` 且未完成的顶层任务，按 逾期 / 今天 / 明天 / 本周 / 以后 分组，逾期标红
- [ ] 空状态有文案与引导
- [ ] 子任务不出现（与今天 / 全部视图口径一致）
- [ ] `npm run typecheck / test / build` 全部 exit 0

## Subtasks

- [ ] 查询逻辑：所有列表中 `dueAt != null && !done` 的顶层任务
- [ ] 日期分组与排序（逾期 / 今天 / 明天 / 本周 / 以后）
- [ ] 视图组件 + 侧栏入口 + 路由
- [ ] 空状态
- [ ] 分组纯函数测试（node 环境，无 DOM）

## Dependencies

- DOC-001

## Test Cases

### TC-001: 分组纯函数

Steps:
1. 构造逾期 / 今天 / 明天 / 本周 / 以后 / 无截止日期的任务集合
2. 调用分组函数

Expected:
- 有截止日期的按组归类，无截止日期的不出现；组间顺序稳定

<!-- 实现阶段补充其余用例。 -->

## Development Log

### 2026-11-29

- 建卡：来自原型评审 A1 项，半天级，零协议改动。

## Bugs

| ID | Severity | Description | Status | Resolution |
|---|---|---|---|---|

## Verification

- Related files: `web/src/ui/PlannedView.tsx`（新建）、`web/src/ui/Sidebar.tsx`、`web/src/ui/TodayView.tsx`
- How to run/verify: `npm run typecheck && npm run test && npm run build`；`npm run dev:web` 手工核对分组
- Results: 待实现时填写
