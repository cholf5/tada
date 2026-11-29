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
import { listColor } from '../lib/colors';
import { formatDue, isOverdue } from '../lib/dates';
import { listDisplayName } from '../lib/listName';
import { Icon } from './icons';
import { TaskTitleText, handleTitleButtonKeyDown } from './TaskTitleText';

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
  dragHandleProps,
  onRowPointerDown,
  rowRef,
  style,
  onToggleStar,
  onToggleMyDay,
  onToggle,
  onOpen,
  onRename,
  onMove,
  onDelete,
}: TaskRowProps) {
  const { t, lang } = useI18n();
  const [menuOpen, setMenuOpen] = useState(false);
  const [editingTitle, setEditingTitle] = useState(false);
  const [draftTitle, setDraftTitle] = useState(task.title);
  const cancelTitleRef = useRef(false);
  const finishTitleRef = useRef(false);
  const rootRef = useRef<HTMLLIElement | null>(null);
  const today = useToday();

  // 外部同步更新标题时，如果用户没在编辑就同步草稿
  useEffect(() => {
    if (!editingTitle) setDraftTitle(task.title);
  }, [task.title, editingTitle]);

  useEffect(() => {
    if (!menuOpen) return;
    const handlePointerDown = (event: PointerEvent) => {
      const root = rootRef.current;
      if (root && event.target instanceof Node && !root.contains(event.target)) {
        setMenuOpen(false);
      }
    };
    document.addEventListener('pointerdown', handlePointerDown);
    return () => document.removeEventListener('pointerdown', handlePointerDown);
  }, [menuOpen]);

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

  const overdue = isOverdue(task.dueAt, today);
  // 我的一天成员判定 = myDayAt 等于今天；昨天的残留值不算「已加入」
  const inMyDay = task.myDayAt === today;
  // 子任务跟随父任务换列表，不提供单独移动入口
  const moveTargets =
    task.parentId === null ? lists.filter((list) => list.id !== task.listId) : [];
  const subtaskSummary = subtaskCounts?.get(task.id);
  const subtasksComplete =
    subtaskSummary !== undefined && subtaskSummary.done === subtaskSummary.total;

  const setRootRef = (node: HTMLLIElement | null) => {
    rootRef.current = node;
    rowRef?.(node);
  };

  return (
    <li
      ref={setRootRef}
      style={style}
      // data-task-id：关闭详情后把焦点还给来源行（TaskDetailHost 用）
      data-task-id={task.id}
      className={`task-row${task.done === 1 ? ' is-done' : ''}${dragging ? ' is-dragging' : ''}${
        selected ? ' is-selected' : ''
      }`}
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

      <div className="task-body" onPointerDown={onRowPointerDown}>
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
          // 改用 span + role="button" 保住点击与键盘可达性，样式由 .task-title 补齐。
          <span
            role="button"
            tabIndex={0}
            className="task-title"
            onClick={() => onOpen(task)}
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
          type="button"
          className="icon-btn small"
          aria-label={t('task.more')}
          aria-expanded={menuOpen}
          onClick={() => setMenuOpen((open) => !open)}
        >
          <Icon name="more" size={18} />
        </button>

        {menuOpen ? (
          <div className="task-menu" role="menu">
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setMenuOpen(false);
                cancelTitleRef.current = false;
                finishTitleRef.current = false;
                setDraftTitle(task.title);
                setEditingTitle(true);
              }}
            >
              {t('task.rename')}
            </button>
            {/* 我的一天切换只给未完成的顶层任务：子任务不出现在聚合视图（与星标同规则）。
                方向用渲染态的 inMyDay 现场取反，避免动作与文案在跨午夜时脱节。 */}
            {onToggleMyDay && task.parentId === null && task.done === 0 ? (
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setMenuOpen(false);
                  onToggleMyDay(task, !inMyDay);
                }}
              >
                {inMyDay ? t('task.removeFromMyDay') : t('task.addToMyDay')}
              </button>
            ) : null}
            <div className="menu-divider" />
            {moveTargets.length > 0 ? (
              <>
                <div className="menu-label">{t('task.moveTo')}</div>
                {moveTargets.map((list) => (
                  <button
                    key={list.id}
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMenuOpen(false);
                      onMove(task, list.id);
                    }}
                  >
                    <span className="menu-dot" style={{ background: listColor(list.color) }} />
                    {listDisplayName(list, t)}
                  </button>
                ))}
                <div className="menu-divider" />
              </>
            ) : null}
            <button
              type="button"
              role="menuitem"
              className="danger"
              onClick={() => {
                setMenuOpen(false);
                onDelete(task);
              }}
            >
              {t('task.delete')}
            </button>
          </div>
        ) : null}
      </div>
    </li>
  );
}
