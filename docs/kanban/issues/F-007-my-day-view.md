---
id: F-007
title: 我的一天 + 内置「任务」默认列表
type: feature
priority: P1
size: M
status: done
created: 2026-11-29
updated: 2026-12-12
blocked: none
---

## Goal

参考 Microsoft To Do 的 My Day 提供每日计划视图：任务从任意列表加入，跨午夜自动清零但任务本体留在原列表；在我的一天里直接新建的任务落进固定的默认列表。

## Background

2026-11-29 作者改判：推翻此前「我的一天独立标记暂不做」（与今天 / 计划内重叠度高）的决策，从 Parking Lot 转正。已拍板：

- 成员模型：Task 加两个可选字段 `myDayAt`（本地日期 YYYY-MM-DD）+ `myDayOrderKey`（区内排序键，与 myDayAt 同写同清）。成员判定 = `myDayAt === 今天`，跨午夜旧值天然失配，**每日清零零重置写入**。
- 今天截止任务：设置页开关「显示『今天截止』的任务」默认开启；自动区无逐条隐藏状态（不想看到就改截止日期或关开关）。
- 直接新建：落到内置「任务」列表——固定 id 的普通 list 行（`TASKS_LIST_ID`），bootstrap 幂等补建，靠正常同步收敛；侧栏固定入口（已完成下面），不进用户列表区，不可改名 / 删除 / 配色 / 排序；行内 name 只是占位，显示名走 i18n 覆盖（`listDisplayName`）。
- 区内可拖拽排序（myDayOrderKey，fractional-indexing，与原列表 orderKey 互不影响）；逾期任务不进我的一天（在「今天」视图聚合）；无灯泡建议面板。

## Acceptance Criteria

- [x] shared 协议新增 `myDayAt` / `myDayOrderKey` 可选字段，旧数据校验通过（省略时输出不带 key）
- [x] relay `schema.sql` / `store.ts` / `pull.ts` 支持 `my_day_at` / `my_day_order_key` 读写往返，未迁移库降级为 null
- [x] web Dexie 不加索引、不 bump version（沿用 `.filter` 模式）
- [x] repo：`setTaskMyDay`（加/移，追加到当天末尾，子任务拦截）、`reorderMyDayTask`、`createTask({ myDay })`、`ensureTasksList` 幂等补建
- [x] 我的一天视图：计划区（拖拽排序）+「今天截止」自动区（排除已计划、按列表序排）+ 快速添加（落「任务」并自动入列）+ 空状态
- [x] 入口：任务行「更多」菜单加 / 移、详情头部日出按钮切换（均限未完成顶层任务）；侧栏「我的一天」入口带计数
- [x] 侧栏内置「任务」固定入口带未完成计数；用户列表区过滤它；列表页标题固定、无改色 / 删除
- [x] 设置页「我的一天」卡片：显示今天截止任务开关（只存本机，模块级 store 订阅）
- [x] DEPLOY.md 写明已部署实例的 ALTER TABLE 迁移
- [x] vitest：schema 三态、relay 往返 / 未迁移降级 / e2e、repo 操作、视图纯函数、开关 store
- [x] `npm run typecheck / test / build` 全部 exit 0

## Subtasks

- [x] shared：entities / schemas 加两字段 + 三态测试
- [x] relay：schema.sql 加列、store/pull 读写、store / pull / e2e 测试
- [x] web：TaskRow 字段、repo 操作、bootstrap 补建、actions、push / pull 归一
- [x] web：lib/myday.ts（选择器 + 开关 store）、lib/listName.ts、hooks/useAutoToday + 测试
- [x] web：MyDayView、Sidebar、TaskRow 菜单、TaskDetail 按钮、ListView 特判、Workspace 计数与分支（移除 NoListsView）、SettingsView 开关、icons（sunrise / home）、styles、i18n
- [x] docs：SPEC / AGENTS / roadmap / DEPLOY / 本卡 + board

## Dependencies

- 无（基于 v1.1 已完成的 starred / groupId 可选字段先例模式）

## Test Cases

### TC-011: 协议字段三态（旧数据校验通过）

Steps:
1. `taskDataSchema.parse({ ...TASK, myDayAt: '2026-11-29', myDayOrderKey: 'a0' })`
2. `safeParse({ ...TASK, myDayAt: null, myDayOrderKey: null })`
3. `parse({ ...TASK })`

Expected:
- 步骤 1 字段原样保留；步骤 2 通过；步骤 3 通过且输出不带两个 key
- 格式约束：myDayAt 必须 YYYY-MM-DD，myDayOrderKey 非空且 ≤ 500

### TC-T01: relay 往返与未迁移降级

Steps:
1. push 带 `myDayAt` / `myDayOrderKey` 的任务行 → pull 读回
2. push 不带两字段的行 → 查 `my_day_at` 列
3. 行对象缺两列（模拟 D1 未迁移）→ `toTaskChange`

Expected:
- 步骤 1 原样往返；步骤 2 落 NULL、pull 读回 null；步骤 3 data 里两字段为 null，不漏 undefined

### TC-T02: repo 操作（fake-indexeddb）

Steps:
1. 加入两个任务 → 读回 myDayAt / myDayOrderKey；重复加入
2. 移出 / 重复移出；子任务加入；跨天残留重新加入
3. `createTask({ myDay: true })`；`reorderMyDayTask`；`ensureTasksList` 幂等与墓碑重建

Expected:
- 见 `web/src/db/myday.test.ts` 12 个断言组；hlc 幂等、子任务整行不写、排序键互不影响原列表

<!-- 测试不适用时，用一行原因替换本节。 -->

## Development Log

### 2026-11-29

- 按计划一次实现完毕。关键决策：
  - 成员日期方案（`myDayAt === 今天`）替代布尔标记：清零零写入、无跨设备「谁负责重置」问题；昨日残留值不参与排序与成员判定。
  - 内置「任务」列表用固定 UUID 的普通 list 行 + bootstrap 补建，复用现有同步 / 备份 / 计数链路；relay 与备份零特殊处理；显示名 i18n 覆盖（`web/src/lib/listName.ts`）。
  - 「今天截止」自动区是纯计算（`selectDueTodayForMyDay`），无逐条隐藏状态；设置开关走模块级 store（照 useToday 订阅模式），视图 / 侧栏计数 / 设置页三方即时同步。
  - 侧栏计数同口径：手动计划数 + 开关开启时的今天截止数（排除已计划），与视图总数一致。
  - `Workspace` 的 NoListsView 分支删除：内置列表保证 lists 永不为空，`empty.noLists*` 词条一并移除。
- 适配一处既有测试：`persist.test.ts` 墓碑用例原断言 outbox 恰 1 条，现 bootstrap 会顺带入队任务列表行，改为过滤出墓碑行断言（行为变化是本功能预期的一部分，非注释测试）。
- 修复过程中发现 relay INSERT 占位符数量与列数不一致（16 值 17 列）导致 e2e 500，已修正。

### 2026-11-29（第三方审计轮）

- 独立审计（subagent 全量复核 diff + 复跑三套时区测试）：1×P2 + 4×P3，无 P0/P1；协议 / 同步 / 数据层「已核无发现」。
- **P2-1（已修）**：MyDayView 的 `total` 未按 `autoToday` 开关门控——开关关闭时 header 计数仍含隐藏的今天截止任务（与侧栏计数口径不一致），且计划区为空、自动区非空时两个区都不渲染也不出空态（页面空白）。修法：`total = planned.length + (autoToday ? dueToday.length : 0)`。
- **P3-1（已修）**：行菜单 `onToggleMyDay` 在点击现场调 `todayIso()` 判方向，午夜后到下一次 `useToday` tick（≤60s）之间与菜单文案方向相反（点「移出」实际变成加入新一天）。修法：签名改为 `onToggleMyDay(task, added)`，方向由行内按渲染态 `inMyDay` 取反显式传入，与 TaskDetail 的做法对齐；补 handler 测试。
- **P3-2（已修）**：会话中途内置列表被远端墓碑拉删时，我的一天直接新建会产出无列表归属的孤儿任务。修法：`createTask` 对 `TASKS_LIST_ID` 顺带 `ensureTasksList`（行健在时仅一次主键查询）；补墓碑场景测试。
- **P3-3（记录不改）**：内置列表墓碑重建与远端墓碑的 LWW 竞争——本机时钟明显落后时会经历一次「重建被拒 → 拉回墓碑 → 下次启动重建胜出」的自愈循环。已记入 SPEC「已知限制」。
- **P3-4（运维提醒，不改）**：只部署新 Worker、忘跑 ALTER 会让 tasks push 整体 500（与 starred 列先例同性质，INSERT 侧本就无缺列容错）；DEPLOY.md 已写明迁移步骤与顺序。

### 2026-12-12（补「已完成」区）

- 作者反馈：在我的一天里勾完成的任务会立即消失，当天看不到完成记录。补 `selectCompletedMyDayTasks`：`myDayAt === 今天` 且 `done === 1` 的顶层任务按完成时间倒序进「已完成」折叠区（与单列表页同款 `<details>`）；完成不改成员状态，跨午夜随 `myDayAt` 失配自然不再出现在第二天。
- 空态判断改为「无未完成且无已完成」才出；头部与侧栏计数仍只算未完成（与单列表页口径一致）。
- 测试：`lib/myday.test.ts` 增补过滤 + 倒序 2 例（该文件共 9 例）；typecheck / test / build 全过。

## Bugs

| ID | Severity | Description | Status | Resolution |
|---|---|---|---|---|
| B1 | P3 | relay tasks INSERT 列 17 个、占位符 14 个，push 全量 500 | closed | 改为 `?1..?13, (SELECT…), 0, ?14, ?15` 共 15 个占位符 |
| B2 | P2 | MyDayView total 未按 autoToday 门控：关闭开关后计数含隐藏任务、空态缺失（页面空白） | closed | `total = planned.length + (autoToday ? dueToday.length : 0)`，空态判断随之修复 |
| B3 | P3 | 行菜单 onToggleMyDay 点击现场取 todayIso()，午夜后 ≤60s 窗口内方向与文案相反 | closed | 签名改为 `(task, added)`，方向由行内按渲染态取反显式传入 |
| B4 | P3 | 内置列表被远端墓碑拉删后直接新建产出孤儿任务 | closed | `createTask` 对 TASKS_LIST_ID 顺带 ensureTasksList 自愈 |

## Verification

- Related files: `shared/src/entities.ts`、`shared/src/schemas.ts`、`relay/schema.sql`、`relay/src/store.ts`、`relay/src/pull.ts`、`web/src/db/{schema,repo,bootstrap}.ts`、`web/src/lib/{myday,listName}.ts`、`web/src/ui/MyDayView.tsx`、`web/src/ui/Sidebar.tsx`
- How to run/verify: `npm run typecheck && npm run test && npm run build`；手动 `npm run dev:web` 走新建落「任务」、菜单加 / 移、拖拽排序、详情与设置开关
- Results: typecheck 三个 workspace 全过；vitest 226 passed（31 文件）；build 通过，PWA precache 23 entries。真机（iOS 主屏 / 长按拖拽）未验，属既有 HARDENING 清单范围。
