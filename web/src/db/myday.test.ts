import { createHlcClock } from '@tada/shared';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { RepoDeps } from './repo';
import {
  createList,
  createSubtask,
  createTask,
  ensureTasksList,
  reorderMyDayTask,
  setTaskMyDay,
} from './repo';
import { TASKS_LIST_ID, type TadaDb } from './schema';
import { disposeDb, makeDb } from '../test/helpers';

let db: TadaDb;
let deps: RepoDeps;

beforeEach(() => {
  db = makeDb();
  deps = {
    db,
    clock: createHlcClock('testdev'),
    // test/helpers.makeDeps 的固定 now 是 UTC 零点，换算成本地日期随测试机时区漂移；
    // 这里用本地正午保证「今天」恒为 2026-01-01
    now: () => new Date(2026, 0, 1, 12),
  };
});

afterEach(async () => {
  await disposeDb(db);
});

async function setupList(): Promise<string> {
  const listId = await createList(deps, '工作');
  if (!listId) throw new Error('list not created');
  return listId;
}

async function setupTask(listId: string, title: string): Promise<string> {
  const taskId = await createTask(deps, listId, title);
  if (!taskId) throw new Error('task not created');
  return taskId;
}

describe('setTaskMyDay', () => {
  it('加入后带上今天的成员日期，并追加到当天计划区末尾', async () => {
    const listId = await setupList();
    const first = await setupTask(listId, '晨跑');
    const second = await setupTask(listId, '写周报');

    await setTaskMyDay(deps, first, true);
    await setTaskMyDay(deps, second, true);

    const a = await db.tasks.get(first);
    const b = await db.tasks.get(second);
    expect(a?.myDayAt).toBe('2026-01-01');
    expect(b?.myDayAt).toBe('2026-01-01');
    expect(a?.myDayOrderKey).toBeDefined();
    expect((b?.myDayOrderKey ?? '') > (a?.myDayOrderKey ?? '')).toBe(true);
    // 加入也要进 outbox 待推送
    expect(await db.outbox.get(`tasks:${first}`)).toBeDefined();
  });

  it('重复加入是幂等的，不产生新的 hlc', async () => {
    const listId = await setupList();
    const taskId = await setupTask(listId, '晨跑');

    await setTaskMyDay(deps, taskId, true);
    const once = await db.tasks.get(taskId);
    await setTaskMyDay(deps, taskId, true);
    const twice = await db.tasks.get(taskId);
    expect(twice?.hlc).toBe(once?.hlc);
    expect(twice?.myDayOrderKey).toBe(once?.myDayOrderKey);
  });

  it('移出后两个成员字段都清空，重复移除幂等', async () => {
    const listId = await setupList();
    const taskId = await setupTask(listId, '晨跑');

    await setTaskMyDay(deps, taskId, true);
    await setTaskMyDay(deps, taskId, false);
    const row = await db.tasks.get(taskId);
    expect(row?.myDayAt).toBeNull();
    expect(row?.myDayOrderKey).toBeNull();

    const afterFirst = await db.tasks.get(taskId);
    await setTaskMyDay(deps, taskId, false);
    expect((await db.tasks.get(taskId))?.hlc).toBe(afterFirst?.hlc);
  });

  it('跨天残留的旧日期重新加入会用今天覆盖', async () => {
    const listId = await setupList();
    const taskId = await setupTask(listId, '晨跑');

    const stale = await db.tasks.get(taskId);
    if (!stale) throw new Error('task missing');
    await db.tasks.put({ ...stale, myDayAt: '2025-12-31', myDayOrderKey: 'zz' });

    await setTaskMyDay(deps, taskId, true);
    const row = await db.tasks.get(taskId);
    expect(row?.myDayAt).toBe('2026-01-01');
    // 旧键不参与排序：新键是当天唯一成员的「末尾键」，不必比残留的 zz 大
    expect(row?.myDayOrderKey).toBeDefined();
    expect(row?.myDayOrderKey).not.toBe('zz');
  });

  it('子任务不响应加入 / 移出', async () => {
    const listId = await setupList();
    const parentId = await setupTask(listId, '父任务');
    const childId = await createSubtask(deps, parentId, '子任务');
    if (!childId) throw new Error('subtask not created');
    const before = await db.tasks.get(childId);

    await setTaskMyDay(deps, childId, true);
    const child = await db.tasks.get(childId);
    // 子任务整行没被写：hlc 不变，成员字段保持建行时的显式空值
    expect(child?.hlc).toBe(before?.hlc);
    expect(child?.myDayAt ?? null).toBeNull();
    expect(child?.myDayOrderKey ?? null).toBeNull();
  });
});

describe('createTask({ myDay })', () => {
  it('直接在我的一天里新建：落到指定列表并当天入列', async () => {
    const taskId = await createTask(deps, TASKS_LIST_ID, '记一笔', { myDay: true });
    if (!taskId) throw new Error('task not created');

    const row = await db.tasks.get(taskId);
    expect(row?.listId).toBe(TASKS_LIST_ID);
    expect(row?.myDayAt).toBe('2026-01-01');
    expect(row?.myDayOrderKey).toBeDefined();
  });

  it('会话中途内置列表被远端墓碑拉删时顺带补建，不产出孤儿任务', async () => {
    await ensureTasksList(db, deps.clock);
    const tombstone = await db.lists.get(TASKS_LIST_ID);
    if (!tombstone) throw new Error('tasks list missing');
    await db.lists.put({ ...tombstone, deleted: 1, hlc: '9999999999999-00000-testdev' });

    const taskId = await createTask(deps, TASKS_LIST_ID, '记一笔', { myDay: true });
    if (!taskId) throw new Error('task not created');

    expect((await db.lists.get(TASKS_LIST_ID))?.deleted).toBe(0);
    const row = await db.tasks.get(taskId);
    expect(row?.listId).toBe(TASKS_LIST_ID);
    expect(row?.myDayAt).toBe('2026-01-01');
  });

  it('不传 myDay 时成员字段显式置空，与旧行区分', async () => {
    const listId = await setupList();
    const taskId = await setupTask(listId, '普通任务');

    const row = await db.tasks.get(taskId);
    expect(row?.myDayAt).toBeNull();
    expect(row?.myDayOrderKey).toBeNull();
  });
});

describe('reorderMyDayTask', () => {
  it('只改 myDayOrderKey，不影响原列表 orderKey', async () => {
    const listId = await setupList();
    const taskId = await setupTask(listId, '晨跑');
    await setTaskMyDay(deps, taskId, true);
    const before = await db.tasks.get(taskId);

    await reorderMyDayTask(deps, taskId, null, before?.myDayOrderKey ?? null);
    const after = await db.tasks.get(taskId);
    expect(after?.myDayOrderKey).not.toBe(before?.myDayOrderKey);
    expect(after?.orderKey).toBe(before?.orderKey);
    expect(after?.myDayAt).toBe('2026-01-01');
  });

  it('不在我的一天的行不响应排序', async () => {
    const listId = await setupList();
    const taskId = await setupTask(listId, '晨跑');
    const before = await db.tasks.get(taskId);

    await reorderMyDayTask(deps, taskId, null, 'a0');
    const after = await db.tasks.get(taskId);
    expect(after?.myDayOrderKey ?? null).toBeNull();
    expect(after?.hlc).toBe(before?.hlc);
  });
});

describe('ensureTasksList', () => {
  it('缺行时补建固定 id 的「任务」列表，幂等', async () => {
    await ensureTasksList(db, deps.clock);

    const row = await db.lists.get(TASKS_LIST_ID);
    expect(row?.name).toBe('Tasks');
    expect(row?.deleted).toBe(0);
    expect(await db.outbox.get(`lists:${TASKS_LIST_ID}`)).toBeDefined();

    const once = await db.lists.get(TASKS_LIST_ID);
    await ensureTasksList(db, deps.clock);
    const twice = await db.lists.get(TASKS_LIST_ID);
    expect(twice?.hlc).toBe(once?.hlc);
    expect(twice?.orderKey).toBe(once?.orderKey);
  });

  it('已有其他列表时正常补建，不打乱它们', async () => {
    const listId = await setupList();
    await ensureTasksList(db, deps.clock);

    const user = await db.lists.get(listId);
    expect(user?.name).toBe('工作');
    expect(await db.lists.get(TASKS_LIST_ID)).toBeDefined();
  });

  it('墓碑行会被重建为正常列表', async () => {
    await ensureTasksList(db, deps.clock);
    const tombstone = await db.lists.get(TASKS_LIST_ID);
    if (!tombstone) throw new Error('tasks list missing');
    await db.lists.put({ ...tombstone, deleted: 1, hlc: '9999999999999-00000-testdev' });

    await ensureTasksList(db, deps.clock);
    expect((await db.lists.get(TASKS_LIST_ID))?.deleted).toBe(0);
  });
});
