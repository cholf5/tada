import { DndContext, closestCenter, type DragEndEvent } from '@dnd-kit/core';
import { SortableContext, arrayMove, verticalListSortingStrategy } from '@dnd-kit/sortable';
import type { ListRow, TadaDb } from '../db/schema';
import { TASKS_LIST_ID } from '../db/schema';
import { useDoneSection } from '../hooks/useDoneSection';
import { useEnteringIds } from '../hooks/useEnteringIds';
import { useLive } from '../hooks/useLive';
import { useI18n } from '../hooks/useI18n';
import { useAutoToday } from '../hooks/useAutoToday';
import type { SubtaskCounts } from '../hooks/useSubtaskCounts';
import { useToday } from '../hooks/useToday';
import { selectCompletedMyDayTasks, selectDueTodayForMyDay, selectMyDayTasks } from '../lib/myday';
import { listDisplayName } from '../lib/listName';
import type { AppActions } from '../state/actions';
import { EmptyState } from './EmptyState';
import { QuickAdd } from './QuickAdd';
import { SortableTaskRow } from './SortableTaskRow';
import { TaskRow as TaskItem } from './TaskRow';
import type { TaskHandlers } from './taskHandlers';
import { useSortableSensors } from './useSortableSensors';

/**
 * 我的一天：每日计划视图。
 *
 * - 计划区：手动加入的任务（myDayAt === 今天），区内可拖拽排序（myDayOrderKey），
 *   与任务在原列表里的位置互不影响；跨午夜 myDayAt 失配即自动清零；
 * - 「今天截止」自动区：截止日期是今天的任务自动出现（设置里可关，默认开），
 *   排除已在计划区的；没有成员状态，不想要就改截止日期或关开关；
 * - 「已完成」区：当天完成、且 myDayAt === 今天的计划任务，默认折叠；
 *   完成不改成员状态，当天可在这里恢复，跨午夜后随 myDayAt 失配自动离开。
 */
export function MyDayView({
  db,
  lists,
  actions,
  handlers,
  subtaskCounts,
  selectedTaskId,
}: {
  db: TadaDb;
  lists: ListRow[];
  actions: AppActions;
  handlers: TaskHandlers;
  subtaskCounts?: SubtaskCounts;
  /** 详情面板正开着的任务 id：透传到行上高亮选中态 */
  selectedTaskId?: string | null;
}) {
  const { t } = useI18n();
  const today = useToday();
  const autoToday = useAutoToday();

  // 一次全库扫描同时算出计划区、自动区与已完成区：排除集来自计划区结果，二者保持同源
  const dayData = useLive(async () => {
    const rows = await db.tasks.toArray();
    const plannedNow = selectMyDayTasks(rows, lists, today);
    const dueTodayNow = selectDueTodayForMyDay(
      rows,
      lists,
      today,
      new Set(plannedNow.map((task) => task.id)),
    );
    const completedNow = selectCompletedMyDayTasks(rows, lists, today);
    return { planned: plannedNow, dueToday: dueTodayNow, completed: completedNow };
  }, [db, lists, today]);
  const planned = dayData?.planned ?? [];
  const dueToday = dayData?.dueToday ?? [];
  const completed = dayData?.completed ?? [];
  // 计划区 / 今天截止 / 已完成各自结算进入动画：完成与取消完成会让行在区间移动
  const enteringPlanned = useEnteringIds(
    dayData ? planned.map((task) => task.id) : undefined,
  );
  const enteringDueToday = useEnteringIds(
    dayData ? dueToday.map((task) => task.id) : undefined,
  );
  const enteringCompleted = useEnteringIds(
    dayData ? completed.map((task) => task.id) : undefined,
  );

  const names = new Map(
    lists.map((list) => [list.id, listDisplayName(list, t)] as const),
  );
  // 选中的任务被勾选完成时会移进已完成区：折叠状态尊重用户选择，不自动展开
  const {
    open: completedOpen,
    setOpen: setCompletedOpen,
    selectedHidden: selectedCompletedHidden,
  } = useDoneSection(
    completed.map((task) => task.id),
    selectedTaskId,
  );

  const sensors = useSortableSensors();

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;

    const oldIndex = planned.findIndex((task) => task.id === active.id);
    const newIndex = planned.findIndex((task) => task.id === over.id);
    if (oldIndex < 0 || newIndex < 0) return;

    const reordered = arrayMove(planned, oldIndex, newIndex);
    const previousKey = newIndex > 0 ? (reordered[newIndex - 1]?.myDayOrderKey ?? null) : null;
    const nextKey =
      newIndex < reordered.length - 1 ? (reordered[newIndex + 1]?.myDayOrderKey ?? null) : null;
    void actions.reorderMyDayTask(String(active.id), previousKey, nextKey);
  };

  // 计数与渲染同口径：自动区被开关关掉时不计入（侧栏计数同规则，Workspace.mydayCount）
  const total = planned.length + (autoToday ? dueToday.length : 0);

  return (
    <section className="view">
      <header className="view-header">
        <h1 className="view-title">{t('nav.myday')}</h1>
        <span className="view-count">{t('myday.count', { count: total })}</span>
      </header>

      {/* 直接新建的任务落进内置「任务」列表并自动加入今天 */}
      <QuickAdd listId={TASKS_LIST_ID} actions={actions} myDay />

      {total === 0 && completed.length === 0 ? (
        <EmptyState title={t('myday.emptyTitle')} hint={t('myday.emptyHint')} />
      ) : (
        <>
          {planned.length > 0 ? (
            <DndContext
              id="tasks-in-myday"
              sensors={sensors}
              collisionDetection={closestCenter}
              onDragEnd={handleDragEnd}
            >
              <SortableContext
                items={planned.map((task) => task.id)}
                strategy={verticalListSortingStrategy}
              >
                <ul className="task-list myday-planned">
                  {planned.map((task) => (
                    <SortableTaskRow
                      key={task.id}
                      task={task}
                      lists={lists}
                      handlers={handlers}
                      subtaskCounts={subtaskCounts}
                      selected={task.id === selectedTaskId}
                      entering={enteringPlanned.has(task.id)}
                      showList
                      listName={names.get(task.listId) ?? t('common.unknownList')}
                    />
                  ))}
                </ul>
              </SortableContext>
            </DndContext>
          ) : null}

          {autoToday && dueToday.length > 0 ? (
            <div className="group myday-auto">
              <h2 className="group-title">
                {t('myday.dueToday')}
                <span className="badge-count">{dueToday.length}</span>
              </h2>
              <ul className="task-list">
                {dueToday.map((task) => (
                  <TaskItem
                    key={task.id}
                    task={task}
                    lists={lists}
                    showList
                    listName={names.get(task.listId) ?? t('common.unknownList')}
                    subtaskCounts={subtaskCounts}
                    selected={task.id === selectedTaskId}
                    entering={enteringDueToday.has(task.id)}
                    onToggle={handlers.onToggle}
                    onOpen={handlers.onOpen}
                    onRename={handlers.onRename}
                    onMove={handlers.onMove}
                    onDelete={handlers.onDelete}
                    onToggleStar={handlers.onToggleStar}
                    onToggleMyDay={handlers.onToggleMyDay}
                    menuHandlers={handlers}
                  />
                ))}
              </ul>
            </div>
          ) : null}

          {/* 当天完成的计划任务默认折叠；跨午夜 myDayAt 失配后自然不再出现在第二天 */}
          {completed.length > 0 ? (
            <details
              className="completed-section"
              open={completedOpen}
              onToggle={(event) => setCompletedOpen(event.currentTarget.open)}
            >
              <summary className={selectedCompletedHidden ? 'is-holding-selection' : undefined}>
                {t('nav.completed')}
                <span className="badge-count">{completed.length}</span>
              </summary>
              <ul className="task-list">
                {completed.map((task) => (
                  <TaskItem
                    key={task.id}
                    task={task}
                    lists={lists}
                    showList
                    listName={names.get(task.listId) ?? t('common.unknownList')}
                    subtaskCounts={subtaskCounts}
                    selected={task.id === selectedTaskId}
                    entering={enteringCompleted.has(task.id)}
                    onToggle={handlers.onToggle}
                    onOpen={handlers.onOpen}
                    onRename={handlers.onRename}
                    onMove={handlers.onMove}
                    onDelete={handlers.onDelete}
                    menuHandlers={handlers}
                  />
                ))}
              </ul>
            </details>
          ) : null}
        </>
      )}
    </section>
  );
}
