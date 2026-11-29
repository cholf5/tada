---
id: F-001
title: 计划内视图
type: feature
priority: P1
size: M
status: done
created: 2026-11-29
updated: 2026-11-29
blocked: none
---

## Goal

侧栏新增「计划内」视图：聚合所有设置了截止日期且未完成的顶层任务，按日期分组展示，补齐 MS To Do 原型中「计划内」的差距。零协议改动。

## Background

原型评审（2026-11-29）确认的差距：本项目只有「今天」（`dueAt <= 今天`）和「全部」（按列表分组），没有按截止日期聚合的视图。设计要点：复用 `web/src/ui/TodayView.tsx:41` 已有的 overdue / dueToday 分组写法，扩展出未来日期组；不动实体、不动 relay。

## Acceptance Criteria

- [x] 侧栏出现「计划内」入口，带未完成计数
- [x] 视图只列 `dueAt != null` 且未完成的顶层任务，按 逾期 / 今天 / 明天 / 本周 / 以后 分组，逾期标红
- [x] 空状态有文案与引导
- [x] 子任务不出现（与今天 / 全部视图口径一致）
- [x] `npm run typecheck / test / build` 全部 exit 0

## Subtasks

- [x] 查询逻辑：所有列表中 `dueAt != null && !done` 的顶层任务
- [x] 日期分组与排序（逾期 / 今天 / 明天 / 本周 / 以后）
- [x] 视图组件 + 侧栏入口 + 路由
- [x] 空状态
- [x] 分组纯函数测试（node 环境，无 DOM）

## Dependencies

- DOC-001

## Test Cases

### TC-001: 分组纯函数

Steps:
1. 构造逾期 / 今天 / 明天 / 本周 / 以后 / 无截止日期的任务集合
2. 调用分组函数

Expected:
- 有截止日期的按组归类，无截止日期的不出现；组间顺序稳定

Result: 通过。由 TC-002 ～ TC-008 覆盖（`web/src/lib/planned.test.ts`，`npm run test` 全过）。

### TC-002: 五组各自归类与组序固定（`web/src/lib/planned.test.ts`）

Steps:
1. 以周三（2026-03-04）为「今天」，构造逾期 / 今天 / 明天 / 本周六 / 本周日 / 下周三的任务
2. 调用 `groupPlannedTasks`

Result: 通过。组键顺序为 overdue → today → tomorrow → thisWeek → later；本周日（03-08）归本周，下周一（03-09）归以后。

### TC-003: 跨周边界——今天是周日

Steps:
1. 以周日（2026-03-08）为「今天」，构造逾期（03-07）/ 今天 / 明天（03-09，下周一）的任务

Result: 通过。本周日 = 今天，本周组不出现；明天归「以后」。

### TC-004: 跨周边界——今天是周一（endOfWeek）

Steps:
1. 以周一（2026-03-09）为「今天」，构造明天 / 本周日（03-15）/ 下周一（03-16）的任务

Result: 通过。本周日归本周，下周一归以后。

### TC-005: 无关行过滤

Steps:
1. 输入含无截止日期、已完成（done=1）、子任务（parentId 非空）、已删除（deleted=1）的任务

Result: 通过。四类均不出现，只剩有截止日期的顶层任务。

### TC-006: 空组不出现、空输入返回空数组

Steps:
1. 只给逾期和以后两组的任务；再传空数组

Result: 通过。键序固定为 [overdue, later]；空输入返回 []。

### TC-007: 组内排序与稳定性

Steps:
1. 同组内乱序给出不同 dueAt 与 orderKey 的任务；再给两条 dueAt + orderKey 完全相同的任务

Result: 通过。先按 dueAt 升序、再按 orderKey 升序；同键保持输入顺序。

### TC-008: 跨周边界——今天是周六（明天即本周日）

Steps:
1. 以周六（2026-03-07）为「今天」，构造逾期 / 本周日（03-08，也是明天）/ 下周一（03-09）的任务
2. 调用 `groupPlannedTasks`

Result: 通过。03-08 归「明天」（明天组先于本周组命中），本周组为空，03-09 归「以后」。

## Development Log

### 2026-11-29

- 建卡：来自原型评审 A1 项，半天级，零协议改动。

### 2026-11-29（实现）

- 新增 `web/src/lib/planned.ts`：分组纯函数 `groupPlannedTasks(tasks, today)`，导出 `PlannedGroupKey` / `PlannedGroup`；过滤已删除 / 已完成 / 子任务 / 无截止日期的行，按 逾期 → 今天 → 明天 → 本周 → 以后 分桶，空组不出现，组内按 dueAt 升序 + orderKey。
- 新增 `web/src/lib/planned.test.ts`：8 个 node 环境用例（见 TC-002 ～ TC-007）。
- 新增 `web/src/ui/PlannedView.tsx`：结构照 TodayView（header 标题 + 计数、EmptyState、groups），逾期组 `tone="overdue"` 标红；任务行用 `TaskRow`（showList + 所属列表名）；查询 useLive 过滤 `deleted===0 && done===0 && parentId===null && dueAt!==null`，再按已知列表过滤。
- `web/src/state/view.ts`：`View` union 增加 `{ kind: 'planned' }`；`Workspace.renderView` 增加 planned 分支。
- `web/src/ui/Sidebar.tsx`：NAV 增加「计划内」（calendar 图标，位于今天之后，与 SPEC 侧栏顺序一致）；给导航项加可选计数展示，复用 `.list-count` 样式，为 0 时不显示（与列表项口径一致）。
- `web/src/ui/Workspace.tsx`：在既有的全库未完成顶层任务 useLive 查询里顺带统计计划内计数（`dueAt !== null` 且列表已知），一次扫描同时产出每列表 counts 与 plannedCount，不新开全表查询；deps 增加 `lists` 以支撑已知列表过滤。
- `web/src/lib/i18n.ts`：新增 `nav.planned`、`planned.count`、`planned.tomorrow`、`planned.thisWeek`、`planned.later`、`planned.emptyTitle`、`planned.emptyHint`，中英两份同步补齐。
- 关键决策：
  - 「本周」以周一为起点，本周日 = 今天 + `((7 - getDay()) % 7)` 天；今天是周日时本周日 = 今天，明天（下周一）按定义落进「以后」，本周组为空（测试覆盖）。
  - 分组函数入参直接用 `TaskRow`（`import type` 纯类型导入，编译后擦除，node 测试不会加载 dexie）；组内排序自带 dueAt + orderKey 比较器，语义与 `repo.byOrderKey` / `sortTasksByDue` 一致，避免从 ui / db 层 import React / dexie 代码。
  - 零协议改动：未触碰 `shared/`、`relay/` 与任何同步代码。

### 2026-11-29（独立审查）

- 审查结论：实现正确、无 P0 / P1，可提交；3 个 P2 打磨项当场修复——补周六边界用例（TC-008，`planned.test.ts` 第 9 例）、TC-001 补 Result 并删除过时注释、en `planned.count` 措辞改为 `{count} to-dos`。

## Bugs

| ID | Severity | Description | Status | Resolution |
|---|---|---|---|---|
| BUG-1 | P2 | `planned.test.ts` 缺「今天=周六、明天=本周日」边界用例，判定顺序未被测试锁定（审查 P2-1） | Fixed | 补第 9 例（TC-008）：03-08 归 tomorrow、03-09 归 later |
| BUG-2 | P2 | issue 卡 TC-001 缺 Result 行、「实现阶段补充其余用例」注释过时（审查 P2-2） | Fixed | TC-001 补 Result；注释删除；新增 TC-008 |
| BUG-3 | P2 | en `planned.count` 措辞 `{count} to do` 生硬（审查 P2-3） | Fixed | 改为 `{count} to-dos` |

## Verification

- Related files: `web/src/ui/PlannedView.tsx`（新建）、`web/src/ui/Sidebar.tsx`、`web/src/ui/TodayView.tsx`
- How to run/verify: `npm run typecheck && npm run test && npm run build`；`npm run dev:web` 手工核对分组
- Results:
  - `npm run typecheck` exit 0（shared / relay / web 三个 workspace 全部通过）。
  - `npm run test` exit 0：shared 24、relay 82、web 157（含新增 `planned.test.ts` 9 个用例）全部通过；i18n 中英词表 parity 测试通过。
  - `npm run build` exit 0：PWA precache 23 entries（含新构建的 `index-*.js` / `index-*.css` hash），`web/dist/sw.js` 预缓存清单与 runtime 路由正常。
  - 未提交 git（由 PM 统一处理）。
