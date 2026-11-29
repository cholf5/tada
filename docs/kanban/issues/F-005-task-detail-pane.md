---
id: F-005
title: 任务详情：桌面右栏面板 / 移动端全屏
type: feature
priority: P2
size: M
status: done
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

- [x] 宽屏桌面：选中任务后右侧出现固定宽面板，列表不遮罩、可继续点选；选中行有高亮；无选中时右栏不存在
- [x] 窄屏 / 移动端：点击任务直接全屏显示详情（列表和详情各自占满屏幕，同屏只见其一），关闭回到列表
- [x] 移动端浏览器 / PWA 返回键可关闭全屏详情，不直接退出应用
- [x] 面板开着时列表拖拽（dnd-kit）可用，滚动位置保持
- [x] Esc 关闭、关闭后焦点回到来源任务行；全屏形态有明确的关闭/返回入口
- [x] classic / fluent 两套主题下面板与全屏样式都成立
- [x] 不新增设置项（无布局切换开关）
- [x] `npm run typecheck / test / build` 全部 exit 0

## Subtasks

- [x] Workspace 布局改造：桌面三栏（侧栏 / 列表 / 详情面板）+ 断点策略
- [x] 移动端全屏容器 + history pushState / popstate 集成
- [x] TaskDetail 两容器接入与样式（面板 / 全屏两态；modal 遮罩形态移除）
- [x] classic / fluent 主题补面板与全屏样式
- [x] 焦点管理与 Esc 行为
- [x] 选中行高亮与 150ms 过渡
- [ ] 手工验证：桌面拖拽共存、移动端返回键、iOS 主屏 PWA —— **待真机 / 手工浏览器验证**（不算完成也不算缺陷），条目见 `docs/HARDENING.md` 真机验收清单 #7 / #8 / #9

## Dependencies

- DOC-001

## Test Cases

### TC-001: 分形态容器

Steps:
1. 宽屏选中任务 → 收窄窗口跨过断点 → 再展宽

Expected:
- 宽屏始终是右栏面板；跨断点后变全屏；无选中时无右栏，列表全宽

Result: 已实现。断点 850px 由 `web/src/lib/detailMode.ts` 纯函数判定（含 850/849/0/负数边界 vitest 用例），Workspace 层的容器结构、history 行为、body 滚动锁都由同一个 JS 判定源驱动；面板 ↔ 全屏跨断点切换时 history 条目相应退掉 / 重建。**浏览器内手工复验待做**（开发环境未跑浏览器交互）。

### TC-002: 移动端返回键

Steps:
1. 窄屏点开任务全屏详情
2. 按浏览器返回（或 PWA 返回手势）

Expected:
- 关闭详情回到列表，不退出应用；再按返回退出页面

Result: 已实现（全屏打开时 `history.pushState({ tadaDetail: taskId }, '')`，popstate 里条目失去标记即关闭详情；主动关闭走 `history.back()` 且用标记防循环）。**真机返回键 / iOS 主屏返回手势待验证**（`docs/HARDENING.md` #8 / #9）。注意 dev:web 跑在 React StrictMode 下，返回键行为依赖effect 双调用的处理正确性；真机验证前建议同时用生产构建（`npm run build` + preview）复核返回键，避免 dev 专属行为造成假阴性。

## Development Log

### 2026-11-29

- 建卡：原型评审后确认要做（作者明确移动端参照 MS To Do：点击任务直接全屏 Inspector，列表与详情各自占满屏幕）。排当前五张之后；建议 F-001/F-002 上线后观察详情使用频率再动手。
- 实现：容器分层落地。零协议改动，不碰 `shared/`、`relay/`、同步与 Dexie 写路径。
  - **容器分层**：`TaskDetail.tsx` 去掉自带 `modal-backdrop`/`modal` 容器，只渲染 `.detail-body`（header/body/footer，内部排版沿用原 modal 思路，类名改为 `detail-header`/`detail-heading`/`detail-header-actions`/`detail-footer`，不再复用 modal 语义）；Escape 监听保留在内容组件里。新增薄容器 `TaskDetailHost.tsx`：按形态渲染 `<aside class="detail-pane" role="dialog">`（无遮罩、无 `aria-modal`，不阻塞列表）或 `<div class="detail-fullscreen" role="dialog" aria-modal="true">`（fixed 覆盖视口 + 左上返回按钮 + body 滚动锁）；Workspace 只负责在 `selectedTask.deleted === 0` 时挂载它。
  - **断点**：单断点 850px。`web/src/lib/detailMode.ts` 导出 `DETAIL_BREAKPOINT_PX` 与纯函数 `detailModeForWidth`（4 个 vitest 用例：850/849/0/负数）；`hooks/useDetailMode.ts` 用 `matchMedia('(min-width: 850px)')` + change 监听。JS 判定而非 CSS media query 独自决定容器结构，因为 history 与滚动锁行为必须跟同一判定源走。侧栏抽屉的 720px 断点未动。
  - **history 时序（仅全屏形态）**：打开时 `pushState({ tadaDetail: taskId }, '')`；popstate 里若条目失去标记 → 关闭详情（不再 back）；X / Esc / 删除主动关闭 → 先立 closingRef 再 `history.back()`，随后到达的 popstate 被标记吞掉，防循环。详情内切换任务（子任务 ↔ 父任务）用 `replaceState` 换标记而不是 back()+pushState()——back 是异步的，紧接着 push 会叠在旧条目上、popstate 时序不可控；replaceState 保证一次详情会话只占一条 history，返回一次即关闭。跨断点切换退掉 / 重建条目；卸载兜底（如远端同步删掉正在查看的任务）也退条目，避免返回键多按一次。面板形态完全不碰 history。防御分支：popstate 时条目仍带标记（前进回到详情条目）不自动重开；面板形态或无详情时 popstate 一律不理会。
  - **焦点策略**：任务行 `<li>` 加 `data-task-id`；关闭详情（Esc / 按钮 / popstate）统一把焦点还给来源行的标题 span（`querySelector` → `.task-title` → focus），行已不在（任务被删、被过滤、行内重命名中）就忽略。
  - **选中高亮**：`TaskRow` 加 `selected` prop（`.task-row.is-selected` 用 `--active-bg`，150ms background 过渡继承自行上已有的 transition）；`selectedTaskId` 从 Workspace 机械透传到六个视图（List / Today / Planned / Important / All / Completed / Search）再到 TaskRow / SortableTaskRow，未引入全局状态或 context。
  - **dnd 与滚动位置**：面板态无遮罩元素，列表的 dnd-kit 拖拽照常可达；全屏态详情盖住列表，拖拽不可达（符合预期）。滚动位置保持的依据：列表视图始终挂载在 `.content` 里（全屏详情是叠加的 fixed 容器，不是替换渲染），Dexie live 查询不因开关详情而重置，滚动位置与 dnd 状态自然保留。
  - **样式**：`styles.css` 新增 `.detail-pane`（sticky 360px 右栏、左边框、150ms fade-in）与 `.detail-fullscreen`（fixed inset:0、z-50、关闭条、safe-area 底距）；移除已无消费者的 `.modal-backdrop`/`.modal`/`.modal-header`/`.modal-title`/`.modal-header-actions`/`.modal-footer` 与移动端 `.modal` 覆盖、`rise-in` keyframes。Fluent 主题补 `.task-row.is-selected` 覆盖（压过卡片底色的更高特异性规则）并清掉死的 `.modal` 圆角规则；classic 靠 token 直接成立，未改。
  - **验证**：`npm run typecheck / test / build` 全 exit 0（shared 25 / relay 85 / web 191 用例，含 detailMode 新增 4 个）；build 后 `web/dist/sw.js` 预缓存 23 条、含本次构建的 index 资源，runtime 路由（NavigationRoute denylist `/api/`、manifest NetworkFirst、branding CacheFirst、`/api/` NetworkOnly）无变化——本次未改 manifest / SW，无静默失效。
  - **待真机 / 手工**：面板态列表拖拽共存、移动端返回键、iOS 主屏 PWA 返回手势未在真实设备验证，条目已追加到 `docs/HARDENING.md` 真机验收清单 #7 / #8 / #9；对应本卡「手工验证」子任务保持未勾选。

### 2026-11-29（独立审查修复）

- 独立审查发现 1 个 P1 + 2 个 P2（BUG-2 / BUG-3 / BUG-4，均已在同日修复并复跑三条验证）：
  - **BUG-2（P1）StrictMode 下 history 时序失真**：原实现卸载兜底是独立空依赖 effect，cleanup 同步 `history.back()`；`main.tsx` 用了 `<StrictMode>`，首挂 effect 双调用（effect → 模拟卸载 cleanup → effect 重跑）会让刚 push 的条目被真实退掉，重跑后又走「沿用」分支把 `pushedRef` 置 true——组件状态与实际 history 失真。修法：两个 effect 合并为一个（deps `[fullscreen, task.id]`，卸载兜底改为全屏分支返回的 cleanup）；新增 `backTimerRef`，退条目统一走 `scheduleBack()`（setTimeout 0 异步执行，给重跑留取消窗口）；effect body 第一步 `cancelScheduledBack()`（clearTimeout、恢复 `pushedRef=true`、`closingRef=false`）；面板分支与 `requestClose` 保持同步 back（deps 变化路径 StrictMode 不模拟、用户事件无双调用）；沿用分支收紧为 `state.tadaDetail === task.id && pushedRef.current`，且全屏所有出口都挂 cleanup。
  - **BUG-3（P2）popstate 异标记**：守卫从「标记存在即忽略」改为「标记等于当前任务 id 才忽略」（`state?.tadaDetail === liveRef.current.taskId`）。
  - **BUG-4（P2）滚动链**：`.detail-body` 加 `overscroll-behavior: contain`，iOS Safari 上全屏详情滚到尽头不再把底下列表滚走（`.detail-fullscreen` 本体不滚动，无需处理）。
  - **时序自检（逐场景推演，均通过）**：
    - StrictMode 挂载：push → 模拟卸载 cleanup 调度 back（timer 入队）→ 重跑 body 首步取消并恢复标记 → 沿用分支不再 push。一条条目、零遍历。
    - 真实卸载：cleanup 调度 → 无重跑 → timer 触发 back → 条目退掉，popstate 时监听器已移除。
    - Esc / 按钮关闭：同步 back → 卸载 cleanup 见 `pushedRef=false` 不双退；popstate 被标记吞掉。
    - 跨断点 全屏→面板：cleanup 调度 → body 首步取消恢复 `pushedRef=true` → 面板分支同步 back。恰好一次退条目。
    - 跨断点 面板→全屏：面板 run 无 cleanup → 全屏 body 直接 pushState 新条目。
    - 详情内切换任务 A→B：cleanup 调度的 back 被 body 首步取消（合并 effect 后新出现的路径，取消逻辑正确覆盖）→ replaceState 换标记，无遍历无叠加。
    - popstate 异标记（A 开→关→前进→开 B→返回）：A 标记 ≠ 当前 B → 正确关闭 B，不多按一次。
  - 复跑 `npm run typecheck / test / build` 全 exit 0；TC-002 的 Result 已补「dev:web 依赖 StrictMode 行为，真机验证前建议同时用生产构建复核返回键」。

## Bugs

| ID | Severity | Description | Status | Resolution |
|---|---|---|---|---|
| BUG-2 | P1 | `TaskDetailHost` 卸载兜底是独立空依赖 effect，cleanup 里同步 `history.back()`：StrictMode 首挂 effect 双调用（effect → 模拟卸载 cleanup → 重跑）会把刚 push 的条目真实退掉，重跑后又走「沿用」分支置 `pushedRef=true`——状态与实际 history 失真，dev 里返回键关不掉详情、Esc 关闭还可能误退应用；TC-002 / HARDENING #8/#9 的 dev:web 手工验证会假阴性 | Fixed | 合并「history 维护」与「卸载兜底」为一个 effect（deps `[fullscreen, task.id]`，卸载兜底 = 全屏分支返回的 cleanup）；退条目统一走 `scheduleBack()`（setTimeout 0 异步），effect body 第一步取消未执行的 back 并恢复 `pushedRef`/`closingRef`；面板分支与 `requestClose` 保持同步 back（deps 变化路径 StrictMode 不模拟、用户事件无双调用）。时序自检见 Development Log 2026-11-29「独立审查」 |
| BUG-3 | P2 | popstate 守卫 `if (state?.tadaDetail) return` 只判标记存在：「打开 A → 返回关闭 → 前进 → 打开 B → 按返回」落在带 A 标记的条目上不关 B，要多按一次 | Fixed | 守卫改为与当前任务比对：`state?.tadaDetail === liveRef.current.taskId`；注释同步更新 |
| BUG-4 | P2 | 全屏详情在 iOS Safari 上 body overflow hidden 挡不住滚动链：`.detail-body` 滚到尽头会把底下列表滚走 | Fixed | `.detail-body` 加 `overscroll-behavior: contain`（`.detail-fullscreen` 本体不滚动，无需处理） |

## Verification

- Related files: `web/src/ui/Workspace.tsx`、`web/src/ui/TaskDetail.tsx`、`web/src/ui/TaskDetailHost.tsx`、`web/src/hooks/useDetailMode.ts`、`web/src/lib/detailMode.ts`、`web/src/lib/detailMode.test.ts`、`web/src/ui/TaskRow.tsx`、`web/src/ui/SortableTaskRow.tsx`、`web/src/ui/icons.tsx`、六个视图（List/Today/Planned/Important/All/Completed/Search）、`web/src/styles.css`、`web/src/themes/fluent.css`、`docs/HARDENING.md`
- How to run/verify: `npm run typecheck && npm run test && npm run build`；`npm run dev:web` 缩放窗口验证两形态；真机核 iOS 主屏 + 返回手势（清单见 `docs/HARDENING.md` #7–#9）
- Results: 2026-11-29 三条验证全部 exit 0（shared 25 / relay 85 / web 191 用例通过，其中 `detailMode.test.ts` 新增 4 个）；build 成功，`web/dist/sw.js` 预缓存 23 条并包含本次构建的 index JS/CSS，runtime 路由与 PWA 身份未变。浏览器交互（分形态切换、拖拽共存、返回键）与真机项待手工验证，见 TC-001/TC-002 Result 与 HARDENING 清单。
