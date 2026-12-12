import { LIMITS } from '@tada/shared';
import { useEffect, useRef, useState } from 'react';
import { DndContext, closestCenter, type DragEndEvent } from '@dnd-kit/core';
import { SortableContext, arrayMove, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { tasksInList } from '../db/repo';
import { TASKS_LIST_ID, type ListRow } from '../db/schema';
import { useDoneSection } from '../hooks/useDoneSection';
import { useEnteringIds } from '../hooks/useEnteringIds';
import { useLive } from '../hooks/useLive';
import { useI18n } from '../hooks/useI18n';
import type { SubtaskCounts } from '../hooks/useSubtaskCounts';
import { usePrefs } from '../hooks/usePrefs';
import { LIST_COLORS, listColor } from '../lib/colors';
import { listDisplayName } from '../lib/listName';
import { confirmDelete } from '../lib/prefs';
import { sortStarredFirst } from '../lib/starredFirst';
import type { AppActions } from '../state/actions';
import type { TadaDb } from '../db/schema';
import { EmptyState } from './EmptyState';
import { Icon } from './icons';
import { QuickAdd } from './QuickAdd';
import { SortableTaskRow } from './SortableTaskRow';
import { TaskRow as TaskItem } from './TaskRow';
import type { TaskHandlers } from './taskHandlers';
import { useSortableSensors } from './useSortableSensors';

export function ListView({
  db,
  list,
  lists,
  actions,
  handlers,
  subtaskCounts,
  selectedTaskId,
  onDeleted,
}: {
  db: TadaDb;
  list: ListRow;
  lists: ListRow[];
  actions: AppActions;
  handlers: TaskHandlers;
  subtaskCounts?: SubtaskCounts;
  /** 详情面板正开着的任务 id：透传到行上高亮选中态 */
  selectedTaskId?: string | null;
  onDeleted: () => void;
}) {
  const { t } = useI18n();
  const { starredToTop } = usePrefs();
  const tasksLive = useLive(() => tasksInList(db, list.id, false), [db, list.id]);
  const doneTasksLive = useLive(() => tasksInList(db, list.id, true), [db, list.id]);
  const tasks = tasksLive ?? [];
  const doneTasks = doneTasksLive ?? [];
  // 星标置顶是显示层排序：拖拽以渲染出的行序为准，键值跟着渲染序走
  const visibleTasks = sortStarredFirst(tasks, starredToTop);
  // 未完成 / 已完成两个分段各自结算进入动画：完成时一行离开、另一行进入
  const enteringTasks = useEnteringIds(
    tasksLive ? visibleTasks.map((task) => task.id) : undefined,
  );
  const enteringDone = useEnteringIds(
    doneTasksLive ? doneTasks.map((task) => task.id) : undefined,
  );
  // 内置「任务」列表：标题固定、不可改名 / 配色 / 删除（我的一天的新建落点）
  const isBuiltInTasks = list.id === TASKS_LIST_ID;

  const [paletteOpen, setPaletteOpen] = useState(false);
  const paletteRef = useRef<HTMLDivElement | null>(null);
  const sensors = useSortableSensors();

  useEffect(() => {
    if (!paletteOpen) return;
    const onPointerDown = (event: PointerEvent) => {
      const root = paletteRef.current;
      if (root && event.target instanceof Node && !root.contains(event.target)) {
        setPaletteOpen(false);
      }
    };
    document.addEventListener('pointerdown', onPointerDown);
    return () => document.removeEventListener('pointerdown', onPointerDown);
  }, [paletteOpen]);

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;

    const oldIndex = visibleTasks.findIndex((task) => task.id === active.id);
    const newIndex = visibleTasks.findIndex((task) => task.id === over.id);
    if (oldIndex < 0 || newIndex < 0) return;

    const reordered = arrayMove(visibleTasks, oldIndex, newIndex);
    const previousKey = newIndex > 0 ? reordered[newIndex - 1]!.orderKey : null;
    const nextKey = newIndex < reordered.length - 1 ? reordered[newIndex + 1]!.orderKey : null;
    void actions.reorderTask(String(active.id), previousKey, nextKey);
  };

  const handleDeleteList = () => {
    void confirmDelete(
      t('list.deleteConfirm', { name: list.name }),
      t('confirm.deleteListTitle'),
    ).then((confirmed) => {
      if (!confirmed) return;
      void actions.deleteList(list.id).then(() => onDeleted());
    });
  };

  const sortedDone = [...doneTasks].sort((a, b) =>
    (b.doneAt ?? b.updatedAt).localeCompare(a.doneAt ?? a.updatedAt),
  );
  // 选中的任务被勾选完成时会移进已完成区：折叠状态尊重用户选择，不自动展开
  const {
    open: doneOpen,
    setOpen: setDoneOpen,
    selectedHidden: selectedDoneHidden,
  } = useDoneSection(
    sortedDone.map((task) => task.id),
    selectedTaskId,
  );

  return (
    <section className="view">
      <header className="view-header list-header">
        <div className="list-title-wrap">
          <span className="list-dot large" style={{ background: listColor(list.color) }} />
          {isBuiltInTasks ? (
            // 内置列表的名字按界面语言显示，不提供改名输入框
            <h1 className="view-title list-title-static">{listDisplayName(list, t)}</h1>
          ) : (
            <input
              key={list.name}
              className="list-title-input"
              defaultValue={list.name}
              maxLength={LIMITS.listName}
              aria-label={t('common.listName')}
              onBlur={(event) => {
                const value = event.currentTarget.value.trim();
                if (!value) {
                  event.currentTarget.value = list.name;
                  return;
                }
                if (value !== list.name) void actions.renameList(list.id, value);
              }}
              onKeyDown={(event) => {
                if (event.key === 'Enter') {
                  event.preventDefault();
                  event.currentTarget.blur();
                } else if (event.key === 'Escape') {
                  event.currentTarget.value = list.name;
                  event.currentTarget.blur();
                }
              }}
            />
          )}
          <span className="view-count">{t('all.count', { count: tasks.length })}</span>
        </div>

        {isBuiltInTasks ? null : (
          <div className="header-actions" ref={paletteRef}>
            <button
              type="button"
              className="icon-btn"
              aria-label={t('list.changeColor')}
              aria-expanded={paletteOpen}
              onClick={() => setPaletteOpen((open) => !open)}
            >
              <span className="color-swatch" style={{ background: listColor(list.color) }} />
            </button>
            <button
              type="button"
              className="icon-btn"
              aria-label={t('list.delete')}
              onClick={handleDeleteList}
            >
              <Icon name="trash" size={18} />
            </button>

            {paletteOpen ? (
              <div className="palette" role="group" aria-label={t('list.colorGroup')}>
                {LIST_COLORS.map((color) => (
                  <button
                    key={color.labelKey}
                    type="button"
                    className={`palette-swatch${color.value === list.color ? ' is-active' : ''}`}
                    style={{ background: color.value ?? 'var(--dot-default)' }}
                    aria-label={t(color.labelKey)}
                    title={t(color.labelKey)}
                    onClick={() => {
                      setPaletteOpen(false);
                      void actions.setListColor(list.id, color.value);
                    }}
                  />
                ))}
              </div>
            ) : null}
          </div>
        )}
      </header>

      <QuickAdd listId={list.id} actions={actions} />

      {tasks.length === 0 && doneTasks.length === 0 ? (
        <EmptyState title={t('list.emptyTitle')} hint={t('list.emptyHint')} />
      ) : (
        <DndContext
          id="tasks-in-list"
          sensors={sensors}
          collisionDetection={closestCenter}
          onDragEnd={handleDragEnd}
        >
          <SortableContext
            items={visibleTasks.map((task) => task.id)}
            strategy={verticalListSortingStrategy}
          >
            <ul className="task-list">
              {visibleTasks.map((task) => (
                <SortableTaskRow
                  key={task.id}
                  task={task}
                  lists={lists}
                  handlers={handlers}
                  subtaskCounts={subtaskCounts}
                  selected={task.id === selectedTaskId}
                  entering={enteringTasks.has(task.id)}
                />
              ))}
            </ul>
          </SortableContext>
        </DndContext>
      )}

      {sortedDone.length > 0 ? (
        <details
          className="completed-section"
          open={doneOpen}
          onToggle={(event) => setDoneOpen(event.currentTarget.open)}
        >
          <summary className={selectedDoneHidden ? 'is-holding-selection' : undefined}>
            {t('nav.completed')}
            <span className="badge-count">{sortedDone.length}</span>
          </summary>
          <ul className="task-list">
            {sortedDone.map((task) => (
              <TaskItem
                key={task.id}
                task={task}
                lists={lists}
                subtaskCounts={subtaskCounts}
                selected={task.id === selectedTaskId}
                entering={enteringDone.has(task.id)}
                onToggle={handlers.onToggle}
                onOpen={handlers.onOpen}
                onRename={handlers.onRename}
                onMove={handlers.onMove}
                onDelete={handlers.onDelete}
                onToggleStar={handlers.onToggleStar}
                menuHandlers={handlers}
              />
            ))}
          </ul>
        </details>
      ) : null}
    </section>
  );
}
