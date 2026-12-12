import { useEnteringIds } from '../hooks/useEnteringIds';
import { useLive } from '../hooks/useLive';
import { useI18n } from '../hooks/useI18n';
import type { SubtaskCounts } from '../hooks/useSubtaskCounts';
import { useToday } from '../hooks/useToday';
import type { TadaDb, ListRow, TaskRow } from '../db/schema';
import type { MessageKey } from '../lib/i18n';
import { listDisplayName } from '../lib/listName';
import { groupPlannedTasks, type PlannedGroupKey } from '../lib/planned';
import { EmptyState } from './EmptyState';
import { TaskRow as TaskItem } from './TaskRow';
import type { TaskHandlers } from './taskHandlers';

/** 组 key → 文案；逾期与今天复用现有词条，与「今天」视图的用词保持一致 */
const GROUP_LABEL: Record<PlannedGroupKey, MessageKey> = {
  overdue: 'today.overdue',
  today: 'nav.today',
  tomorrow: 'planned.tomorrow',
  thisWeek: 'planned.thisWeek',
  later: 'planned.later',
};

export function PlannedView({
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
  const today = useToday();
  // 有截止日期且未完成的顶层任务；分组所需的「今天」在渲染时从 useToday 取，
  // 跨午夜只影响分组结果，不影响查询集合，所以不进查询依赖。
  const loadedTasks =
    useLive(async () => {
      const rows = await db.tasks
        .filter(
          (task) =>
            task.deleted === 0 &&
            task.done === 0 &&
            task.parentId === null &&
            task.dueAt !== null,
        )
        .toArray();
      const known = new Set(lists.map((list) => list.id));
      return rows.filter((task) => known.has(task.listId));
    }, [db, lists]);
  const tasks = loadedTasks ?? [];

  const groups = groupPlannedTasks(tasks, today);
  // 空组不渲染、组随任务进出出现与消失；进入判定带上组 key，
  // 组从无到有或任务跨组移动时同样能播动画
  const entering = useEnteringIds(
    loadedTasks
      ? groups.flatMap((group) =>
          group.tasks.map((task) => `${group.key}:${task.id}`),
        )
      : undefined,
  );
  const names = new Map(
    lists.map((list) => [list.id, listDisplayName(list, t)] as const),
  );

  return (
    <section className="view">
      <header className="view-header">
        <h1 className="view-title">{t('nav.planned')}</h1>
        <span className="view-count">{t('planned.count', { count: tasks.length })}</span>
      </header>

      {tasks.length === 0 ? (
        <EmptyState title={t('planned.emptyTitle')} hint={t('planned.emptyHint')} />
      ) : (
        <div className="groups">
          {groups.map((group) => (
            <TaskGroup
              key={group.key}
              groupKey={group.key}
              title={t(GROUP_LABEL[group.key])}
              tone={group.key === 'overdue' ? 'overdue' : undefined}
              tasks={group.tasks}
              entering={entering}
              lists={lists}
              names={names}
              handlers={handlers}
              subtaskCounts={subtaskCounts}
              selectedTaskId={selectedTaskId}
            />
          ))}
        </div>
      )}
    </section>
  );
}

function TaskGroup({
  groupKey,
  title,
  tasks,
  entering,
  lists,
  names,
  handlers,
  subtaskCounts,
  selectedTaskId,
  tone,
}: {
  groupKey: PlannedGroupKey;
  title: string;
  tasks: TaskRow[];
  /** 刚进入列表的任务（键是「组 key:任务 id」，与上层的进入判定同口径） */
  entering: ReadonlySet<string>;
  lists: ListRow[];
  names: Map<string, string>;
  handlers: TaskHandlers;
  subtaskCounts?: SubtaskCounts;
  selectedTaskId?: string | null;
  tone?: 'overdue';
}) {
  const { t } = useI18n();
  return (
    <div className="group">
      <h2 className={`group-title${tone === 'overdue' ? ' is-overdue' : ''}`}>
        {title}
        <span className="badge-count">{tasks.length}</span>
      </h2>
      <ul className="task-list">
        {tasks.map((task) => (
          <TaskItem
            key={task.id}
            task={task}
            lists={lists}
            showList
            listName={names.get(task.listId) ?? t('common.unknownList')}
            subtaskCounts={subtaskCounts}
            selected={task.id === selectedTaskId}
            entering={entering.has(`${groupKey}:${task.id}`)}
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
}
