---
id: F-005
title: 任务详情：桌面右栏面板 / 移动端全屏
type: feature
priority: P2
size: M
status: todo
created: 2026-11-29
updated: 2026-11-29
blocked: none
---

## Goal

任务详情从居中 Modal 改为分形态容器：宽屏桌面为右侧固定宽面板（Inspector 式，不阻塞列表），窄屏 / 移动端为全屏详情页（占满屏幕，参照 Microsoft To Do 移动端交互）。补齐原型与现状之间最后一块交互差距。

## Background

现状：`TaskDetail` 是自包含组件，挂在 `modal-backdrop` 上居中显示（`Workspace.tsx:303`），`selectedTaskId` 状态已存在。Modal 阻塞列表，批量处理任务时反复开合。

设计原则（2026-11-29 与作者确认）：

- **组件复用，容器分层**：`TaskDetail` 内容不动，只换容器。桌面面板与小屏全屏共享同一组件，不复制两份。
- **不加布局开关**：桌面三列 + 小屏全屏是唯一形态，不在设置里提供切换。
- 断点参考原型两档（850 / 1100px），具体数值实现时定；无选中时右栏不存在，列表全宽。
- 选中/取消的宽度变化直接回流，配 SPEC 已有的 150ms 过渡；不追求动画花活。
- 桌面面板不接浏览器 history（Esc 关闭）；移动全屏必须接 history（pushState / popstate），否则 PWA 里按返回直接退出应用，这是移动端体验的关键点。
- SPEC 目前写「桌面左侧固定侧栏 + 右侧内容」双栏，本卡改三列 + 移动全屏，属 SPEC 变更，随 DOC-001 一起落文档。

## Acceptance Criteria

- [ ] 宽屏桌面：选中任务后右侧出现固定宽面板，列表不遮罩、可继续点选；选中行有高亮；无选中时右栏不存在
- [ ] 窄屏 / 移动端：点击任务直接全屏显示详情（列表和详情各自占满屏幕，同屏只见其一），关闭回到列表
- [ ] 移动端浏览器 / PWA 返回键可关闭全屏详情，不直接退出应用
- [ ] 面板开着时列表拖拽（dnd-kit）可用，滚动位置保持
- [ ] Esc 关闭、关闭后焦点回到来源任务行；全屏形态有明确的关闭/返回入口
- [ ] classic / fluent 两套主题下面板与全屏样式都成立
- [ ] 不新增设置项（无布局切换开关）
- [ ] `npm run typecheck / test / build` 全部 exit 0

## Subtasks

- [ ] Workspace 布局改造：桌面三栏（侧栏 / 列表 / 详情面板）+ 断点策略
- [ ] 移动端全屏容器 + history pushState / popstate 集成
- [ ] TaskDetail 两容器接入与样式（遮罩、面板、全屏三态）
- [ ] classic / fluent 主题补面板与全屏样式
- [ ] 焦点管理与 Esc 行为
- [ ] 选中行高亮与 150ms 过渡
- [ ] 手工验证：桌面拖拽共存、移动端返回键、iOS 主屏 PWA

## Dependencies

- DOC-001

## Test Cases

### TC-001: 分形态容器

Steps:
1. 宽屏选中任务 → 收窄窗口跨过断点 → 再展宽

Expected:
- 宽屏始终是右栏面板；跨断点后变全屏；无选中时无右栏，列表全宽

### TC-002: 移动端返回键

Steps:
1. 窄屏点开任务全屏详情
2. 按浏览器返回（或 PWA 返回手势）

Expected:
- 关闭详情回到列表，不退出应用；再按返回退出页面

<!-- 布局/焦点多为手工验证项；纯逻辑部分（如断点判定）实现时补 vitest 用例。 -->

## Development Log

### 2026-11-29

- 建卡：原型评审后确认要做（作者明确移动端参照 MS To Do：点击任务直接全屏 Inspector，列表与详情各自占满屏幕）。排当前五张之后；建议 F-001/F-002 上线后观察详情使用频率再动手。

## Bugs

| ID | Severity | Description | Status | Resolution |
|---|---|---|---|---|

## Verification

- Related files: `web/src/ui/Workspace.tsx`、`web/src/ui/TaskDetail.tsx`、`web/src/styles.css`、`web/src/themes/classic.css`、`web/src/themes/fluent.css`
- How to run/verify: `npm run typecheck && npm run test && npm run build`；`npm run dev:web` 缩放窗口验证两形态；真机核 iOS 主屏 + 返回手势（清单见 `docs/HARDENING.md`）
- Results: 待实现时填写
