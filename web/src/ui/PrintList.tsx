import { useEffect } from 'react';
import { byOrderKey } from '../db/repo';
import type { ListRow, TaskRow, TadaDb } from '../db/schema';
import { useLive } from '../hooks/useLive';
import { useI18n } from '../hooks/useI18n';
import { useToday } from '../hooks/useToday';
import { formatDue } from '../lib/dates';
import { listDisplayName } from '../lib/listName';

/**
 * 打印视图（右键菜单「打印此列表」）：
 * 平时 display:none，触发打印时 Workspace 给 body 挂 printing-list 类，
 * @media print 规则隐藏应用骨架、只显示本节点。
 * 数据到达并完成布局后由本组件调 window.print()——等一帧再打印，
 * 避免对话框弹出时 IndexedDB 查询还没回来、打出一页「空列表」。
 * 一次打印一个列表：未完成任务在前，已完成（划线）在后，子任务缩进。
 */
export function PrintList({ db, list }: { db: TadaDb; list: ListRow }) {
  const { t, lang } = useI18n();
  const today = useToday();

  // 保留 useLive 的原始返回值（加载中为 undefined）供打印时机判断
  const liveTasks = useLive(async () => {
    const rows = await db.tasks.where('listId').equals(list.id).toArray();
    return rows.filter((row) => row.deleted === 0);
  }, [db, list.id]);
  const allTasks = liveTasks ?? [];

  useEffect(() => {
    if (liveTasks === undefined) return;
    const frame = requestAnimationFrame(() => {
      requestAnimationFrame(() => window.print());
    });
    return () => cancelAnimationFrame(frame);
  }, [liveTasks]);

  const tops = allTasks.filter((row) => row.parentId === null).sort(byOrderKey);
  const openTops = tops.filter((row) => row.done === 0);
  const doneTops = tops.filter((row) => row.done === 1);
  const childrenOf = new Map<string, TaskRow[]>();
  for (const row of allTasks) {
    if (row.parentId === null) continue;
    const siblings = childrenOf.get(row.parentId) ?? [];
    siblings.push(row);
    childrenOf.set(row.parentId, siblings);
  }
  for (const siblings of childrenOf.values()) siblings.sort(byOrderKey);

  const renderItem = (task: TaskRow, isSubtask: boolean) => (
    <li
      key={task.id}
      className={[
        isSubtask ? 'is-subtask' : '',
        task.done === 1 ? 'is-done' : '',
      ]
        .filter(Boolean)
        .join(' ')}
    >
      <span className="print-box" aria-hidden="true" />
      <span className="print-title">{task.title}</span>
      {task.dueAt ? (
        <span className="print-due">{formatDue(task.dueAt, today, lang)}</span>
      ) : null}
    </li>
  );

  const renderGroup = (tasks: TaskRow[]) =>
    tasks.map((task) => (
      <div key={task.id} className="print-group">
        {renderItem(task, false)}
        {(childrenOf.get(task.id) ?? []).length > 0 ? (
          <ul className="print-subtasks">
            {(childrenOf.get(task.id) ?? []).map((child) => renderItem(child, true))}
          </ul>
        ) : null}
      </div>
    ));

  return (
    <div className="print-root" aria-hidden="true">
      <h1>{listDisplayName(list, t)}</h1>
      {openTops.length > 0 ? <ul className="print-list">{renderGroup(openTops)}</ul> : null}
      {doneTops.length > 0 ? (
        <>
          <h2>{t('nav.completed')}</h2>
          <ul className="print-list">{renderGroup(doneTops)}</ul>
        </>
      ) : null}
      {openTops.length === 0 && doneTops.length === 0 ? (
        <p className="print-empty">{t('list.emptyTitle')}</p>
      ) : null}
    </div>
  );
}
