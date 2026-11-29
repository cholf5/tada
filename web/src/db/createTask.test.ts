import { createHlcClock } from '@tada/shared';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { RepoDeps } from './repo';
import { createList, createSubtask, createTask, tasksInList } from './repo';
import type { TadaDb } from './schema';
import { disposeDb, makeDb } from '../test/helpers';

let db: TadaDb;
let deps: RepoDeps;

beforeEach(() => {
  db = makeDb();
  deps = {
    db,
    clock: createHlcClock('testdev'),
    now: () => new Date('2026-01-01T00:00:00.000Z'),
  };
});

afterEach(async () => {
  await disposeDb(db);
});

describe('createTask 的落位选项', () => {
  it('默认插到列表顶部（「在顶部添加新任务」默认开启）', async () => {
    const listId = (await createList(deps, '工作'))!;
    await createTask(deps, listId, '一');
    await createTask(deps, listId, '二');

    const rows = await tasksInList(db, listId, false);
    expect(rows.map((row) => row.title)).toEqual(['二', '一']);
  });

  it('at: "end" 时追加到列表末尾（开关关闭时的行为）', async () => {
    const listId = (await createList(deps, '工作'))!;
    await createTask(deps, listId, '一', { at: 'end' });
    await createTask(deps, listId, '二', { at: 'end' });

    const rows = await tasksInList(db, listId, false);
    expect(rows.map((row) => row.title)).toEqual(['一', '二']);
  });

  it('尾插不被子任务干扰：子任务属于另一套排序，顶层键仍取顶层行', async () => {
    const listId = (await createList(deps, '工作'))!;
    const parentId = (await createTask(deps, listId, '父任务'))!;
    await createSubtask(deps, parentId, '子任务');

    await createTask(deps, listId, '新任务', { at: 'end' });
    const rows = await tasksInList(db, listId, false);
    expect(rows.map((row) => row.title)).toEqual(['父任务', '新任务']);
  });
});
