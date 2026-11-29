---
id: DOC-001
title: 更新 SPEC 与 AGENTS.md 的功能决策
type: docs
priority: P1
size: S
status: todo
created: 2026-11-29
updated: 2026-11-29
blocked: none
---

## Goal

把 2026-11-29 对照 MS To Do 原型评审后拍板的范围落进文档：SPEC 增补「计划内视图」与「星标 / 重要」，AGENTS.md「已定的决策」表记录「列表分组暂不做」。其余实现卡依赖本卡先行。

## Background

对照 `~/Downloads/todo_ui_prototype.html` 评审出的差距里，确定做：计划内视图（A1）、星标/重要（A3）、标题链接渲染（F-003）、详情显示创建时间（F-004）；确定暂不做：列表分组、重复、类别、网格视图、排序菜单、「我的一天」独立标记（理由见 roadmap Parking Lot）。按 AGENTS.md 约定，SPEC 是需求来源，改动需作者确认——本轮范围已经作者确认。

## Acceptance Criteria

- [ ] SPEC「做」清单加入计划内视图、星标/重要；数据模型、UI 一节、已知限制同步更新
- [ ] AGENTS.md「已定的决策」表新增：列表分组暂不做（写明理由与轻方案后补路径）
- [ ] 新增可选字段（`starred`）符合不变量 6：不改已有端点、字段与语义，扩展记入交付说明
- [ ] 文档全中文，遵循现有格式

## Subtasks

- [ ] SPEC「做」清单与 UI 一节补「计划内」视图描述
- [ ] SPEC「做」清单与数据模型补 `starred` 字段；「不做」清单补「我的一天」标记等取舍
- [ ] AGENTS.md「已定的决策」表加「列表分组」行
- [ ] roadmap Parking Lot 与文档口径一致

## Dependencies

- none

## Test Cases

<!-- 文档卡不适用自动化测试：以三条验证（typecheck/test/build）+ 文档评审代替。 -->

## Development Log

### 2026-11-29

- 建卡：来自对照 MS To Do 原型的差距评审；范围与理由见 Background 与 roadmap Parking Lot。

## Bugs

| ID | Severity | Description | Status | Resolution |
|---|---|---|---|---|

## Verification

- Related files: `docs/SPEC.md`、`AGENTS.md`
- How to run/verify: 通读改动处与上下文一致性；仓库根目录 `npm run typecheck && npm run test && npm run build`
- Results: 待实现时填写
