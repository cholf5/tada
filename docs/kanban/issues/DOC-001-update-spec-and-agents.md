---
id: DOC-001
title: 更新 SPEC 与 AGENTS.md 的功能决策
type: docs
priority: P1
size: S
status: done
created: 2026-11-29
updated: 2026-11-29
blocked: none
---

## Goal

把 2026-11-29 对照 MS To Do 原型评审后拍板的范围落进文档：SPEC 增补「计划内视图」与「星标 / 重要」，AGENTS.md「已定的决策」表记录「列表分组暂不做」。其余实现卡依赖本卡先行。

## Background

对照 `~/Downloads/todo_ui_prototype.html` 评审出的差距里，确定做：计划内视图（A1）、星标/重要（A3）、标题链接渲染（F-003）、详情显示创建时间（F-004）；确定暂不做：列表分组、重复、类别、网格视图、排序菜单、「我的一天」独立标记（理由见 roadmap Parking Lot）。按 AGENTS.md 约定，SPEC 是需求来源，改动需作者确认——本轮范围已经作者确认。

## Acceptance Criteria

- [x] SPEC「做」清单加入计划内视图、星标/重要；数据模型、UI 一节、已知限制同步更新
- [x] AGENTS.md「已定的决策」表新增：列表分组暂不做（写明理由与轻方案后补路径）
- [x] 新增可选字段（`starred`）符合不变量 6：不改已有端点、字段与语义，扩展记入交付说明
- [x] 文档全中文，遵循现有格式

## Subtasks

- [x] SPEC「做」清单与 UI 一节补「计划内」视图描述
- [x] SPEC「做」清单与数据模型补 `starred` 字段；「不做」清单补「我的一天」标记等取舍
- [x] AGENTS.md「已定的决策」表加「列表分组」行
- [x] roadmap Parking Lot 与文档口径一致

## Dependencies

- none

## Test Cases

<!-- 文档卡不适用自动化测试：以三条验证（typecheck/test/build）+ 文档评审代替。 -->

## Development Log

### 2026-11-29

- 建卡：来自对照 MS To Do 原型的差距评审；范围与理由见 Background 与 roadmap Parking Lot。
- SPEC「做」清单：任务一条补星标，视图一条补计划内、重要；「响应式」由「桌面双栏」改为三列目标形态（桌面侧栏 + 列表 + 选中任务时的右侧详情面板，移动端任务详情全屏）。
- SPEC「不做」清单补六项（列表分组、重复任务、任务类别、网格视图、视图排序菜单、「我的一天」独立标记），各一句话理由，与 roadmap Parking Lot 措辞同源。
- SPEC 数据模型 tasks 表补 `starred 0 | 1`（放在 dueAt 之后，与 `done` 同构），注释注明同步协议中为可选 boolean、缺省视为 false、旧数据校验通过——符合不变量 6，未动 API 路径与已有字段语义。
- SPEC UI 一节：「布局」改三列目标形态；「侧栏」补计划内、重要入口；「今天」与「全部」之间新增两个视图 bullet（计划内五档分组、重要跨列表星标聚合且不支持拖拽排序）；「任务行」补星标按钮；「测试（vitest）必须覆盖」补视图聚合纯函数与标题 URL 解析一行。
- SPEC「已知限制」补三条（子任务不出星标、重要视图不支持拖拽排序、多设备混跑新旧客户端时星标可能被整行覆盖丢失）；另把「子任务不出现在…四个视图」的枚举刷新为含计划内、重要，避免新增视图后枚举过时（语义未变：这些视图只统计顶层任务）。
- AGENTS.md 仅在「已定的决策」表追加「列表分组」一行（理由 + `List.group: string | null` 轻方案后补路径），其余章节与表内其他行未动。
- roadmap Parking Lot 逐项核对，与 SPEC「不做」口径一致，未改动。
- 关键决策：本轮只落文档不写实现；`starred` 在 SPEC 中仅以「新增可选字段」形式出现，实现细节（schema 版本迁移、WireChange 扩展）留给 F-002。
- 独立审查发现并修复 3 处记录问题（BUG-1/2/3，详见 Bugs 表）。

## Bugs

| ID | Severity | Description | Status | Resolution |
|---|---|---|---|---|
| BUG-1 | P1 | Verification Results 误写「本轮改动仅涉及 SPEC.md / AGENTS.md / roadmap.md」：roadmap.md 本次未改动（Parking Lot 早已入库），且漏列实际改动的 docs/kanban/board.md 与本卡 issue 文件，与 Development Log「roadmap 未改动」自相矛盾 | Fixed | Results 已改为「本轮改动仅涉及 docs/SPEC.md、AGENTS.md、docs/kanban/board.md 与本卡 issue 文件，未触碰代码与 API 字段」 |
| BUG-2 | P2 | AGENTS.md「已定的决策」表「列表分组」行用「MS To Do」，与表内「外观风格」行的「Microsoft To Do」称谓不一致 | Fixed | 该行统一改为「Microsoft To Do」 |
| BUG-3 | P2 | AGENTS.md「路线图」的「当前阶段」仍写「补齐发布物」，与当前迭代已是 v1.1 功能补齐（docs/kanban/）不符 | Fixed | 当前阶段改为「v1.1 功能补齐（对照 MS To Do 原型评审的差距，索引见 docs/kanban/roadmap.md），并行补齐发布物」，「待做」补 v1.1 功能补齐条目 |

## Verification

- Related files: `docs/SPEC.md`、`AGENTS.md`
- How to run/verify: 通读改动处与上下文一致性；仓库根目录 `npm run typecheck && npm run test && npm run build`
- Results: 2026-11-29 通过。仓库根目录 `npm run typecheck && npm run test && npm run build` 整体 exit 0：typecheck 三个 workspace（shared / relay / web）全部无错误；test 共 254 个用例全过（shared 24 + relay 82 + web 148，relay 输出里的「读取实例品牌失败」stderr 为测试用例内预期的 fallback 日志，非失败）；build 构建成功，PWA generateSW 预缓存 23 entries 正常生成 `dist/sw.js`。本轮改动仅涉及 docs/SPEC.md、AGENTS.md、docs/kanban/board.md 与本卡 issue 文件，未触碰代码与 API 字段。
