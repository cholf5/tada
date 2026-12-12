import { byOrderKey, liveLists } from '../db/repo';
import type { TadaDb, ListRow, TaskRow } from '../db/schema';
import { useEnteringIds } from '../hooks/useEnteringIds';
import { useLive } from '../hooks/useLive';
import { useI18n } from '../hooks/useI18n';
import type { SubtaskCounts } from '../hooks/useSubtaskCounts';
import { usePrefs } from '../hooks/usePrefs';
import { listColor } from '../lib/colors';
import { listDisplayName } from '../lib/listName';
import { sortStarredFirst } from '../lib/starredFirst';
import { EmptyState } from './EmptyState';
import { TaskRow as TaskItem } from './TaskRow';
import type { TaskHandlers } from './taskHandlers';

export function AllView({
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
  const { starredToTop } = usePrefs();
  const loadedTasks = useLive(async () => {
    const [currentLists, rows] = await Promise.all([
      liveLists(db),
      db.tasks
        .filter(
          (task) => task.deleted === 0 && task.done === 0 && task.parentId === null,
        )
        .toArray(),
    ]);
    const known = new Set(currentLists.map((list) => list.id));
    return rows.filter((task) => known.has(task.listId)).sort(byOrderKey);
  }, [db]);
  const tasks = loadedTasks ?? [];

  // 进入判定带上列表 id：任务换列表、或同步落进某个分组时，新分组里的行播动画
  const entering = useEnteringIds(
    loadedTasks ? tasks.map((task) => `${task.listId}:${task.id}`) : undefined,
  );

  const byList = new Map<string, TaskRow[]>();
  for (const task of tasks) {
    const bucket = byList.get(task.listId);
    if (bucket) bucket.push(task);
    else byList.set(task.listId, [task]);
  }

  return (
    <section className="view">
      <header className="view-header">
        <h1 className="view-title">{t('nav.all')}</h1>
        <span className="view-count">{t('all.count', { count: tasks.length })}</span>
      </header>

      {tasks.length === 0 ? (
        <EmptyState title={t('all.emptyTitle')} hint={t('all.emptyHint')} />
      ) : (
        <div className="groups">
          {lists.map((list) => {
            const groupTasks = byList.get(list.id);
            if (!groupTasks || groupTasks.length === 0) return null;
            return (
              <div className="group" key={list.id}>
                <h2 className="group-title">
                  <span className="list-dot" style={{ background: listColor(list.color) }} />
                  {listDisplayName(list, t)}
                  <span className="badge-count">{groupTasks.length}</span>
                </h2>
                <ul className="task-list">
                  {sortStarredFirst(groupTasks, starredToTop).map((task) => (
                    <TaskItem
                      key={task.id}
                      task={task}
                      lists={lists}
                      subtaskCounts={subtaskCounts}
                      selected={task.id === selectedTaskId}
                      entering={entering.has(`${list.id}:${task.id}`)}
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
            );
          })}
        </div>
      )}
    </section>
  );
}
