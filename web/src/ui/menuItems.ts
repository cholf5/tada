import type { GroupRow, ListRow, TaskRow } from '../db/schema';
import type { MenuNode } from './ContextMenu';
import { listColor } from '../lib/colors';
import { shiftIsoDate } from '../lib/dates';
import type { MessageKey, MessageVars } from '../lib/i18n';
import { listDisplayName } from '../lib/listName';

/**
 * 右键菜单 /「⋯」菜单的条目构建器：纯函数，输入数据 + 回调，产出 MenuNode[]。
 *
 * 约定：构建器不做确认对话框——危险动作的 confirm 一律放在回调里
 * （与 makeTaskHandlers / 侧栏垃圾桶按钮的既有做法一致），避免双重点击确认。
 * 回调缺省（undefined）时对应条目不渲染，沿用各视图按能力装配的逻辑。
 */

type Translate = (key: MessageKey, vars?: MessageVars) => string;

/* ---------------- 分组 ---------------- */

export interface GroupMenuContext {
  t: Translate;
  isFirst: boolean;
  isLast: boolean;
  onRename: () => void;
  onMove: (direction: 'up' | 'down') => void;
  /** 取消分组（= 现有 deleteGroup：组内列表全部回到未分组）；确认在回调里做 */
  onUngroup: () => void;
}

export function buildGroupMenuItems(group: GroupRow, ctx: GroupMenuContext): MenuNode[] {
  const { t } = ctx;
  return [
    { kind: 'item', icon: 'pencil', label: t('group.rename'), onSelect: ctx.onRename },
    {
      kind: 'item',
      icon: 'arrowUp',
      label: t('common.moveUp'),
      disabled: ctx.isFirst,
      onSelect: () => ctx.onMove('up'),
    },
    {
      kind: 'item',
      icon: 'arrowDown',
      label: t('common.moveDown'),
      disabled: ctx.isLast,
      onSelect: () => ctx.onMove('down'),
    },
    { kind: 'separator' },
    { kind: 'item', icon: 'folderX', danger: true, label: t('group.ungroup'), onSelect: ctx.onUngroup },
  ];
}

/* ---------------- 列表 ---------------- */

export interface ListMenuContext {
  t: Translate;
  isFirst: boolean;
  isLast: boolean;
  /** 可移动的目标区（未分组 + 各分组）；当前所在区由构建器按 list.groupId 排除 */
  zones: { id: string | null; name: string }[];
  onMoveToZone: (groupId: string | null) => void;
  onMove: (direction: 'up' | 'down') => void;
  onDuplicate: () => void;
  onPrint: () => void;
  onDelete: () => void;
}

export function buildListMenuItems(list: ListRow, ctx: ListMenuContext): MenuNode[] {
  const { t } = ctx;
  const targets = ctx.zones.filter((zone) => zone.id !== (list.groupId ?? null));
  const items: MenuNode[] = [];
  if (targets.length > 0) {
    items.push({
      kind: 'submenu',
      icon: 'list',
      label: t('list.moveTo'),
      items: targets.map((zone) => ({
        kind: 'item',
        label: zone.name,
        onSelect: () => ctx.onMoveToZone(zone.id),
      })),
    });
  }
  items.push(
    {
      kind: 'item',
      icon: 'arrowUp',
      label: t('common.moveUp'),
      disabled: ctx.isFirst,
      onSelect: () => ctx.onMove('up'),
    },
    {
      kind: 'item',
      icon: 'arrowDown',
      label: t('common.moveDown'),
      disabled: ctx.isLast,
      onSelect: () => ctx.onMove('down'),
    },
    { kind: 'item', icon: 'copy', label: t('list.duplicate'), onSelect: ctx.onDuplicate },
    { kind: 'item', icon: 'printer', label: t('list.print'), onSelect: ctx.onPrint },
    { kind: 'separator' },
    { kind: 'item', icon: 'trash', danger: true, label: t('list.delete'), onSelect: ctx.onDelete },
  );
  return items;
}

/* ---------------- 任务 ---------------- */

export interface TaskMenuContext {
  t: Translate;
  today: string;
  /** 全部列表（含当前与内置「任务」）；移动 / 复制目标排除当前列表，子任务没有目标 */
  lists: ListRow[];
  onRename?: () => void;
  onToggleDone?: () => void;
  onToggleStar?: () => void;
  /** 加入 / 移出我的一天；方向由回调按现场状态处理 */
  onToggleMyDay?: (added: boolean) => void;
  /** 快捷截止日期（仅顶层任务渲染条目） */
  onSetDue?: (dueAt: string) => void;
  onCreateList?: () => void;
  onMove?: (listId: string) => void;
  onCopy?: (listId: string) => void;
  /** 复制任务信息（标题 / 备注 / 子任务清单）为 Markdown 到剪贴板 */
  onCopyMarkdown?: () => void;
  onDelete?: () => void;
}

export function buildTaskMenuItems(task: TaskRow, ctx: TaskMenuContext): MenuNode[] {
  const { t, today } = ctx;
  const isTop = task.parentId === null;
  const items: MenuNode[] = [];

  // 重命名：右键菜单没有这条（示意图如此），「⋯」菜单需要，由 TaskRow 拼进去
  if (ctx.onToggleMyDay && isTop && task.done === 0) {
    const inMyDay = task.myDayAt === today;
    items.push({
      kind: 'item',
      icon: 'sunrise',
      label: inMyDay ? t('task.removeFromMyDay') : t('task.addToMyDay'),
      onSelect: () => ctx.onToggleMyDay!(!inMyDay),
    });
  }
  if (ctx.onToggleStar && isTop) {
    items.push({
      kind: 'item',
      icon: 'star',
      label: task.starred === 1 ? t('task.unstar') : t('task.star'),
      onSelect: () => ctx.onToggleStar!(),
    });
  }
  if (ctx.onToggleDone) {
    items.push({
      kind: 'item',
      icon: task.done === 1 ? 'circle' : 'circleCheck',
      label: task.done === 1 ? t('task.markUndone') : t('task.markDone'),
      onSelect: () => ctx.onToggleDone!(),
    });
  }

  // 快捷截止只给顶层任务：子任务没有独立的到期视图（今天 / 计划内只看顶层），
  // 给子任务设 dueAt 会变成 UI 里看不到的写入（只有搜索行的 chip 可见）
  if (ctx.onSetDue && isTop && task.done === 0) {
    items.push({ kind: 'separator' });
    items.push({
      kind: 'item',
      icon: 'calendarPlus',
      label: t('task.dueToday'),
      onSelect: () => ctx.onSetDue!(today),
    });
    items.push({
      kind: 'item',
      icon: 'calendarPlus',
      label: t('task.dueTomorrow'),
      onSelect: () => ctx.onSetDue!(shiftIsoDate(today, 1)),
    });
  }

  if (ctx.onCreateList && isTop) {
    items.push({
      kind: 'item',
      icon: 'listPlus',
      label: t('task.createList'),
      onSelect: () => ctx.onCreateList!(),
    });
  }

  // 子任务跟随父任务，不单独移动 / 复制（与既有 moveTargets 规则一致）
  const targets = isTop ? ctx.lists.filter((list) => list.id !== task.listId) : [];
  // 「复制为 Markdown」不依赖其他列表存在：只要有回调就进复制区，与复制到列表相邻
  if (targets.length > 0 || ctx.onCopyMarkdown) {
    items.push({ kind: 'separator' });
    if (targets.length > 0) {
      if (ctx.onMove) {
        items.push({
          kind: 'submenu',
          icon: 'list',
          label: t('task.moveTo'),
          items: targets.map((list) => ({
            kind: 'item',
            dot: listColor(list.color),
            label: listDisplayName(list, ctx.t),
            onSelect: () => ctx.onMove!(list.id),
          })),
        });
      }
      if (ctx.onCopy) {
        items.push({
          kind: 'submenu',
          icon: 'copy',
          label: t('task.copyTo'),
          items: targets.map((list) => ({
            kind: 'item',
            dot: listColor(list.color),
            label: listDisplayName(list, ctx.t),
            onSelect: () => ctx.onCopy!(list.id),
          })),
        });
      }
    }
    if (ctx.onCopyMarkdown) {
      items.push({
        kind: 'item',
        icon: 'clipboardCopy',
        label: t('task.copyMarkdown'),
        onSelect: ctx.onCopyMarkdown,
      });
    }
  }

  if (ctx.onDelete) {
    items.push({ kind: 'separator' });
    items.push({
      kind: 'item',
      icon: 'trash',
      danger: true,
      label: t('task.delete'),
      onSelect: ctx.onDelete,
    });
  }
  return items;
}

/* ---------------- 子任务 ---------------- */

export interface SubtaskMenuContext {
  t: Translate;
  onToggleDone?: () => void;
  /** 确认在回调里做（沿用详情面板既有确认文案） */
  onDelete?: () => void;
}

export function buildSubtaskMenuItems(subtask: TaskRow, ctx: SubtaskMenuContext): MenuNode[] {
  const { t } = ctx;
  const items: MenuNode[] = [];
  if (ctx.onToggleDone) {
    items.push({
      kind: 'item',
      icon: subtask.done === 1 ? 'circle' : 'circleCheck',
      label: subtask.done === 1 ? t('task.markUndone') : t('task.markDone'),
      onSelect: () => ctx.onToggleDone!(),
    });
  }
  if (ctx.onDelete) {
    if (items.length > 0) items.push({ kind: 'separator' });
    items.push({
      kind: 'item',
      icon: 'trash',
      danger: true,
      label: t('detail.deleteSubtask'),
      onSelect: ctx.onDelete,
    });
  }
  return items;
}
