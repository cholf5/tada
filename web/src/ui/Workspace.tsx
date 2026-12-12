import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { liveGroups, liveLists, type RepoDeps } from '../db/repo';
import type { TadaDb, TaskRow } from '../db/schema';
import { useLive } from '../hooks/useLive';
import { useAutoToday } from '../hooks/useAutoToday';
import { useI18n } from '../hooks/useI18n';
import { usePrefs } from '../hooks/usePrefs';
import { useSubtaskCounts } from '../hooks/useSubtaskCounts';
import { useToday } from '../hooks/useToday';
import type { PersistStatus } from '../lib/storage';
import type { SyncEngine, SyncSnapshot } from '../sync/engine';
import { useActions } from '../state/actions';
import type { View } from '../state/view';
import { AllView } from './AllView';
import { CompletedView } from './CompletedView';
import { ConfirmDialogHost } from './ConfirmDialog';
import { EmptyState } from './EmptyState';
import { ImportantView } from './ImportantView';
import { ListView } from './ListView';
import { MyDayView } from './MyDayView';
import { PlannedView } from './PlannedView';
import { PrintList } from './PrintList';
import { SearchResults } from './SearchResults';
import { SettingsView } from './SettingsView';
import { Sidebar } from './Sidebar';
import { makeTaskHandlers } from './taskHandlers';
import { TaskDetailHost } from './TaskDetailHost';
import { TopBar } from './TopBar';
import { WallpaperLayer } from './WallpaperLayer';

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
  const today = useToday();
  const autoToday = useAutoToday();
  const prefs = usePrefs();
  // 同一次全库扫描里顺带算出各智能列表的计数：口径与各视图的任务总数一致，
  // 不另开全表遍历。我的一天 = 手动计划数 + 开关开启时的今天截止数（排除已计划的）；
  // 已完成 / 全部 / 计划内 / 重要用于「自动隐藏空的智能列表」的空判定。
  const { counts, mydayCount, plannedCount, importantCount, allCount, completedCount } =
    useLive(async () => {
      const rows = await db.tasks
        .filter((task) => task.deleted === 0 && task.parentId === null)
        .toArray();
      const known = new Set(lists.map((list) => list.id));
      const result: Record<string, number> = {};
      let planned = 0;
      let important = 0;
      let myDayPlanned = 0;
      let dueToday = 0;
      let allOpen = 0;
      let completed = 0;
      for (const row of rows) {
        // 已完成行只参与 completed 计数：侧栏的每列表未完成数不含它们
        if (row.done === 1) {
          completed += 1;
          continue;
        }
        result[row.listId] = (result[row.listId] ?? 0) + 1;
        if (!known.has(row.listId)) continue;
        allOpen += 1;
        if (row.dueAt !== null) planned += 1;
        if (row.starred === 1) important += 1;
        if (row.myDayAt === today) myDayPlanned += 1;
        else if (row.dueAt === today) dueToday += 1;
      }
      return {
        counts: result,
        plannedCount: planned,
        importantCount: important,
        mydayCount: myDayPlanned + (autoToday ? dueToday : 0),
        allCount: allOpen,
        completedCount: completed,
      };
    }, [db, lists, today, autoToday]) ?? {
      counts: {} as Record<string, number>,
      plannedCount: 0,
      importantCount: 0,
      mydayCount: 0,
      allCount: 0,
      completedCount: 0,
    };

  const [view, setView] = useState<View>(
    initialPairCode ? { kind: 'settings' } : { kind: 'myday' },
  );

  // 四个可开关智能列表的可见性：显示开关 + 自动隐藏空的（当前正在看的那个豁免，
  // 免得刚看完最后一个任务就被踢到别的视图）；我的一天与内置「任务」始终显示。
  const smartVisible = useMemo(
    () => ({
      planned:
        prefs.smartPlanned &&
        (!prefs.hideEmptySmartLists || plannedCount > 0 || view.kind === 'planned'),
      important:
        prefs.smartImportant &&
        (!prefs.hideEmptySmartLists || importantCount > 0 || view.kind === 'important'),
      all:
        prefs.smartAll && (!prefs.hideEmptySmartLists || allCount > 0 || view.kind === 'all'),
      completed:
        prefs.smartCompleted &&
        (!prefs.hideEmptySmartLists || completedCount > 0 || view.kind === 'completed'),
    }),
    [prefs, view.kind, plannedCount, importantCount, allCount, completedCount],
  );

  // 显示开关关掉当前所在的智能列表时（自动隐藏有当前视图豁免，不会走到这里），
  // 跳回固定入口「我的一天」，避免侧栏没有高亮项
  useEffect(() => {
    const hidden =
      (view.kind === 'planned' && !smartVisible.planned) ||
      (view.kind === 'important' && !smartVisible.important) ||
      (view.kind === 'all' && !smartVisible.all) ||
      (view.kind === 'completed' && !smartVisible.completed);
    if (hidden) setView({ kind: 'myday' });
  }, [view.kind, smartVisible]);

  const [search, setSearch] = useState('');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);
  // 右键「打印此列表」的目标：渲染打印节点后调 window.print()，结束后清理
  const [printListId, setPrintListId] = useState<string | null>(null);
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
        db,
        (task) => setSelectedTaskId(task.id),
        (taskId) => subtaskCounts.get(taskId),
      ),
    [actions, db, subtaskCounts],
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

  // 打印列表：挂上 printing-list 让打印 CSS 接管，打印结束或取消后清理状态。
  // window.print() 由 PrintList 在任务数据就绪后触发；目标列表被并发删掉时
  // printList 变 null，effect 清理 + 节点卸载，不会打出空白页。
  const printList = printListId ? (lists.find((list) => list.id === printListId) ?? null) : null;
  useEffect(() => {
    if (!printList) return;
    document.body.classList.add('printing-list');
    const handleAfterPrint = () => setPrintListId(null);
    window.addEventListener('afterprint', handleAfterPrint);
    return () => {
      document.body.classList.remove('printing-list');
      window.removeEventListener('afterprint', handleAfterPrint);
    };
  }, [printList]);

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

    if (view.kind === 'myday') {
      return (
        <MyDayView
          db={db}
          lists={lists}
          actions={actions}
          handlers={handlers}
          subtaskCounts={subtaskCounts}
          selectedTaskId={selectedTaskId}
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
              <button type="button" className="btn" onClick={() => navigate({ kind: 'myday' })}>
                {t('list.backToMyday')}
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
          onDeleted={() => navigate({ kind: 'myday' })}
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

    return (
      <CompletedView
        db={db}
        lists={lists}
        handlers={handlers}
        subtaskCounts={subtaskCounts}
        selectedTaskId={selectedTaskId}
      />
    );
  };

  return (
    <>
      {/* 壁纸背景层：fixed 在应用内容之下，选中「无」时不渲染 */}
      <WallpaperLayer db={db} />
      <div className="app">
        <Sidebar
          lists={lists}
          groups={groups}
          counts={counts}
          mydayCount={mydayCount}
          plannedCount={plannedCount}
          importantCount={importantCount}
          smartVisible={smartVisible}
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
          onDuplicateList={(id) => {
            const list = lists.find((item) => item.id === id);
            if (list) void actions.duplicateList(id, `${list.name}${t('list.copySuffix')}`);
          }}
          onDeleteList={(id) => void actions.deleteList(id)}
          onPrintList={(id) => setPrintListId(id)}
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

      {/* 打印节点在 .app 外：打印时整个应用骨架被隐藏，只剩这里 */}
      {printList ? <PrintList db={db} list={printList} /> : null}

      {/* 应用内确认框：portal 到 body，所有视图 / 详情 / 设置共用一个 */}
      <ConfirmDialogHost />
    </>
  );
}
