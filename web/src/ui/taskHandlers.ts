import type { TadaDb, TaskRow } from '../db/schema';
import type { SubtaskSummary } from '../hooks/useSubtaskCounts';
import type { AppActions } from '../state/actions';
import { requestConfirm } from '../lib/confirm';
import { t } from '../lib/i18n';
import { confirmDelete } from '../lib/prefs';
import { copyTaskMarkdown } from '../lib/taskMarkdown';
import { playCompletionSound } from '../lib/sounds';
import { subtasksOf } from '../db/repo';

export interface TaskHandlers {
  onToggle(task: TaskRow): void;
  onOpen(task: TaskRow): void;
  onRename(task: TaskRow, title: string): void;
  onMove(task: TaskRow, listId: string): void;
  onDelete(task: TaskRow): void;
  onToggleStar(task: TaskRow): void;
  /** 加入 / 移出我的一天（仅顶层任务）；目标态由调用方按渲染时的「今天」算好传入 */
  onToggleMyDay(task: TaskRow, added: boolean): void;
  /** 快捷设置截止日期（右键菜单：今天 / 明天到期） */
  onSetDue(task: TaskRow, dueAt: string): void;
  /** 复制任务（含子任务）到另一个列表 */
  onCopy(task: TaskRow, listId: string): void;
  /** 复制任务信息（标题 / 备注 / 子任务清单）为 Markdown 到剪贴板 */
  onCopyMarkdown(task: TaskRow): void;
  /** 根据此任务创建新列表：以任务标题命名，创建成功后把任务移进去 */
  onCreateList(task: TaskRow): void;
}

/**
 * 完成任务前需要确认的未完成子任务数。
 * 0 表示没有子任务（或本来就是在取消完成），可以直接执行。
 */
export function pendingSubtasks(
  task: Pick<TaskRow, 'done'>,
  summary: SubtaskSummary | undefined,
): number {
  if (task.done === 1 || !summary) return 0;
  return Math.max(0, summary.total - summary.done);
}

/**
 * 有未完成子任务时先让用户确认再级联完成。
 * 取消（结算为 false）时整次完成操作都不执行，父任务保持未完成。
 */
export async function confirmPendingSubtasks(
  task: Pick<TaskRow, 'done'>,
  summary: SubtaskSummary | undefined,
): Promise<boolean> {
  const remaining = pendingSubtasks(task, summary);
  if (remaining === 0) return true;
  return requestConfirm({
    title: t('confirm.completeTitle'),
    message: t('detail.cascadeConfirm', { count: remaining }),
    confirmLabel: t('confirm.completeAll'),
    cancelLabel: t('common.cancel'),
    tone: 'default',
  });
}

export function makeTaskHandlers(
  actions: AppActions,
  db: TadaDb,
  onOpen: (task: TaskRow) => void,
  getSubtaskSummary?: (taskId: string) => SubtaskSummary | undefined,
): TaskHandlers {
  return {
    onToggle: (task) => {
      void (async () => {
        // 有未完成子任务时先确认，取消则整次完成操作都不执行
        if (!(await confirmPendingSubtasks(task, getSubtaskSummary?.(task.id)))) return;
        // 提示音在写库前响（勾选本身就是反馈）；转未完成不响
        if (task.done === 0) playCompletionSound();
        void actions.setTaskDone(task.id, task.done === 0);
      })();
    },
    onOpen,
    onRename: (task, title) => {
      const value = title.trim();
      if (!value || value === task.title) return;
      void actions.updateTask(task.id, { title: value });
    },
    onMove: (task, listId) => {
      void actions.moveTask(task.id, listId);
    },
    onDelete: (task) => {
      void confirmDelete(
        t('task.deleteConfirm', { title: task.title }),
        t('confirm.deleteTitle'),
      ).then((confirmed) => {
        if (confirmed) void actions.deleteTask(task.id);
      });
    },
    onToggleStar: (task) => {
      // 子任务不出星标（跟随父任务）；按钮层已隐藏，这里防御性再拦一道
      if (task.parentId !== null) return;
      void actions.setTaskStarred(task.id, task.starred !== 1);
    },
    onToggleMyDay: (task, added) => {
      // 子任务不出现在我的一天（聚合视图只看顶层任务）；按钮层已隐藏，这里防御性再拦一道。
      // 方向由调用方按渲染态算好传入：点击动作若现场取「今天」，跨午夜后有最长一个
      // useToday tick（60s）的窗口会与菜单文案的方向相反。
      if (task.parentId !== null) return;
      void actions.setTaskMyDay(task.id, added);
    },
    onSetDue: (task, dueAt) => {
      void actions.updateTask(task.id, { dueAt });
    },
    onCopy: (task, listId) => {
      void actions.copyTask(task.id, listId);
    },
    onCopyMarkdown: (task) => {
      // 子任务清单点击时才现查（行上没有子任务数据），subtasksOf 已按 orderKey
      // 排序并滤掉墓碑；写入失败（非安全上下文等）静默返回 false，无 UI 反馈
      void (async () => {
        const subtasks = task.parentId === null ? await subtasksOf(db, task.id) : [];
        await copyTaskMarkdown(task, subtasks);
      })();
    },
    onCreateList: (task) => {
      // 新列表以任务标题命名；创建成功后把任务移进去（子任务跟随父任务）。
      // 不切换视图：动作完成后当前视图里任务消失本身就是反馈。
      const title = task.title.trim();
      if (!title) return;
      void actions.createList(title).then((listId) => {
        if (listId) void actions.moveTask(task.id, listId);
      });
    },
  };
}
