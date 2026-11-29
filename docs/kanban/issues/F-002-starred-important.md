---
id: F-002
title: 星标 / 重要视图
type: feature
priority: P1
size: M
status: done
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

- [x] 任务行与 TaskDetail 均可切换星标，立即生效（本地优先）
- [x] shared 协议新增可选字段 `starred`，未声明该字段的旧数据校验通过
- [x] relay `schema.sql` / `store.ts` 支持 `starred` 列读写，测试覆盖往返
- [x] DEPLOY.md 写明已部署实例的 `ALTER TABLE` 迁移
- [x] 侧栏「重要」视图：跨列表按列表分组，只列未完成星标任务，组内按 `orderKey`
- [x] 重要视图内可勾选完成、打开详情；无拖拽排序，交互不误导
- [x] vitest：schema 往返 + 视图过滤纯函数
- [x] `npm run typecheck / test / build` 全部 exit 0

## Subtasks

- [x] shared：entities / schemas 加 `starred`
- [x] relay：schema.sql 加列、store.ts 读写、e2e 断言
- [x] web：Dexie repo 与星标切换动作（本地写 + outbox）
- [x] web：TaskRow / TaskDetail 星标按钮
- [x] web：重要视图 + 侧栏入口 + 计数
- [x] DEPLOY.md 迁移说明
- [x] 测试：schema 往返、过滤纯函数、relay 往返

## Dependencies

- DOC-001

## Test Cases

### TC-001: 协议往返

Steps:
1. 带 `starred: true` 的 taskData 过 `taskDataSchema.safeParse`
2. 不带 `starred` 的旧数据过同一 schema

Expected:
- 两者都 success；旧数据 strip 后不报错

Result: 通过。`shared/src/schemas.test.ts` 新增用例：`starred: true` parse 成功且原样保留；`false` / `null` 都接受；不带 starred 的旧数据 success 且输出里没有该属性（strip 通过）。

### TC-002: relay 往返

Steps:
1. 在真实 `schema.sql` 上 push 一条 `starred: true` 的任务
2. pull 回来比对

Expected:
- `starred` 原样往返，不丢失、不错型

Result: 通过。`relay/src/store.test.ts`（node:sqlite 加载真实 schema.sql）：push `starred: true` → pull 回 `true`；不带 starred 的行落为默认列 0 → pull 回 `false`；ON CONFLICT 更新分支把 `true` 覆盖回 `false` 也断言。`relay/src/e2e.test.ts` 走完整 `worker.fetch` 的 HTTP 往返同样通过（新增独立用例）。

### TC-003: 重要视图过滤

Steps:
1. 构造星标/非星标 × 完成/未完成 × 子任务的任务集合
2. 调用视图过滤函数

Expected:
- 只剩星标且未完成的顶层任务，按列表分组、组内按 orderKey

Result: 通过。`web/src/lib/important.test.ts` 6 例：四类无关行（非星标 / 已完成 / 子任务 / 已删除）全部过滤，只剩星标未完成顶层任务；旧版本行无 starred 字段（undefined）视为未标星；组序 = 列表 orderKey 序、与任务出现顺序无关；组内按 orderKey；未知列表与已删除列表的星标任务不出现、空组不出现；空输入返回空数组。

## Development Log

### 2026-11-29

- 建卡：来自原型评审 A3 项。设计已定，实现顺序见 Subtasks；预计 1–2 天。

### 2026-11-29（实现）

- shared：`Task` 加可选 `starred?: boolean`（缺省视为 false）；`taskDataSchema` 加 `starred: z.boolean().nullish()`，与其他可选字段风格一致；未删任何已有导出。
- relay：`schema.sql` tasks 表加 `starred INTEGER NOT NULL DEFAULT 0`（due_at 之后）；`store.ts` applyPush 的 tasks INSERT / ON CONFLICT DO UPDATE 都写 `starred = excluded.starred`（bind `d.starred ? 1 : 0`）；墓碑 UPDATE 分支不动（不碰 data 字段）；`pull.ts` 的 `TaskDbRow` 加 `starred: number`，`toTaskChange` 输出 `starred: row.starred !== 0`。
- web 本地库：`TaskRow` 加可选 `starred?: Flag`（类型注释写明可选原因）；新增 `repo.setTaskStarred`，镜像 `setTaskDone`（同事务、clock.next、enqueueOutbox）但无子任务级联，比较用 `(row.starred ?? 0)` 归一避免 undefined 陷阱；`createTask` / `createSubtask` 新行显式 `starred: 0`；`sync/push.ts` `taskData()` 加 `starred: row.starred === 1`；`sync/pull.ts` `applyTaskChange` 两处行构造加 `starred: parsed.data.starred ? 1 : 0`。backup.ts 是整行透传、pushRecovery / reseed 无手写字段清单，均不需改。
- web UI：`icons.tsx` 新增五角星轮廓 `star` 图标；TaskRow 在 more 按钮左侧加星标按钮（`onToggleStar` 可选 props，未传不渲染；`parentId === null` 才显示）；TaskDetail 的 modal-header 加星标切换（星标与关闭按钮包进 `modal-header-actions` 成组靠右）；`taskHandlers` 加 `onToggleStar`，子任务防御性拦截。
- web 视图：新建 `lib/important.ts`（`groupImportantTasks` 纯函数）+ `important.test.ts`（TC-003）；新建 `ImportantView.tsx`（参考 AllView 的分组写法与样式类，不启用拖拽、不重复 showList）；`view.ts` 加 `{ kind: 'important' }`；`Workspace.renderView` 加分支并在既有全库扫描里顺带算 `importantCount` 传给 Sidebar；Sidebar NAV 在「计划内」后、「全部」前插入「重要」（star 图标），计数复用 F-001 的可选计数逻辑；ListView / TodayView / AllView / PlannedView / CompletedView / SearchResults / SortableTaskRow 全部透传 `handlers.onToggleStar`。
- i18n：新增 `nav.important`、`important.count`、`important.emptyTitle`、`important.emptyHint`、`task.star`、`task.unstar`，中英两份同步补齐。
- `docs/DEPLOY.md`：第 9 节下加「已有部署的 relay 迁移（v1.1 起）」，给出 `wrangler d1 execute --remote` 的 ALTER TABLE 示例，说明全新部署走 schema.sql 不需要、先迁移中继再更新客户端。
- 关键决策：
  - **LWW 混跑丢星标说明（记入交付说明）**：同步是行级 LWW、整行覆盖，不做字段级合并。多设备混跑新旧版本时，旧客户端写的行不带 `starred`（校验 strip 后按缺省 false 整行落库），会覆盖掉新客户端刚写的星标，星标状态可能丢一次；新客户端覆盖旧行则正常携带 starred。协议「只增不减」保证旧客户端不会被校验拒绝，本地不丢数据，仅星标位可能回退；PWA autoUpdate 收敛（两端都跑新版）后不再发生。已知且可接受，符合已拍板的同步模型。
  - relay 是显式列而非 JSON blob：列默认 0 使「不带 starred 的旧数据」落库即 false，pull 侧永远输出 boolean，不错型。
  - web 本地库 `TaskRow.starred` 保持可选：不 bump Dexie version、不加索引，查询沿用 `.filter`；旧 IndexedDB 行读出 undefined，读取处一律 `=== 1`，`setTaskStarred` 用 `(row.starred ?? 0)` 归一后比较。
  - 子任务不出星标三处闭环：repo `setTaskStarred` 无级联；TaskRow / TaskDetail 按顶层任务才渲染按钮；`taskHandlers.onToggleStar` 对子任务防御性忽略；重要视图过滤再兜一层。
  - 星标态只用一套 SVG：`.star-btn.is-starred` 以 CSS `fill: currentColor` 填充轮廓星，高亮色取主题 `--warning`（classic / fluent 四套调色板都有定义）。
  - `groupImportantTasks` 与 `planned.ts` 同款纯函数模式（`import type` 编译后擦除，node 测试不加载 dexie）；列表比较器本地实现，语义与 `repo.byOrderKey` 一致。

### 2026-11-29（独立审查）

- 审查结论：无 P0，验收与十项专项全部通过，需修复 1 个 P1、1 个 P2 后提交，均已修复：
  - P1：`relay/src/pull.ts` 的 `toTaskChange` 用 `row.starred !== 0`——Worker 已更新但 D1 未跑 ALTER TABLE 的窗口里，`SELECT *` 没有该列，`undefined !== 0` 会把全库任务在 pull 输出里标成 `starred: true`，客户端全量 pull 会把整库持久标星（比 DEPLOY.md 承诺的 push 报错更糟：push 会暴露，pull 是静默污染）。改为 `(row.starred ?? 0) !== 0`（列不存在 = 还没人星标 = false），`TaskDbRow.starred` 类型同步改 `starred?: number`；`pull.test.ts` 补「行缺 starred 列按 false 处理」回归用例。
  - P2：`web/src/db/repo.ts` `createTask` 加 `starred: 0` 时带歪了一行缩进（4 空格改回 2 空格）。

## Bugs

| ID | Severity | Description | Status | Resolution |
|---|---|---|---|---|
| BUG-1 | P1 | store.ts 的 tasks INSERT 加 starred 列时 VALUES 占位符顺序写错（seq 子查询与 deleted 常量错位），首版测试抓出 seq=0 / deleted=hlc | Fixed | 占位符改为 `?1…?11, (SELECT…), 0, ?12, ?13`，由新增的往返用例与既有 LWW / 墓碑用例锁定 |
| BUG-2 | P1 | `relay/src/pull.ts` 的 `toTaskChange` 用 `row.starred !== 0`：Worker 已更新但 D1 未跑 ALTER 的窗口里该列不存在，undefined 被判 true，pull 会把全库任务静默标星并经全量 pull 污染客户端本地库（审查裁定应改） | Fixed | 改为 `(row.starred ?? 0) !== 0`；`TaskDbRow.starred` 改 `starred?: number`；补「行缺 starred 列按 false 处理」回归用例 |
| BUG-3 | P2 | `web/src/db/repo.ts` `createTask` 加 `starred: 0` 时带歪一行缩进（4 空格） | Fixed | 改回 2 空格 |

## Verification

- Related files: `shared/src/entities.ts`、`shared/src/schemas.ts`、`relay/schema.sql`、`relay/src/store.ts`、`relay/src/pull.ts`、`web/src/db/schema.ts`、`web/src/db/repo.ts`、`web/src/sync/push.ts`、`web/src/sync/pull.ts`、`web/src/lib/important.ts`、`web/src/ui/ImportantView.tsx`、`web/src/ui/TaskRow.tsx`、`web/src/ui/TaskDetail.tsx`、`web/src/ui/Sidebar.tsx`、`web/src/ui/Workspace.tsx`、`web/src/lib/i18n.ts`、`docs/DEPLOY.md`
- How to run/verify: `npm run typecheck && npm run test && npm run build`；`npm run dev:relay` + `npm run dev:web` 手工核对星标与重要视图
- Results:
  - `npm run typecheck` exit 0（shared / relay / web 三个 workspace 全部通过）。
  - `npm run test` exit 0：shared 25、relay 85（含新增 starred 往返 2 例与「行缺 starred 列」回归 1 例）、web 163（含新增 `important.test.ts` 6 例）全部通过；既有用例无一删除或注释。
  - `npm run build` exit 0：PWA precache 23 entries（含新构建的 `index-*.js` / `index-*.css` hash），`web/dist/sw.js` 预缓存清单与 runtime 路由正常。
  - 未提交 git（由作者统一处理）。
