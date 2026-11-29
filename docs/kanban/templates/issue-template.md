---
id: <ID>
title: <标题>
type: feature          # feature | bug | refactor | test | docs | release | chore
priority: P1           # P0 | P1 | P2 | P3
size: M                # S | M | L
status: todo           # todo | done
created: YYYY-MM-DD
updated: YYYY-MM-DD
blocked: none          # none，或映射：reason / unblock / owner
---

## Goal

<一两句话说清用户可见或工程上的结果。>

## Background

<可选。任务为什么存在、相关上下文。>

## Acceptance Criteria

- [ ] <面向结果的验收标准>

## Subtasks

- [ ] <子任务>

## Dependencies

- <依赖项，或 `none`>

## Test Cases

### TC-001: <名称>

Steps:
1. <步骤>

Expected:
- <预期结果>

<!-- 测试不适用时，用一行原因替换本节。 -->

## Development Log

### YYYY-MM-DD

- <做了什么、关键决策、停在哪、下一步>

## Bugs

| ID | Severity | Description | Status | Resolution |
|---|---|---|---|---|

## Verification

- Related files: `<path/to/file>`
- How to run/verify: <命令或步骤>
- Results: <实际结果，或未运行的原因>
