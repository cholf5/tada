import { useEnteringIds } from '../hooks/useEnteringIds';
import { useLive } from '../hooks/useLive';
import { useI18n } from '../hooks/useI18n';
import type { SubtaskCounts } from '../hooks/useSubtaskCounts';
import type { TadaDb, ListRow } from '../db/schema';
import { EmptyState } from './EmptyState';
import { TaskRow } from './TaskRow';
import type { TaskHandlers } from './taskHandlers';

export function CompletedView({
  db,
  lists,
  handlers,
  subtaskCounts,
  selectedTaskId,
}: {
  db: TadaDb;
  lists: ListRow[];
  handlers: TaskHandlers;
  subtaskCounts?: SubtaskCounts;
  /** 详情面板正开着的任务 id：透传到行上高亮选中态 */
  selectedTaskId?: string | null;
}) {
  const { t } = useI18n();
  const loadedTasks = useLive(async () => {
    const rows = await db.tasks
      .filter(
        (task) => task.deleted === 0 && task.done === 1 && task.parentId === null,
      )
      .toArray();
    const known = new Set(lists.map((list) => list.id));
    return rows
      .filter((task) => known.has(task.listId))
      .sort((a, b) => (b.doneAt ?? b.updatedAt).localeCompare(a.doneAt ?? a.updatedAt));
  }, [db, lists]);
  const tasks = loadedTasks ?? [];
  // 新完成的任务（本机或远端同步）进入列表时播一次下滑动画
  const entering = useEnteringIds(
    loadedTasks ? tasks.map((task) => task.id) : undefined,
  );

  const names = new Map(lists.map((list) => [list.id, list.name] as const));

  return (
    <section className="view">
      <header className="view-header">
        <h1 className="view-title">{t('nav.completed')}</h1>
        <span className="view-count">{t('completed.count', { count: tasks.length })}</span>
      </header>

      {tasks.length === 0 ? (
        <EmptyState title={t('completed.emptyTitle')} hint={t('completed.emptyHint')} />
      ) : (
        <ul className="task-list">
          {tasks.map((task) => (
            <TaskRow
              key={task.id}
              task={task}
              lists={lists}
              showList
              listName={names.get(task.listId) ?? t('common.unknownList')}
              subtaskCounts={subtaskCounts}
              selected={task.id === selectedTaskId}
              entering={entering.has(task.id)}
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
      )}
    </section>
  );
}
