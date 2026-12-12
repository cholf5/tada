import { afterEach, describe, expect, it } from 'vitest';
import type { ListRow, TaskRow } from '../db/schema';
import {
  getAutoToday,
  readAutoToday,
  selectCompletedMyDayTasks,
  selectDueTodayForMyDay,
  selectMyDayTasks,
  setAutoToday,
} from './myday';

const TS = '2026-01-01T00:00:00.000Z';
const TODAY = '2026-11-29';

function makeList(id: string, orderKey: string, overrides: Partial<ListRow> = {}): ListRow {
  return {
    id,
    name: `列表 ${id}`,
    color: null,
    orderKey,
    hlc: TS,
    createdAt: TS,
    updatedAt: TS,
    deleted: 0,
    remote: 0,
    ...overrides,
  };
}

function makeTask(overrides: Partial<TaskRow> = {}): TaskRow {
  return {
    id: overrides.id ?? `task-${Math.random().toString(36).slice(2, 8)}`,
    listId: 'list-1',
    parentId: null,
    title: '任务',
    notes: null,
    done: 0,
    doneAt: null,
    dueAt: null,
    starred: 0,
    myDayAt: null,
    myDayOrderKey: null,
    orderKey: 'a0',
    hlc: TS,
    createdAt: TS,
    updatedAt: TS,
    deleted: 0,
    remote: 0,
    ...overrides,
  };
}

describe('selectMyDayTasks（计划区）', () => {
  it('只留 myDayAt === 今天的未完成顶层任务，且所属列表已知', () => {
    const lists = [makeList('list-1', 'a0'), makeList('list-2', 'a1')];
    const tasks = [
      makeTask({ id: 'planned', myDayAt: TODAY, myDayOrderKey: 'a1' }),
      makeTask({ id: 'planned-2', listId: 'list-2', myDayAt: TODAY, myDayOrderKey: 'a2' }),
      // 今天截止但没被手动加入：不进计划区
      makeTask({ id: 'due-only', dueAt: TODAY }),
      // 昨天的残留：跨午夜失配即视为清零
      makeTask({ id: 'stale', myDayAt: '2026-11-28', myDayOrderKey: 'a0' }),
      makeTask({ id: 'done', myDayAt: TODAY, myDayOrderKey: 'a3', done: 1, doneAt: TS }),
      makeTask({ id: 'child', myDayAt: TODAY, myDayOrderKey: 'a4', parentId: 'planned' }),
      makeTask({ id: 'deleted', myDayAt: TODAY, myDayOrderKey: 'a5', deleted: 1 }),
      makeTask({ id: 'unknown-list', listId: 'nope', myDayAt: TODAY, myDayOrderKey: 'a6' }),
    ];

    const planned = selectMyDayTasks(tasks, lists, TODAY);
    expect(planned.map((task) => task.id)).toEqual(['planned', 'planned-2']);
  });

  it('按 myDayOrderKey 升序排列（加入 / 拖拽后的顺序）', () => {
    const lists = [makeList('list-1', 'a0')];
    const tasks = [
      makeTask({ id: 'c', myDayAt: TODAY, myDayOrderKey: 'a2' }),
      makeTask({ id: 'a', myDayAt: TODAY, myDayOrderKey: 'a0' }),
      makeTask({ id: 'b', myDayAt: TODAY, myDayOrderKey: 'a1' }),
    ];

    expect(selectMyDayTasks(tasks, lists, TODAY).map((task) => task.id)).toEqual([
      'a',
      'b',
      'c',
    ]);
  });
});

describe('selectCompletedMyDayTasks（已完成区）', () => {
  it('只留今天加入且已完成的顶层任务，按完成时间倒序', () => {
    const lists = [makeList('list-1', 'a0')];
    const tasks = [
      makeTask({ id: 'done-early', myDayAt: TODAY, done: 1, doneAt: '2026-11-29T08:00:00.000Z' }),
      makeTask({ id: 'done-late', myDayAt: TODAY, done: 1, doneAt: '2026-11-29T20:00:00.000Z' }),
      // 未完成：仍留在计划区，不进已完成区
      makeTask({ id: 'open', myDayAt: TODAY }),
      // 昨天加入、今天完成的：跨午夜失配后不属于新一天
      makeTask({ id: 'stale', myDayAt: '2026-11-28', done: 1, doneAt: TS }),
      // 只是今天截止、没被手动加入：已完成也不进
      makeTask({ id: 'due-only', dueAt: TODAY, done: 1, doneAt: TS }),
      makeTask({ id: 'child', myDayAt: TODAY, done: 1, doneAt: TS, parentId: 'open' }),
      makeTask({ id: 'deleted', myDayAt: TODAY, done: 1, doneAt: TS, deleted: 1 }),
      makeTask({ id: 'unknown-list', listId: 'nope', myDayAt: TODAY, done: 1, doneAt: TS }),
    ];

    expect(selectCompletedMyDayTasks(tasks, lists, TODAY).map((task) => task.id)).toEqual([
      'done-late',
      'done-early',
    ]);
  });

  it('没有 doneAt 的旧数据按 updatedAt 排', () => {
    const lists = [makeList('list-1', 'a0')];
    const tasks = [
      makeTask({ id: 'newer', myDayAt: TODAY, done: 1, updatedAt: '2026-11-29T21:00:00.000Z' }),
      makeTask({ id: 'older', myDayAt: TODAY, done: 1, updatedAt: '2026-11-29T09:00:00.000Z' }),
    ];

    expect(selectCompletedMyDayTasks(tasks, lists, TODAY).map((task) => task.id)).toEqual([
      'newer',
      'older',
    ]);
  });
});

describe('selectDueTodayForMyDay（今天截止自动区）', () => {
  it('只留今天截止的未完成顶层任务，并排除已在计划区的', () => {
    const lists = [makeList('list-1', 'a0')];
    const tasks = [
      makeTask({ id: 'in-planned', dueAt: TODAY, myDayAt: TODAY, myDayOrderKey: 'a0' }),
      makeTask({ id: 'due-today', dueAt: TODAY }),
      makeTask({ id: 'due-today-2', dueAt: TODAY }),
      // 明天 / 逾期都不进自动区（逾期在「今天」视图聚合）
      makeTask({ id: 'tomorrow', dueAt: '2026-11-30' }),
      makeTask({ id: 'overdue', dueAt: '2026-11-28' }),
      makeTask({ id: 'done', dueAt: TODAY, done: 1, doneAt: TS }),
      makeTask({ id: 'child', dueAt: TODAY, parentId: 'due-today' }),
    ];

    const auto = selectDueTodayForMyDay(tasks, lists, TODAY, new Set(['in-planned']));
    expect(auto.map((task) => task.id)).toEqual(['due-today', 'due-today-2']);
  });

  it('按所属列表的侧栏顺序排，再按组内 orderKey', () => {
    const lists = [makeList('list-a', 'a1'), makeList('list-b', 'a0')];
    const tasks = [
      makeTask({ id: 'a-late', listId: 'list-a', orderKey: 'a5', dueAt: TODAY }),
      makeTask({ id: 'b-first', listId: 'list-b', orderKey: 'a2', dueAt: TODAY }),
      makeTask({ id: 'a-early', listId: 'list-a', orderKey: 'a1', dueAt: TODAY }),
    ];

    // list-b 的 orderKey 更小，排前面；列表内部再按任务 orderKey
    expect(selectDueTodayForMyDay(tasks, lists, TODAY, new Set()).map((task) => task.id)).toEqual([
      'b-first',
      'a-early',
      'a-late',
    ]);
  });

  it('已删除的列表不参与', () => {
    const lists = [makeList('list-1', 'a0', { deleted: 1 })];
    const tasks = [makeTask({ id: 'orphan', dueAt: TODAY })];

    expect(selectDueTodayForMyDay(tasks, lists, TODAY, new Set())).toEqual([]);
  });
});

describe('autoToday 开关（本机存储）', () => {
  afterEach(() => {
    // 恢复模块级 store 的缺省值，避免用例间串扰
    setAutoToday(true, null);
  });

  function fakeStorage(): { getItem: (key: string) => string | null; setItem: (key: string, value: string) => void } & { map: Map<string, string> } {
    const map = new Map<string, string>();
    return {
      map,
      getItem: (key) => map.get(key) ?? null,
      setItem: (key, value) => {
        map.set(key, value);
      },
    };
  }

  it('缺省开启；写 0 后读回关闭，写 1 恢复开启', () => {
    const storage = fakeStorage();
    expect(readAutoToday(storage)).toBe(true);

    setAutoToday(false, storage);
    expect(storage.map.get('tada.myday.autoToday')).toBe('0');
    expect(readAutoToday(storage)).toBe(false);
    expect(getAutoToday()).toBe(false);

    setAutoToday(true, storage);
    expect(getAutoToday()).toBe(true);
  });

  it('storage 抛错时读回缺省值，写失败不影响切换生效', () => {
    const throwing = {
      getItem: () => {
        throw new Error('quota');
      },
      setItem: () => {
        throw new Error('quota');
      },
    };
    expect(readAutoToday(throwing)).toBe(true);

    setAutoToday(false, throwing);
    expect(getAutoToday()).toBe(false);
  });
});
