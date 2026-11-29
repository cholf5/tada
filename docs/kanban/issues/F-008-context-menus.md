---
id: F-008
title: 右键菜单
type: feature
priority: P2
size: M
status: done
created: 2026-11-29
updated: 2026-11-29
blocked: none
---

## Goal

分组、列表、任务、子任务四类对象支持右键菜单（桌面端）：常用操作不用先选中或悬停找按钮。菜单样式跟随经典 / Fluent 双主题，图标沿用 lucide 风格内联 SVG。

## Background

2026-11-29 作者提出按示意图新增右键菜单（分组 / 列表 / 任务 / 子任务四张图）。按项目定位裁剪与拍板：

- **「共享列表」省略**：单租户硬边界（不做共享 / 协作），示意图该项不实现。
- **「取消分组列表」= 现有 deleteGroup**：组内列表回到未分组，不删列表；与组头垃圾桶按钮同一确认文案。
- **「⋯」菜单与右键合并为一套**：条目定义（`web/src/ui/menuItems.ts`）与渲染（`ContextMenu.tsx`，portal + fixed 定位 + 边缘翻转）共用；「⋯」按钮按锚元素矩形弹出，右键按光标坐标弹出。「移动到 / 复制到」升级为悬停子菜单。旧 `.task-menu` 行内菜单移除。
- **复制语义（模板式）**：复制列表 / 复制任务保留标题 / 备注 / 截止 / 星标与相对顺序，完成状态重置为未完成，我的一天归属清除；列表名拼「（副本）」后缀；子任务跟着复制且 parentId 映射到新父 id。全部新行 `remote: 0`。
- **根据此任务创建新列表**：以任务标题命名列表，任务（连同子任务）移入；子任务保持子任务身份。
- **上移 / 下移**：分组在组序列内、列表在其所在区（未分组 / 所属分组）内移动；边界禁用。任务不做（有拖拽）。
- **打印此列表**：`PrintList` 节点渲染在 `.app` 外，`@media print` 隐藏应用骨架只留打印区，`window.print()` 后 `afterprint` 清理。
- 内置「任务」固定导航项不挂右键菜单（不可改名 / 删除 / 配色）。
- 触屏不做长按菜单（与拖拽传感器冲突）；移动端继续用「⋯」按钮。

## Acceptance Criteria

- [x] `ContextMenu.tsx`：portal 渲染、光标 / 锚元素两种定位、边缘翻转、子菜单（悬停 / 点按展开、左右翻转）、Escape（先收子菜单）/ 外点 / 滚动 / resize 关闭
- [x] `menuItems.ts`：分组 / 列表 / 任务 / 子任务四类构建器，回调缺省则条目不渲染，confirm 一律在回调里
- [x] 侧栏：分组头右键（重命名触发行内编辑、上移下移、取消分组）；列表右键（移动到分区、上移下移、复制、打印、删除）；内置「任务」无菜单
- [x] 任务行：全行右键 + 「⋯」按钮共用菜单；条目按任务形态装配（我的一天 / 重要 / 完成切换 / 今天明天到期 / 根据任务建列表 / 移动到 / 复制到 / 删除）
- [x] 子任务行右键：完成切换 + 删除（沿用详情确认文案）
- [x] `repo.duplicateList` / `repo.copyTaskToList`：同事务写行 + outbox，vitest 覆盖复制语义与落位
- [x] `ordering.moveNeighborKeys` 纯函数 + vitest（上移 / 下移槽位、边界禁用）
- [x] 打印：`PrintList` + `@media print` 隐藏 `.app`；完成后清理状态
- [x] 经典 / Fluent × 日间 / 夜间均可用（样式走主题变量）
- [x] `npm run typecheck / test / build` 全部 exit 0

## Subtasks

- [x] ContextMenu 组件 + styles（复用 menu-divider / menu-dot；移除旧 .task-menu）
- [x] icons 扩充 lucide path data：arrowUp / arrowDown / copy / printer / calendarPlus / circle / circleCheck / listPlus / folderX
- [x] repo：duplicateList / copyTaskToList / putCopiedTask + copy.test.ts
- [x] ordering：moveNeighborKeys + ordering.test.ts 扩展
- [x] actions：duplicateList / copyTask；taskHandlers：onSetDue / onCopy / onCreateList
- [x] menuItems 构建器 + Sidebar / TaskRow / TaskDetail 挂载 + 八个视图接线
- [x] PrintList + Workspace 打印流程 + 打印 CSS
- [x] i18n：zh / en 新增词条（moveUp / moveDown / ungroup / moveTo / duplicate / print / copySuffix / dueToday / dueTomorrow / createList / copyTo 等）
- [x] SPEC / roadmap / board 同步
