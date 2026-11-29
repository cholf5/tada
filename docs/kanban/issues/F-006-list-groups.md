---
id: F-006
title: 列表分组
type: feature
priority: P2
size: M
status: done
created: 2026-11-29
updated: 2026-11-29
blocked: none
---

## Goal

侧栏的列表可以按分组收纳：未分组列表在上、分组在下；列表可拖进 / 拖出分组，分组可折叠、重命名、删除、拖动排序。分组跨设备同步。

## Background

2026-11-29 作者改判：推翻此前「列表分组暂不做」的决策（原判断基于 MS To Do 的负面体验，现确认日常多列表场景确有收纳需求），从 roadmap Parking Lot 转正。已拍板：

- 协议：新增独立 `Group` 实体（name + orderKey，无颜色），`ENTITIES` 扩为 `['lists', 'groups', 'tasks']`；`List` 加可选 `groupId`（缺省视为未分组）。不用 AGENTS.md 原预写的 `List.group: string | null` 轻方案（重命名/组排序要批量写列表行）。
- relay：`groups` 新表 + `lists.group_id` 可空列；无外键——跨端悬空引用是合法状态；组墓碑不级联清 groupId，各端删组时自己归位。
- 布局：未分组列表（无标题）在上，分组按 orderKey 排在下，两组之间不交错；组内列表按各自 orderKey 排。
- 删除分组 = 组内列表全部回到顶层（不删列表），有 confirm。
- 折叠状态只存本机（localStorage），不参与同步（同主题 / 语言）。
- 悬空防御：groupId 指向不存在或已删除的组时按未分组显示（`web/src/lib/sidebarGroups.ts` 纯函数）。
- 交互：完整档——列表拖进 / 拖出 / 组内重排、组间拖动排序、折叠。
- 边界：一层封顶（组中组不做）；分组无颜色；分组不属于视图（只是侧栏收纳）。

## Acceptance Criteria

- [x] shared 协议新增 `groups` 实体类型与 `List.groupId` 可选字段，旧数据校验通过
- [x] relay `schema.sql` / `store.ts` / `pull.ts` 支持 groups 读写往返与 lists.group_id
- [x] web Dexie v4 新增 groups 表；组的增删改排序走 repo（本地写 + outbox 同事务）
- [x] 侧栏按分组渲染：未分组在上、分组在下、组内缩进；空组保留
- [x] 列表可拖进 / 拖出分组、组内重排；分组可拖动排序
- [x] 分组可折叠（只存本机）、重命名（内联输入）、删除（confirm 后组内列表归位）
- [x] 底部「新建分组」入口
- [x] 备份导出包含 groups（BACKUP_VERSION 2）
- [x] DEPLOY.md 写明已部署实例的迁移（先迁中继再更客户端）
- [x] vitest：schema 往返、relay 往返、分组聚合纯函数、repo 组操作
- [x] `npm run typecheck / test / build` 全部 exit 0

## Subtasks

- [x] shared：entities / schemas / limits 加 Group、groupId
- [x] relay：schema.sql 加表加列、store/pull 读写、测试
- [x] web：Dexie v4、repo 组操作与 setListGroup、backup v2
- [x] web：sync push / pull / reseed 纳入 groups
- [x] web：sidebarGroups 纯函数 + 测试
- [x] web：Sidebar 分组渲染 / 折叠 / 拖拽 / 新建分组、Workspace、actions、icons、styles、i18n
- [x] docs：SPEC / AGENTS / roadmap / DEPLOY / relay README / HARDENING

## Dependencies

- 无（基于 v1.1 已完成的 starred 先例模式）

## Test Cases

### TC-G01: relay 分组往返

Steps:
1. 在真实 `schema.sql` 上 push 一条 groups change
2. pull 回来比对

Expected: name / orderKey 原样往返；LWW 与墓碑语义与 lists 一致。

Result: 通过。`relay/src/store.test.ts`：push groups → groups 表落行正确；pull 回 `data` 逐字段相等；新 hlc 覆盖、旧 hlc 忽略；墓碑走同一条 UPDATE（标删 + updated_at + seq 推进）。

### TC-G02: lists.group_id 往返

Steps:
1. push 带 groupId 与不带 groupId 的列表各一条
2. pull 比对；再 push 新版本清掉分组

Expected: 带 groupId 原样读回；不带的落为 null；行缺 group_id 列（D1 未迁移）时 pull 按 null 处理，不把 undefined 漏进响应。

Result: 通过。`store.test.ts`「lists.group_id 往返」覆盖前两条；`pull.test.ts`「列表行缺 group_id 列（D1 未迁移）时按 null 处理」覆盖未迁移窗口（`TaskDbRow.starred` 的 P1 教训同款防御：`ListDbRow.group_id?: string | null` + `row.group_id ?? null`）。`store.ts` 的 INSERT 与 ON CONFLICT DO UPDATE 两分支均写 `group_id`。

### TC-G03: groups 走完整 HTTP

Steps: 配对 → push 组 + 带 groupId 的列表 → pull → push 组墓碑 → pull。

Expected: 全链路 200；墓碑只标组行，不级联。

Result: 通过。`relay/src/e2e.test.ts`「groups 实体与 lists.groupId 通过 HTTP 往返（TC-G03）」：worker.fetch 全链路，pull 拿到组与列表、`groupId` 原样；组墓碑后 pull 只剩组行 `deleted: true`。

### TC-G04: 侧栏聚合纯函数

Steps: 构造未分组 / 组内 / 悬空 groupId / 已删除行，调用 `groupSidebarLists`。

Expected: 未分组在上按 orderKey；分组按 orderKey；组内按 orderKey；悬空与已删组引用回退未分组；已删除行不出现。

Result: 通过。`web/src/lib/sidebarGroups.test.ts` 4 例：分节与排序、悬空 groupId 回退、已删除分组过滤并回退成员、已删除列表过滤与空输入。

### TC-G05: repo 组操作

Steps: fake-indexeddb 上建组、改名、排序、setListGroup、deleteGroup（remote 0/1 两态）。

Expected: outbox 按行折叠、每组 / 每列表各一条；删组后组内列表 groupId 全部置 null 且入 outbox；悬空引用拒绝写入。

Result: 通过。`web/src/db/groups.test.ts` 7 例：建组排序与 outbox、空标题拒绝、setListGroup 进出组（outbox 按 key 折叠且 hlc 与行一致）、组不存在 / 已删除时不写、删组（物理删 + 不推墓碑）、删组（墓碑 + 成员归位 + outbox 齐）、已删组不进 liveGroups。

## Development Log

### 2026-11-29

- 建卡：作者改判转正。设计已定（独立 Group 实体 + 完整拖拽交互），实现顺序见 Subtasks。

### 2026-11-29（实现）

- shared：`Group` 接口与 `GroupData`、`List.groupId?: string | null`（可选，缺省未分组）；`ENTITIES` 扩为 `['lists', 'groups', 'tasks']`；`groupDataSchema`（name 上界复用新增 `LIMITS.groupName: 200`）；`listDataSchema` 加 `groupId: z.string().regex(UUID_RE).nullish()`。未删除任何已有导出。
- relay：`schema.sql` 新表 `groups`（含 `idx_groups_seq`）+ `lists.group_id TEXT`（可空，无外键，悬空引用合法）；`store.ts` 的 `IncomingChange.entity` 加 `'groups'`、`applyPush` 加 groups 分支、lists 两条分支写 `group_id`、`pullPage` 三表查询；`pull.ts` 加 `GroupDbRow` / `toGroupChange` / `SeqGroupChange`，`toListChange` 输出 `groupId: row.group_id ?? null`（未迁移窗口防 undefined）；`mergePullPage` 改三表合并；`http.ts` 的 `parseEntityData` 返回类型加 `GroupData`。
- web 本地库：Dexie v4 新增 `groups` 表（`'id, orderKey'`，照 v2 加 quarantine 表惯例重复声明全部表）；`ListRow.groupId?` 不建索引（聚合走内存过滤）；`OutboxRow` / `QuarantineRow` 的 entity 联合加 `'groups'`；repo 新增 `createGroup / renameGroup / reorderGroup / deleteGroup / setListGroup / liveGroups`，全部走 `ALL_TABLES`（已加 db.groups）同事务 + outbox；`deleteGroup` 同一事务里把组内列表逐个清 `groupId` 并各自入 outbox；`setListGroup` 对「组不存在 / 已删除」拒绝写入，不产悬空引用；backup v2 快照加 `groups`。
- web 同步：`push.ts` 加显式 groups 分支（**必须在 tasks 兜底之前**，原「非 lists 一律当 tasks」会把组条目误读成 tasks 并发假墓碑）、`listData()` 归一 `groupId: row.groupId ?? null`、`applyPushAccepted` 加 groups 分支；`pull.ts` 加 `applyGroupChange`、lists 行构造归一 groupId；`reseed.ts` 两个重灌函数加 groups 循环（排在 lists 前，组行先于引用它的列表上传）。
- web UI：新纯函数 `lib/sidebarGroups.ts`（未分组在上、分组在下、悬空兜底）；`Sidebar.tsx` 重构——未分组区 SortableContext + 分组区每组一个 `GroupSection`（组头 `useSortable` 可拖、整组 `useDroppable` 接收列表拖入、折叠组仍可作拖放目标、组内列表嵌套 SortableContext）；自定义碰撞检测（拖组只认组头、拖列表认列表项 + 组容器，pointerWithin 优先、closestCenter 兜底）；`onDragEnd` 分派同区重排（`onReorderList`/`onReorderGroup`）与跨区移动（`onSetListGroup`，插到落点列表位置，组容器/空白落点 = 组末尾）；组头 chevron 折叠（`draggedRef` 防拖后误触）、铅笔内联重命名（Enter/blur 提交、Esc 还原，照 ListView 标题输入）、垃圾桶 confirm 删除；底部新增「新建分组」表单；折叠状态走新模块 `lib/collapsedGroups.ts`（localStorage `tada.collapsedGroups`，只存本机，照 theme.ts 的防御式读写）；`icons.tsx` 新增 pencil 图标；Workspace 订阅 `liveGroups` 下传 props；`state/actions.ts` 加五个组动作（notify 包装）。
- i18n：`sidebar.newGroup`、`group.rename`、`group.delete`、`group.deleteConfirm`、`group.empty`，中英两份同步补齐。
- styles.css：`.sidebar-groups / .group-header / .group-toggle / .group-chevron`（chevron 旋转表达折叠两态，不做两套 SVG）`.group-empty / .group-rename-input` 等，全部用既有主题变量，四种调色板自动生效。
- 关键决策：
  - **碰撞检测按 active 类型过滤**：dnd-kit 全局候选里，拖组时只留组头（防止组拖拽误入组内列表）、拖列表时只留列表项 + 组容器（防止误落组头）；同一 DndContext 内多个 SortableContext，item id 全局唯一（组容器用 `group-drop:` 前缀避开组头 id）。
  - **组容器与组头是两个 droppable**：组头 id = 组 id（可排序），组容器 id = `group-drop:<id>`（接收列表），拖到组头/空白 = 追加到组末尾，拖到组内列表 = 插到该列表位置。
  - **服务端不级联清 groupId**：删组只推组墓碑（与删列表级联删任务的模式不同——组内列表不删），各端删组时在本地把成员列表归位；悬空引用在显示层兜底为未分组，不依赖同步顺序。
  - **折叠状态不进协议**：属于设备偏好，与主题 / 语言同款，localStorage。
  - 跨版本风险（记入 SPEC 已知限制与 DEPLOY.md）：旧中继对含 groups 的整批 push 返回 400（不是 strip），客户端逐条重试后其余改动照常上传、groups 条目进隔离区且升级中继后**不会自动重推**（需重新上传本地数据或重新编辑该分组，「清除提示」不重推），部署必须先迁中继再更客户端；旧客户端 pull 到 groups change 静默跳过（if/else-if 无 else）；LWW 整行覆盖可能丢 groupId，PWA autoUpdate 收敛。

### 2026-11-29（验证）

- `npm run typecheck` exit 0（shared / relay / web 三个 workspace）。
- `npm run test` exit 0：shared 29、relay 92（新增 groups 往返 / LWW / 墓碑 / 三表合并 / 缺 group_id 列回归）、web 204（新增 `groups.test.ts` 7 例、`sidebarGroups.test.ts` 4 例、pull groups 2 例、backup 更新）全部通过；既有用例无一删除或注释。
- `npm run build` exit 0：PWA precache 23 entries，`web/dist/sw.js` 预缓存清单与 runtime 路由（`/api/` denylist）正常。
- 未提交 git（由作者统一处理）。

### 2026-11-29（独立审计）

- 独立 subagent 以第三方审计角色复核全部改动（重跑 typecheck / test / build，逐行比对 SQL 占位符与事务表清单，对照 starred 先例），结论：无 P0；P1 ×1、P2 ×2、P3 ×5。协议扩展、relay 三表读写、本地库事务、同步四条链路、dnd 分派数学、文档一致性（除 P1 一条外）全部核查通过。
- 已修复：
  - P1：三处文档（SPEC 已知限制 / DEPLOY / 本卡）对「旧中继窗口」的描述与实现不符——原文称「整批被拒、同步停摆、升级后自动恢复」，实际是 `pushWithRecovery` 收 400 后逐条重试（`pushRecovery.ts:57`）：其余改动照常上传、groups 条目进隔离区，且升级中继后**不会自动重推**（需「重新上传本地数据」或重新编辑该分组；「清除提示」不重推）。选择改文案而非改 quarantine 语义：毒丸隔离机制是 F-002 时代有意设计的，把 `UnknownEntityError` 排除出 quarantine 影响面更大。
  - P2：`relay/src/http.ts` 的 `parseEntityData` 断言类型与签名不一致（漏 GroupData），补齐。
  - P2：分组折叠没有键盘路径——dnd-kit KeyboardSensor 默认激活键为 `[Space, Enter]`，组名按钮上的 Enter 只会拾起拖拽。改为 chevron 独立按钮（无 listeners、带 `aria-expanded`）承载折叠，组名按钮保留拖拽 + 点击折叠。
  - P3：`toggleCollapse` 的 localStorage 副作用移出 setState updater（StrictMode 双调防御）。
  - P3：DEPLOY 本地迁移 bullet 补 `--config relay/wrangler.toml` 提示，与 starred 一节口径对齐。
- 未修（审计记录在案、评估为可接受）：碰撞检测 closestCenter 兜底在空白处松手可能落入最近组末尾（最近邻语义固有模糊）；localStorage 折叠集合不清理已删组 id（无害微量）；键盘无法把列表拖进 / 拖出分组（sortableKeyboardCoordinates 只在当前 SortableContext 内找落点，分组重排仍可用键盘）。

## Bugs

| ID | Severity | Description | Status | Resolution |
|---|---|---|---|---|
| BUG-1 | P2 | `web/src/db/groups.test.ts` 首版断言「两次 setListGroup 产生两条 outbox」——与 outbox 按 key 折叠的设计冲突，测试本身写错 | Fixed | 改为断言折叠成一条且 hlc 与行一致 |
| BUG-2 | P1 | 三处文档称旧中继窗口「同步停摆、升级后自动恢复」，实际是逐条重试 + groups 进隔离区且无自动恢复，给部署者错误的安全预期 | Fixed | 改 SPEC / DEPLOY / 卡片三处文案为真实行为（保留「先迁中继再更客户端」的规避建议） |
| BUG-3 | P2 | `relay/src/http.ts` `parseEntityData` 断言 `as ListData \| TaskData` 与扩宽后的签名不一致 | Fixed | 断言改为 `as ListData \| GroupData \| TaskData` |
| BUG-4 | P2 | 分组折叠无键盘路径：KeyboardSensor 默认 [Space, Enter] 全被拖拽占用，aria-expanded 形同虚设 | Fixed | chevron 拆为独立按钮（无 listeners）承载折叠与 aria-expanded，组名按钮保留拖拽 |
| BUG-5 | P3 | `toggleCollapse` 在 setState updater 内写 localStorage，StrictMode 双调会写两次 | Fixed | 副作用移出 updater，updater 改纯函数 |

## Verification

- Related files: `shared/src/entities.ts`、`shared/src/schemas.ts`、`shared/src/limits.ts`、`relay/schema.sql`、`relay/src/store.ts`、`relay/src/pull.ts`、`relay/src/http.ts`、`web/src/db/schema.ts`、`web/src/db/repo.ts`、`web/src/db/backup.ts`、`web/src/sync/push.ts`、`web/src/sync/pull.ts`、`web/src/sync/reseed.ts`、`web/src/lib/sidebarGroups.ts`、`web/src/lib/collapsedGroups.ts`、`web/src/ui/Sidebar.tsx`、`web/src/ui/Workspace.tsx`、`web/src/state/actions.ts`、`web/src/ui/icons.tsx`、`web/src/styles.css`、`web/src/lib/i18n.ts`、`docs/DEPLOY.md`、`relay/README.md`、`docs/SPEC.md`、`AGENTS.md`
- How to run/verify: `npm run typecheck && npm run test && npm run build`；`npm run dev:relay` + `npm run dev:web` 手工核对建组 / 拖拽 / 折叠 / 重命名 / 删组 / 多端同步
- Results:
  - `npm run typecheck` exit 0（三个 workspace 全部通过）。
  - `npm run test` exit 0：shared 29、relay 92、web 204 全部通过；既有用例无一删除或注释。
  - `npm run build` exit 0：PWA precache 23 entries，`web/dist/sw.js` 预缓存清单与 runtime 路由正常。
  - 上述三条在独立审计轮修复后已重新跑过一遍，仍然全绿。
  - 真机（长按拖拽进/出分组、折叠、组排序）尚未验收，条目已追加到 `docs/HARDENING.md` 真机清单第 10 条。
