import { describe, expect, it } from 'vitest';
import type { ListRow, TaskRow } from '../db/schema';
import { groupImportantTasks } from './important';

const TS = '2026-01-01T00:00:00.000Z';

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
    orderKey: 'a0',
    hlc: TS,
    createdAt: TS,
    updatedAt: TS,
    deleted: 0,
    remote: 0,
    ...overrides,
  };
}

describe('重要视图过滤（TC-003）', () => {
  it('只留星标且未完成的顶层任务，非星标 / 已完成 / 子任务 / 已删除全部过滤', () => {
    const groups = groupImportantTasks(
      [
        makeTask({ id: 'starred', starred: 1 }),
        makeTask({ id: 'plain' }),
        makeTask({ id: 'starred-done', starred: 1, done: 1, doneAt: TS }),
        makeTask({ id: 'starred-child', starred: 1, parentId: 'starred' }),
        makeTask({ id: 'starred-deleted', starred: 1, deleted: 1 }),
      ],
      [makeList('list-1', 'a0')],
    );

    expect(groups).toHaveLength(1);
    expect(groups[0]!.list.id).toBe('list-1');
    expect(groups[0]!.tasks.map((task) => task.id)).toEqual(['starred']);
  });

  it('旧版本的行没有 starred 字段（undefined）视为未标星', () => {
    const legacy = makeTask({ id: 'legacy' });
    delete (legacy as Partial<TaskRow>).starred;

    const groups = groupImportantTasks([legacy], [makeList('list-1', 'a0')]);

    expect(groups).toEqual([]);
  });

  it('跨列表分组：组序 = 列表的 orderKey 序，与任务出现顺序无关', () => {
    const groups = groupImportantTasks(
      [
        makeTask({ id: 'c2', listId: 'list-c', starred: 1 }),
        makeTask({ id: 'a1', listId: 'list-a', starred: 1 }),
        makeTask({ id: 'b1', listId: 'list-b', starred: 1 }),
        makeTask({ id: 'a2', listId: 'list-a', starred: 1 }),
      ],
      [
        makeList('list-c', 'c0'),
        makeList('list-a', 'a0'),
        makeList('list-b', 'b0'),
      ],
    );

    expect(groups.map((group) => group.list.id)).toEqual(['list-a', 'list-b', 'list-c']);
    expect(groups[0]!.tasks.map((task) => task.id)).toEqual(['a1', 'a2']);
  });

  it('组内按 orderKey 排列', () => {
    const groups = groupImportantTasks(
      [
        makeTask({ id: 'm', orderKey: 'm0', starred: 1 }),
        makeTask({ id: 'b', orderKey: 'b0', starred: 1 }),
        makeTask({ id: 'z', orderKey: 'z0', starred: 1 }),
      ],
      [makeList('list-1', 'a0')],
    );

    expect(groups[0]!.tasks.map((task) => task.id)).toEqual(['b', 'm', 'z']);
  });

  it('空组不出现；列表未知的任务与已删除列表的星标任务都不出现', () => {
    const groups = groupImportantTasks(
      [
        makeTask({ id: 'known', listId: 'list-1', starred: 1 }),
        makeTask({ id: 'unknown-list', listId: 'list-x', starred: 1 }),
        makeTask({ id: 'in-deleted-list', listId: 'list-gone', starred: 1 }),
        makeTask({ id: 'empty-list', listId: 'list-empty', starred: 1 }),
      ],
      [makeList('list-1', 'a0'), makeList('list-gone', 'g0', { deleted: 1 })],
    );

    expect(groups.map((group) => group.list.id)).toEqual(['list-1']);
    expect(groups[0]!.tasks.map((task) => task.id)).toEqual(['known']);
  });

  it('输入没有星标任务时返回空数组', () => {
    expect(groupImportantTasks([makeTask()], [makeList('list-1', 'a0')])).toEqual([]);
    expect(groupImportantTasks([], [makeList('list-1', 'a0')])).toEqual([]);
  });
});
