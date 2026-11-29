---
id: F-002
title: 星标 / 重要视图
type: feature
priority: P1
size: M
status: todo
created: 2026-11-29
updated: 2026-11-29
blocked: none
---

## Goal

任务可标星；侧栏新增「重要」视图，跨列表聚合未完成的星标任务，补齐 MS To Do 原型中「重要」的差距。

## Background

原型评审（2026-11-29）确认的差距：`Task` 没有 starred 字段。设计已定：

- 协议：`Task` 加可选字段 `starred: boolean`（默认 false）；`schemas.ts` 校验原则「只增不减」，旧数据 strip 通过，不打死旧客户端
- relay：`tasks` 加列 `starred INTEGER NOT NULL DEFAULT 0`（relay 是显式列，非 JSON blob），`store.ts` 读写往返；relay 无迁移机制，需在 DEPLOY.md 写明已部署实例的 `ALTER TABLE ADD COLUMN`
- UI：任务行 + TaskDetail 各一个星标按钮；「重要」视图跨列表、按列表分组、只列未完成，组内按 `orderKey`
- 边界：子任务不出星标（跟随父任务）；重要视图不支持拖拽排序（跨列表无统一 orderKey），只支持勾选与进详情
- LWW 说明：多设备混跑新旧版本时旧行整行覆盖可能丢星标，PWA autoUpdate 会收敛，记入交付说明（不变量 6）

## Acceptance Criteria

- [ ] 任务行与 TaskDetail 均可切换星标，立即生效（本地优先）
- [ ] shared 协议新增可选字段 `starred`，未声明该字段的旧数据校验通过
- [ ] relay `schema.sql` / `store.ts` 支持 `starred` 列读写，测试覆盖往返
- [ ] DEPLOY.md 写明已部署实例的 `ALTER TABLE` 迁移
- [ ] 侧栏「重要」视图：跨列表按列表分组，只列未完成星标任务，组内按 `orderKey`
- [ ] 重要视图内可勾选完成、打开详情；无拖拽排序，交互不误导
- [ ] vitest：schema 往返 + 视图过滤纯函数
- [ ] `npm run typecheck / test / build` 全部 exit 0

## Subtasks

- [ ] shared：entities / schemas 加 `starred`
- [ ] relay：schema.sql 加列、store.ts 读写、e2e 断言
- [ ] web：Dexie repo 与星标切换动作（本地写 + outbox）
- [ ] web：TaskRow / TaskDetail 星标按钮
- [ ] web：重要视图 + 侧栏入口 + 计数
- [ ] DEPLOY.md 迁移说明
- [ ] 测试：schema 往返、过滤纯函数、relay 往返

## Dependencies

- DOC-001

## Test Cases

### TC-001: 协议往返

Steps:
1. 带 `starred: true` 的 taskData 过 `taskDataSchema.safeParse`
2. 不带 `starred` 的旧数据过同一 schema

Expected:
- 两者都 success；旧数据 strip 后不报错

### TC-002: relay 往返

Steps:
1. 在真实 `schema.sql` 上 push 一条 `starred: true` 的任务
2. pull 回来比对

Expected:
- `starred` 原样往返，不丢失、不错型

### TC-003: 重要视图过滤

Steps:
1. 构造星标/非星标 × 完成/未完成 × 子任务的任务集合
2. 调用视图过滤函数

Expected:
- 只剩星标且未完成的顶层任务，按列表分组、组内按 orderKey

## Development Log

### 2026-11-29

- 建卡：来自原型评审 A3 项。设计已定，实现顺序见 Subtasks；预计 1–2 天。

## Bugs

| ID | Severity | Description | Status | Resolution |
|---|---|---|---|---|

## Verification

- Related files: `shared/src/entities.ts`、`shared/src/schemas.ts`、`relay/schema.sql`、`relay/src/store.ts`、`web/src/db/`、`web/src/ui/TaskRow.tsx`、`web/src/ui/TaskDetail.tsx`、`web/src/ui/Sidebar.tsx`、`docs/DEPLOY.md`
- How to run/verify: `npm run typecheck && npm run test && npm run build`；`npm run dev:relay` + `npm run dev:web` 手工核对星标与重要视图
- Results: 待实现时填写
