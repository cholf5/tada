import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type SyntheticEvent,
} from 'react';
import type { DraggableAttributes, DraggableSyntheticListeners } from '@dnd-kit/core';
import { LIMITS } from '@tada/shared';
import type { ListRow, TaskRow as Row } from '../db/schema';
import { useI18n } from '../hooks/useI18n';
import { useToday } from '../hooks/useToday';
import type { SubtaskCounts } from '../hooks/useSubtaskCounts';
import { formatDue, isOverdue } from '../lib/dates';
import { getContextMenuEnabled } from '../lib/prefs';
import { ContextMenu, useContextMenu, type MenuNode } from './ContextMenu';
import { Icon } from './icons';
import { buildTaskMenuItems } from './menuItems';
import { TaskTitleText, handleTitleButtonKeyDown } from './TaskTitleText';
import type { TaskHandlers } from './taskHandlers';

export interface TaskDragHandleProps {
  attributes: DraggableAttributes;
  listeners: DraggableSyntheticListeners;
}

export interface TaskRowProps {
  task: Row;
  lists: ListRow[];
  listName?: string;
  showList?: boolean;
  /** 搜索命中的子任务：显示所属父任务，补上脱离父任务后缺失的上下文 */
  parentName?: string;
  /** 父任务 → 子任务进度映射，用于在任务行显示 `2/5` */
  subtaskCounts?: SubtaskCounts;
  /** 是否参与拖拽排序（只有未完成列表在主视图里可以拖） */
  draggable?: boolean;
  dragging?: boolean;
  /** 详情面板正开着本行：高亮选中态 */
  selected?: boolean;
  /** 刚进入当前列表：挂载时播一次下滑动画（离开列表不加动画） */
  entering?: boolean;
  /** dnd-kit 的 listeners / attributes，挂在拖拽手柄上 */
  dragHandleProps?: TaskDragHandleProps;
  /** 桌面端也可以直接按住行主体拖拽（沿用旧版整行拖拽的手感） */
  onRowPointerDown?: (event: SyntheticEvent) => void;
  /** 排序容器需要拿到根节点 */
  rowRef?: (node: HTMLLIElement | null) => void;
  style?: CSSProperties;
  /** 星标切换（仅顶层任务显示按钮；不传就不渲染，子任务不出星标） */
  onToggleStar?: (task: Row) => void;
  /** 我的一天切换（菜单项；仅未完成顶层任务显示，不传就不渲染；方向由本行按渲染态算好） */
  onToggleMyDay?: (task: Row, added: boolean) => void;
  /** 右键 /「⋯」菜单的扩展动作（快捷截止日期 / 复制 / 根据任务建列表）；不传则相应条目不出现 */
  menuHandlers?: TaskHandlers;
  onToggle: (task: Row) => void;
  onOpen: (task: Row) => void;
  onRename: (task: Row, title: string) => void;
  onMove: (task: Row, listId: string) => void;
  onDelete: (task: Row) => void;
}

export function TaskRow({
  task,
  lists,
  listName,
  showList = false,
  parentName,
  subtaskCounts,
  draggable = false,
  dragging = false,
  selected = false,
  entering = false,
  dragHandleProps,
  onRowPointerDown,
  rowRef,
  style,
  onToggleStar,
  onToggleMyDay,
  menuHandlers,
  onToggle,
  onOpen,
  onRename,
  onMove,
  onDelete,
}: TaskRowProps) {
  const { t, lang } = useI18n();
  const menu = useContextMenu();
  const moreBtnRef = useRef<HTMLButtonElement | null>(null);
  const [editingTitle, setEditingTitle] = useState(false);
  const [draftTitle, setDraftTitle] = useState(task.title);
  const cancelTitleRef = useRef(false);
  const finishTitleRef = useRef(false);
  /** 重命名失焦收尾的那一下点击不要再顺带打开详情 */
  const suppressOpenRef = useRef(false);
  const rootRef = useRef<HTMLLIElement | null>(null);
  const today = useToday();

  // 外部同步更新标题时，如果用户没在编辑就同步草稿
  useEffect(() => {
    if (!editingTitle) setDraftTitle(task.title);
  }, [task.title, editingTitle]);

  const finishTitle = (save: boolean) => {
    if (!editingTitle || finishTitleRef.current) return;
    finishTitleRef.current = true;
    setEditingTitle(false);
    if (!save) {
      setDraftTitle(task.title);
      return;
    }
    const value = draftTitle.trim();
    if (!value) {
      setDraftTitle(task.title);
      return;
    }
    if (value !== task.title) onRename(task, value);
  };

  const startTitleEdit = () => {
    cancelTitleRef.current = false;
    finishTitleRef.current = false;
    setDraftTitle(task.title);
    setEditingTitle(true);
  };

  const overdue = isOverdue(task.dueAt, today);
  const subtaskSummary = subtaskCounts?.get(task.id);
  const subtasksComplete =
    subtaskSummary !== undefined && subtaskSummary.done === subtaskSummary.total;

  // 「⋯」按钮与右键共用同一份菜单条目；重命名是行内编辑，「⋯」菜单需要它
  const menuItems: MenuNode[] = [
    { kind: 'item', icon: 'pencil', label: t('task.rename'), onSelect: startTitleEdit },
    ...buildTaskMenuItems(task, {
      t,
      today,
      lists,
      onToggleDone: () => onToggle(task),
      onToggleStar: onToggleStar ? () => onToggleStar(task) : undefined,
      onToggleMyDay: onToggleMyDay ? (added) => onToggleMyDay(task, added) : undefined,
      onSetDue: menuHandlers ? (dueAt) => menuHandlers.onSetDue(task, dueAt) : undefined,
      onCreateList: menuHandlers ? () => menuHandlers.onCreateList(task) : undefined,
      onMove: (listId) => onMove(task, listId),
      onCopy: menuHandlers ? (listId) => menuHandlers.onCopy(task, listId) : undefined,
      onCopyMarkdown: menuHandlers ? () => menuHandlers.onCopyMarkdown(task) : undefined,
      onDelete: () => onDelete(task),
    }),
  ];

  const setRootRef = (node: HTMLLIElement | null) => {
    rootRef.current = node;
    rowRef?.(node);
  };

  return (
    <li
      ref={setRootRef}
      style={style}
      // 右键菜单：整个行都可右键（拖拽手柄、标题、meta 区都算）
      onContextMenu={(event) => {
        if (!getContextMenuEnabled()) return;
        event.preventDefault();
        menu.openAt({ x: event.clientX, y: event.clientY });
      }}
      // data-task-id：关闭详情后把焦点还给来源行（TaskDetailHost 用）
      data-task-id={task.id}
      className={`task-row${task.done === 1 ? ' is-done' : ''}${dragging ? ' is-dragging' : ''}${
        selected ? ' is-selected' : ''
      }${entering ? ' is-entering' : ''}`}
    >
      {draggable ? (
        <button
          type="button"
          className="drag-handle"
          title={t('task.drag')}
          aria-label={t('task.drag')}
          {...dragHandleProps?.attributes}
          {...dragHandleProps?.listeners}
        >
          <Icon name="grip" size={16} />
        </button>
      ) : null}

      <label className="checkbox">
        <input
          type="checkbox"
          checked={task.done === 1}
          onChange={() => onToggle(task)}
          aria-label={task.done === 1 ? t('task.markUndone') : t('task.markDone')}
        />
        <span className="checkmark" aria-hidden="true">
          <Icon name="check" size={12} />
        </span>
      </label>

      <div
        className="task-body"
        onPointerDown={onRowPointerDown}
        // 整块正文都可点击打开详情：标题、下面的 meta（子任务进度 / 截止 / 备注图标）都算。
        // 重命名输入框渲染期间不响应；标题内的链接由 TaskTitleText 自行拦截冒泡。
        onClick={() => {
          if (editingTitle || suppressOpenRef.current) return;
          onOpen(task);
        }}
      >
        {editingTitle ? (
          <input
            className="task-title-input"
            value={draftTitle}
            autoFocus
            maxLength={LIMITS.taskTitle}
            aria-label={t('task.titleLabel')}
            onChange={(event) => setDraftTitle(event.target.value)}
            onPointerDown={(event) => event.stopPropagation()}
            onBlur={() => {
              if (cancelTitleRef.current) {
                cancelTitleRef.current = false;
                return;
              }
              finishTitle(true);
              // blur 由点击正文其它位置触发时，紧随其后的 click 只负责收尾，不再打开详情
              suppressOpenRef.current = true;
              setTimeout(() => {
                suppressOpenRef.current = false;
              }, 0);
            }}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.preventDefault();
                finishTitle(true);
              } else if (event.key === 'Escape') {
                event.preventDefault();
                cancelTitleRef.current = true;
                finishTitleRef.current = true;
                setDraftTitle(task.title);
                setEditingTitle(false);
              }
            }}
          />
        ) : (
          // 标题容器不能用 button：HTML 内容模型禁止 button 里再嵌 <a>（交互元素不能嵌套）。
          // 改用 span + role="button" 保住键盘可达性，点击由外层 .task-body 统一处理。
          <span
            role="button"
            tabIndex={0}
            className="task-title"
            onKeyDown={(event) => handleTitleButtonKeyDown(event, () => onOpen(task))}
          >
            <TaskTitleText title={task.title} />
          </span>
        )}
        <div className="task-meta">
          {parentName ? (
            <span className="parent-tag" title={t('task.parentTooltip', { name: parentName })}>
              ↳ {parentName}
            </span>
          ) : null}
          {showList && listName ? <span className="list-tag">{listName}</span> : null}
          {subtaskSummary && subtaskSummary.total > 0 ? (
            <span
              className={`subtask-chip${subtasksComplete ? ' is-complete' : ''}`}
              title={t('task.subtaskProgress', {
                done: subtaskSummary.done,
                total: subtaskSummary.total,
              })}
            >
              <Icon name="list" size={12} />
              {subtaskSummary.done}/{subtaskSummary.total}
            </span>
          ) : null}
          {task.dueAt ? (
            <span className={`due-chip${overdue ? ' is-overdue' : ''}`}>
              <Icon name="calendar" size={12} />
              {formatDue(task.dueAt, today, lang)}
            </span>
          ) : null}
          {task.notes ? (
            <span className="note-mark" title={task.notes}>
              <Icon name="note" size={13} />
            </span>
          ) : null}
        </div>
      </div>

      <div className="task-actions">
        {/* 星标只给顶层任务：搜索结果会用 TaskRow 渲染子任务，那里必须隐藏 */}
        {onToggleStar && task.parentId === null ? (
          <button
            type="button"
            className={`icon-btn small star-btn${task.starred === 1 ? ' is-starred' : ''}`}
            aria-label={task.starred === 1 ? t('task.unstar') : t('task.star')}
            aria-pressed={task.starred === 1}
            onClick={() => onToggleStar(task)}
          >
            <Icon name="star" size={16} />
          </button>
        ) : null}
        <button
          ref={moreBtnRef}
          type="button"
          className="icon-btn small"
          aria-label={t('task.more')}
          aria-haspopup="menu"
          aria-expanded={menu.isOpen}
          onClick={() => {
            if (!moreBtnRef.current) return;
            // 开关语义：菜单开着时再点同一按钮关闭（pointerdown 命中触发元素不会先外点关闭）
            if (menu.isOpen) {
              menu.close();
              return;
            }
            menu.openAt({
              anchor: moreBtnRef.current.getBoundingClientRect(),
              trigger: moreBtnRef.current,
            });
          }}
        >
          <Icon name="more" size={18} />
        </button>

        {menu.position ? (
          <ContextMenu position={menu.position} items={menuItems} onClose={menu.close} />
        ) : null}
      </div>
    </li>
  );
}
