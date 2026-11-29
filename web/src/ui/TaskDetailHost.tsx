import { useCallback, useEffect, useRef } from 'react';
import type { ListRow, TaskRow, TadaDb } from '../db/schema';
import { useI18n } from '../hooks/useI18n';
import { useDetailMode } from '../hooks/useDetailMode';
import type { SubtaskCounts } from '../hooks/useSubtaskCounts';
import type { AppActions } from '../state/actions';
import { Icon } from './icons';
import { TaskDetail } from './TaskDetail';

/** 关闭详情后把焦点还给来源任务行的标题；行已不在（任务被删、被过滤）就忽略 */
function restoreFocusToTaskRow(taskId: string | null) {
  if (!taskId) return;
  // 任务 id 是 UUID，属性选择器无需转义；标题是 span role="button"（可聚焦），
  // 该行正在行内重命名时它不存在，同样忽略
  const row = document.querySelector<HTMLElement>(`[data-task-id='${taskId}']`);
  row?.querySelector<HTMLElement>('.task-title')?.focus();
}

/**
 * 任务详情的容器层：按视口形态二选一，内容都来自同一个 TaskDetail 组件。
 *
 * - 面板形态（≥850px）：`aside.detail-pane`，无遮罩、不阻塞列表，完全不碰
 *   history；无选中时 Workspace 不渲染本组件，右栏不存在。
 * - 全屏形态（<850px）：`div.detail-fullscreen`，fixed 覆盖视口并压住 body 滚动；
 *   列表保持挂载在下面，滚动位置与 dnd 状态自然保留。接一条 history：
 *   打开时 pushState，按返回关闭，否则 PWA 里按返回会直接退出应用。
 *
 * history 时序（防御性）：
 * - `history.back()` 是异步的——主动关闭（按钮 / Esc / 删除）先立 closingRef
 *   再 back，随后到达的 popstate 看到标记就吞掉，不会把这次回退误判成
 *   「用户按返回」而重复 setState。
 * - 详情内切换任务（子任务 ↔ 父任务）用 replaceState 换标记，不做
 *   back()+pushState()：back 尚未完成时 push 会叠在旧条目上，popstate 时序
 *   不可控；replaceState 保证一次详情会话只占一条 history，返回一次即关闭。
 * - 跨断点切换（面板 ↔ 全屏）时退掉 / 重建条目：面板形态不占 history，
 *   回到面板必须把推入的条目 pop 掉，否则下一次返回会多退一格。
 * - StrictMode 双调用（dev：effect → 模拟卸载 cleanup → effect 重跑）：卸载
 *   兜底放在 effect 的 cleanup 里且退条目走 `scheduleBack()`（setTimeout 0
 *   异步执行）——模拟卸载调度的 back 落在重跑之前，effect body 第一步取消它并
 *   恢复 pushedRef / closingRef，一条 history 条目零遍历。真实卸载没有重跑，
 *   timer 照常触发 back。requestClose 走同步 back（用户事件路径无双调用）。
 * - popstate 时条目仍带着**当前任务**的标记（前进回到同一条详情条目等）不自动
 *   重开详情；面板形态或无详情时 popstate 一律不理会。
 */
export function TaskDetailHost({
  db,
  task,
  lists,
  actions,
  subtaskCounts,
  onOpenTask,
  onClosed,
}: {
  db: TadaDb;
  task: TaskRow;
  lists: ListRow[];
  actions: AppActions;
  subtaskCounts?: SubtaskCounts;
  /** 在父任务 / 子任务之间切换详情 */
  onOpenTask: (id: string) => void;
  /** 关闭详情（清掉 Workspace 里的选中态） */
  onClosed: () => void;
}) {
  const { t } = useI18n();
  const mode = useDetailMode();
  const fullscreen = mode === 'fullscreen';

  // 当前详情是否已推入 history 条目（仅全屏形态为 true）
  const pushedRef = useRef(false);
  // 主动关闭触发的 back 会让 popstate 再走一圈：该标记防循环，见上方时序说明
  const closingRef = useRef(false);
  // scheduleBack 尚未真正执行的 back 的 timer；effect body 第一件事是取消它
  const backTimerRef = useRef<number | null>(null);

  // 异步退条目：置标记后延到下一个宏任务执行，给 StrictMode 的 effect 重跑
  // 留出取消窗口（同步 back 一旦入队就无法撤回）
  const scheduleBack = useCallback(() => {
    pushedRef.current = false;
    closingRef.current = true;
    backTimerRef.current = window.setTimeout(() => {
      backTimerRef.current = null;
      window.history.back();
    }, 0);
  }, []);

  // 取消尚未真正执行的 back：条目其实没退，恢复 pushed / closing 标记
  const cancelScheduledBack = useCallback(() => {
    if (backTimerRef.current === null) return;
    window.clearTimeout(backTimerRef.current);
    backTimerRef.current = null;
    pushedRef.current = true;
    closingRef.current = false;
  }, []);

  // popstate 是异步回调：经 ref 读最新形态与任务 id，避免闭包拿到旧值
  const liveRef = useRef({ fullscreen, taskId: task.id });
  useEffect(() => {
    liveRef.current = { fullscreen, taskId: task.id };
  });

  // 形态 / 任务变化时维护 history 条目（仅全屏形态占用）；卸载兜底是全屏分支
  // 的 cleanup——StrictMode 的模拟卸载也会走它，靠 body 开头的取消逻辑自愈
  useEffect(() => {
    cancelScheduledBack();

    if (!fullscreen) {
      // 面板形态不占 history：刚才是全屏（跨断点切换）就退掉条目。
      // deps 变化路径 StrictMode 不模拟，保持同步即可
      if (pushedRef.current) {
        pushedRef.current = false;
        closingRef.current = true;
        window.history.back();
      }
      return;
    }

    if (!(window.history.state?.tadaDetail === task.id && pushedRef.current)) {
      if (pushedRef.current) {
        // 详情内切换任务：换条目标记，不新增
        window.history.replaceState({ tadaDetail: task.id }, '');
      } else {
        window.history.pushState({ tadaDetail: task.id }, '');
        pushedRef.current = true;
      }
    }
    // 全屏期间始终挂 cleanup：真实卸载（含远端同步删掉正在查看的任务）时
    // 退掉条目，避免返回键多按一次才离开页面
    return () => {
      if (pushedRef.current) scheduleBack();
    };
  }, [cancelScheduledBack, fullscreen, scheduleBack, task.id]);

  useEffect(() => {
    const onPopState = () => {
      if (closingRef.current) {
        // 主动关闭触发的 back：吞掉这次 popstate，标记一次性
        closingRef.current = false;
        return;
      }
      const { fullscreen: isFullscreen, taskId } = liveRef.current;
      if (!isFullscreen || !taskId) return;
      // 条目仍带着当前任务的标记（前进回到同一条详情条目等）：不自动重开。
      // 与当前任务比对而不是只判存在：否则「打开 A → 返回关闭 → 前进 → 打开 B
      // → 按返回」会落在带 A 标记的条目上不关 B，要多按一次
      if (window.history.state?.tadaDetail === liveRef.current.taskId) return;
      // 用户按返回：浏览器已经退了条目，这里只需关闭详情，不能再 back
      pushedRef.current = false;
      onClosed();
      restoreFocusToTaskRow(taskId);
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [onClosed]);

  // 全屏时锁住 body 滚动，详情内容自己滚；关闭或切回面板时恢复
  useEffect(() => {
    if (!fullscreen) return;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = '';
    };
  }, [fullscreen]);

  // 关闭入口（X 按钮 / Esc / 删除确认）统一走这里：还焦点 + 退 history 条目。
  // 用户事件路径没有 StrictMode 双调用，保持同步 back
  const requestClose = useCallback(() => {
    onClosed();
    restoreFocusToTaskRow(task.id);
    if (pushedRef.current) {
      pushedRef.current = false;
      closingRef.current = true;
      window.history.back();
    }
  }, [onClosed, task.id]);

  const content = (
    <TaskDetail
      key={task.id}
      db={db}
      task={task}
      lists={lists}
      actions={actions}
      subtaskCounts={subtaskCounts}
      onOpenTask={onOpenTask}
      onClose={requestClose}
    />
  );

  if (fullscreen) {
    return (
      <div
        className="detail-fullscreen"
        role="dialog"
        aria-modal="true"
        aria-label={t('detail.dialogLabel')}
      >
        {/* 全屏形态的明确关闭入口：左上返回式按钮 */}
        <header className="detail-fullscreen-bar">
          <button
            type="button"
            className="icon-btn detail-back"
            aria-label={t('common.close')}
            onClick={requestClose}
          >
            <Icon name="back" size={20} />
          </button>
        </header>
        {content}
      </div>
    );
  }

  // 面板形态：无遮罩、无 aria-modal，不阻塞列表；列表拖拽照常可用
  return (
    <aside className="detail-pane" role="dialog" aria-label={t('detail.dialogLabel')}>
      {content}
    </aside>
  );
}
