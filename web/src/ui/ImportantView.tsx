import { liveLists } from '../db/repo';
import type { TadaDb, ListRow, TaskRow } from '../db/schema';
import { useEnteringIds } from '../hooks/useEnteringIds';
import { useLive } from '../hooks/useLive';
import { useI18n } from '../hooks/useI18n';
import type { SubtaskCounts } from '../hooks/useSubtaskCounts';
import { groupImportantTasks } from '../lib/important';
import { listColor } from '../lib/colors';
import { listDisplayName } from '../lib/listName';
import { EmptyState } from './EmptyState';
import { TaskRow as TaskItem } from './TaskRow';
import type { TaskHandlers } from './taskHandlers';

/**
 * 「重要」视图：跨列表聚合未完成的星标顶层任务，按列表分组。
 *
 * 不启用拖拽排序——跨列表没有统一的 orderKey，插到哪个列表都不合适；
 * 交互只有勾选完成与打开详情。组头已经是列表名，行内不再重复 showList。
 */
export function ImportantView({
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
  const loadedGroups = useLive(async () => {
    const [rows, currentLists] = await Promise.all([
      db.tasks
        .filter(
          (task) =>
            task.deleted === 0 &&
            task.done === 0 &&
            task.parentId === null &&
            task.starred === 1,
        )
        .toArray(),
      liveLists(db),
    ]);
    return groupImportantTasks(rows, currentLists);
  }, [db, lists]);
  const groups = loadedGroups ?? [];
  // 组随空组消失；进入判定带上列表 id，组从无到有或跨列表移动时同样播动画
  const entering = useEnteringIds(
    loadedGroups
      ? groups.flatMap(({ list, tasks }) =>
          tasks.map((task) => `${list.id}:${task.id}`),
        )
      : undefined,
  );

  const total = groups.reduce((sum, group) => sum + group.tasks.length, 0);

  return (
    <section className="view">
      <header className="view-header">
        <h1 className="view-title">{t('nav.important')}</h1>
        <span className="view-count">{t('important.count', { count: total })}</span>
      </header>

      {total === 0 ? (
        <EmptyState title={t('important.emptyTitle')} hint={t('important.emptyHint')} />
      ) : (
        <div className="groups">
          {groups.map(({ list, tasks }) => (
            <div className="group" key={list.id}>
              <h2 className="group-title">
                <span className="list-dot" style={{ background: listColor(list.color) }} />
                {listDisplayName(list, t)}
                <span className="badge-count">{tasks.length}</span>
              </h2>
              <ul className="task-list">
                {tasks.map((task: TaskRow) => (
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
          ))}
        </div>
      )}
    </section>
  );
}
