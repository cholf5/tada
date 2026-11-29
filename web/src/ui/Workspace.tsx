import { LIMITS } from '@tada/shared';
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { liveGroups, liveLists, type RepoDeps } from '../db/repo';
import type { TadaDb, TaskRow } from '../db/schema';
import { useLive } from '../hooks/useLive';
import { useI18n } from '../hooks/useI18n';
import { useSubtaskCounts } from '../hooks/useSubtaskCounts';
import type { PersistStatus } from '../lib/storage';
import type { SyncEngine, SyncSnapshot } from '../sync/engine';
import { useActions, type AppActions } from '../state/actions';
import type { View } from '../state/view';
import { AllView } from './AllView';
import { CompletedView } from './CompletedView';
import { EmptyState } from './EmptyState';
import { ImportantView } from './ImportantView';
import { ListView } from './ListView';
import { PlannedView } from './PlannedView';
import { SearchResults } from './SearchResults';
import { SettingsView } from './SettingsView';
import { Sidebar } from './Sidebar';
import { makeTaskHandlers } from './taskHandlers';
import { TaskDetailHost } from './TaskDetailHost';
import { TodayView } from './TodayView';
import { TopBar } from './TopBar';

export function Workspace({
  db,
  deps,
  engine,
  sync,
  token,
  connected,
  notice,
  storageStatus,
  initialPairCode,
  onPair,
  onUnpair,
}: {
  db: TadaDb;
  deps: RepoDeps;
  engine: SyncEngine;
  sync: SyncSnapshot;
  token: string | null;
  connected: boolean;
  notice: string | null;
  storageStatus: PersistStatus;
  /** 配对链接（/pair?code=…）里的码；存在时直接打开设置页预填 */
  initialPairCode?: string | null;
  onPair: (code: string, deviceName: string) => Promise<void>;
  onUnpair: () => void;
}) {
  const { t } = useI18n();
  const actions = useActions(deps, engine);

  const lists = useLive(() => liveLists(db), [db]) ?? [];
  const groups = useLive(() => liveGroups(db), [db]) ?? [];
  const subtaskCounts = useSubtaskCounts(db);
  // 同一次全库扫描里顺带算出「计划内」与「重要」计数：口径与 PlannedView / ImportantView
  // 的任务总数一致，不另开全表遍历。
  const { counts, plannedCount, importantCount } =
    useLive(async () => {
      const rows = await db.tasks
        .filter(
          (task) => task.deleted === 0 && task.done === 0 && task.parentId === null,
        )
        .toArray();
      const known = new Set(lists.map((list) => list.id));
      const result: Record<string, number> = {};
      let planned = 0;
      let important = 0;
      for (const row of rows) {
        result[row.listId] = (result[row.listId] ?? 0) + 1;
        if (row.dueAt !== null && known.has(row.listId)) planned += 1;
        if (row.starred === 1 && known.has(row.listId)) important += 1;
      }
      return { counts: result, plannedCount: planned, importantCount: important };
    }, [db, lists]) ?? { counts: {} as Record<string, number>, plannedCount: 0, importantCount: 0 };

  const [view, setView] = useState<View>(
    initialPairCode ? { kind: 'settings' } : { kind: 'today' },
  );
  const [search, setSearch] = useState('');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);
  const searchRef = useRef<HTMLInputElement | null>(null);
  // 关闭详情只清选中态；还焦点与 history 清理由 TaskDetailHost 做
  const closeTaskDetail = useCallback(() => setSelectedTaskId(null), []);

  const query = search.trim();

  const searchData =
    useLive(async () => {
      if (!query) return { tasks: [] as TaskRow[], parents: {} as Record<string, string> };
      const needle = query.toLowerCase();
      const [rows, currentLists] = await Promise.all([
        db.tasks
          .filter(
            (task) =>
              task.deleted === 0 &&
              (task.title.toLowerCase().includes(needle) ||
                (task.notes?.toLowerCase().includes(needle) ?? false)),
          )
          .toArray(),
        liveLists(db),
      ]);
      const known = new Set(currentLists.map((list) => list.id));
      const matched = rows
        .filter((task) => known.has(task.listId))
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));

      // 子任务没有列表视图作为上下文，搜索命中时补上父任务标题
      const parentIds = [
        ...new Set(
          matched.map((task) => task.parentId).filter((id): id is string => id !== null),
        ),
      ];
      const parentRows = parentIds.length > 0 ? await db.tasks.bulkGet(parentIds) : [];
      const parents: Record<string, string> = {};
      for (const parent of parentRows) {
        if (parent && parent.deleted === 0) parents[parent.id] = parent.title;
      }

      return { tasks: matched, parents };
    }, [db, query]) ?? { tasks: [], parents: {} };

  const selectedTask =
    useLive(async () => {
      if (!selectedTaskId) return null;
      return (await db.tasks.get(selectedTaskId)) ?? null;
    }, [db, selectedTaskId]) ?? null;

  const handlers = useMemo(
    () =>
      makeTaskHandlers(
        actions,
        (task) => setSelectedTaskId(task.id),
        (taskId) => subtaskCounts.get(taskId),
      ),
    [actions, subtaskCounts],
  );

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        searchRef.current?.focus();
        searchRef.current?.select();
      } else if (event.key === 'Escape' && drawerOpen) {
        setDrawerOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [drawerOpen]);

  const navigate = (next: View) => {
    setSearch('');
    setView(next);
    setDrawerOpen(false);
  };

  const handleNewList = (name: string) => {
    void actions.createList(name).then((id) => {
      if (id) {
        setView({ kind: 'list', id });
        setDrawerOpen(false);
      }
    });
  };

  const handleReorderList = (
    id: string,
    previousKey: string | null,
    nextKey: string | null,
  ) => {
    void actions.reorderList(id, previousKey, nextKey);
  };

  const handleSetListGroup = (
    id: string,
    groupId: string | null,
    previousKey: string | null,
    nextKey: string | null,
  ) => {
    void actions.setListGroup(id, groupId, previousKey, nextKey);
  };

  const handleReorderGroup = (
    id: string,
    previousKey: string | null,
    nextKey: string | null,
  ) => {
    void actions.reorderGroup(id, previousKey, nextKey);
  };

  const renderView = () => {
    if (query) {
      return (
        <SearchResults
          query={query}
          tasks={searchData.tasks}
          lists={lists}
          parents={searchData.parents}
          handlers={handlers}
          subtaskCounts={subtaskCounts}
          selectedTaskId={selectedTaskId}
        />
      );
    }

    if (view.kind === 'settings') {
      return (
        <SettingsView
          db={db}
          engine={engine}
          sync={sync}
          token={token}
          connected={connected}
          notice={notice}
          storageStatus={storageStatus}
          initialPairCode={initialPairCode}
          onPair={onPair}
          onUnpair={onUnpair}
        />
      );
    }

    if (lists.length === 0) {
      return (
        <NoListsView
          actions={actions}
          onCreated={(id) => setView({ kind: 'list', id })}
        />
      );
    }

    if (view.kind === 'list') {
      const list = lists.find((item) => item.id === view.id);
      if (!list) {
        return (
          <EmptyState
            title={t('list.missingTitle')}
            hint={t('list.missingHint')}
            action={
              <button type="button" className="btn" onClick={() => navigate({ kind: 'today' })}>
                {t('list.backToToday')}
              </button>
            }
          />
        );
      }
      return (
        <ListView
          key={list.id}
          db={db}
          list={list}
          lists={lists}
          actions={actions}
          handlers={handlers}
          subtaskCounts={subtaskCounts}
          selectedTaskId={selectedTaskId}
          onDeleted={() => navigate({ kind: 'today' })}
        />
      );
    }

    if (view.kind === 'planned') {
      return (
        <PlannedView
          db={db}
          lists={lists}
          handlers={handlers}
          subtaskCounts={subtaskCounts}
          selectedTaskId={selectedTaskId}
        />
      );
    }

    if (view.kind === 'important') {
      return (
        <ImportantView
          db={db}
          lists={lists}
          handlers={handlers}
          subtaskCounts={subtaskCounts}
          selectedTaskId={selectedTaskId}
        />
      );
    }

    if (view.kind === 'all') {
      return (
        <AllView
          db={db}
          lists={lists}
          handlers={handlers}
          subtaskCounts={subtaskCounts}
          selectedTaskId={selectedTaskId}
        />
      );
    }

    if (view.kind === 'completed') {
      return (
        <CompletedView
          db={db}
          lists={lists}
          handlers={handlers}
          subtaskCounts={subtaskCounts}
          selectedTaskId={selectedTaskId}
        />
      );
    }

    return (
      <TodayView
        db={db}
        lists={lists}
        handlers={handlers}
        subtaskCounts={subtaskCounts}
        selectedTaskId={selectedTaskId}
      />
    );
  };

  return (
    <div className="app">
      <Sidebar
        lists={lists}
        groups={groups}
        counts={counts}
        plannedCount={plannedCount}
        importantCount={importantCount}
        view={view}
        open={drawerOpen}
        onNavigate={navigate}
        onNewList={handleNewList}
        onNewGroup={(name) => void actions.createGroup(name)}
        onReorderList={handleReorderList}
        onSetListGroup={handleSetListGroup}
        onReorderGroup={handleReorderGroup}
        onRenameGroup={(id, name) => void actions.renameGroup(id, name)}
        onDeleteGroup={(id) => void actions.deleteGroup(id)}
      />

      <button
        type="button"
        className={`drawer-backdrop${drawerOpen ? ' is-open' : ''}`}
        aria-label={t('common.closeMenu')}
        onClick={() => setDrawerOpen(false)}
      />

      <div className="main">
        <TopBar
          onMenu={() => setDrawerOpen(true)}
          search={search}
          onSearchChange={setSearch}
          searchRef={searchRef}
          sync={sync}
          onSyncNow={() => {
            if (!connected) {
              navigate({ kind: 'settings' });
              return;
            }
            void engine.syncNow();
          }}
        />
        <main className="content">{renderView()}</main>
      </div>

      {/* 任务详情容器：≥850px 右栏面板（不阻塞列表），窄屏全屏页；无选中时不渲染 */}
      {selectedTask && selectedTask.deleted === 0 ? (
        <TaskDetailHost
          db={db}
          task={selectedTask}
          lists={lists}
          actions={actions}
          subtaskCounts={subtaskCounts}
          onOpenTask={(id) => setSelectedTaskId(id)}
          onClosed={closeTaskDetail}
        />
      ) : null}
    </div>
  );
}

function NoListsView({
  actions,
  onCreated,
}: {
  actions: AppActions;
  onCreated: (id: string) => void;
}) {
  const { t } = useI18n();
  const [name, setName] = useState('');

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const value = name.trim();
    if (!value) return;
    const id = await actions.createList(value);
    setName('');
    if (id) onCreated(id);
  };

  return (
    <EmptyState
      title={t('empty.noListsTitle')}
      hint={t('empty.noListsHint')}
      action={
        <form className="empty-form" onSubmit={submit}>
          <input
            value={name}
            maxLength={LIMITS.listName}
            onChange={(event) => setName(event.target.value)}
            placeholder={t('common.listName')}
            aria-label={t('common.listName')}
          />
          <button type="submit" className="btn primary">
            {t('sidebar.newList')}
          </button>
        </form>
      }
    />
  );
}
