import { describe, expect, it } from 'vitest';
import {
  copyTaskToList,
  createGroup,
  createList,
  createSubtask,
  createTask,
  duplicateList,
  setListGroup,
  setTaskDone,
  setTaskMyDay,
  setTaskStarred,
} from './repo';
import { disposeDb, makeDb, makeDeps } from '../test/helpers';

async function setup() {
  const db = makeDb();
  const deps = makeDeps(db);
  return { db, deps };
}

describe('复制列表（右键菜单）', () => {
  it('复制列表与任务：任务内容保留，完成态与我的一天重置，子任务映射到新父任务', async () => {
    const { db, deps } = await setup();
    try {
      const listId = (await createList(deps, '购物'))!;
      const done = (await createTask(deps, listId, '牛奶', { dueAt: '2026-01-02' }))!;
      const open = (await createTask(deps, listId, '面包'))!;
      await createSubtask(deps, open, '全麦的');

      // 一个已完成、已标星、已在我的一天的任务，验证复制语义
      await setTaskDone(deps, done, true);
      await setTaskStarred(deps, open, true);
      await setTaskMyDay(deps, open, true);

      const copyId = (await duplicateList(deps, listId, '购物（副本）'))!;
      expect(copyId).not.toBeNull();
      expect(copyId).not.toBe(listId);

      const source = (await db.lists.get(listId))!;
      const copy = (await db.lists.get(copyId))!;
      expect(copy.name).toBe('购物（副本）');
      expect(copy.color).toBe(source.color);
      // 紧跟原列表：排序键落在原列表之后
      expect(copy.orderKey > source.orderKey).toBe(true);

      const copiedTasks = await db.tasks.where('listId').equals(copyId).toArray();
      expect(copiedTasks.map((row) => row.title).sort()).toEqual(['全麦的', '牛奶', '面包']);

      const copiedDone = copiedTasks.find((row) => row.title === '牛奶')!;
      expect(copiedDone.done).toBe(0); // 完成状态重置
      expect(copiedDone.doneAt).toBeNull();
      expect(copiedDone.dueAt).toBe('2026-01-02'); // 截止保留
      const copiedOpen = copiedTasks.find((row) => row.title === '面包')!;
      expect(copiedOpen.starred).toBe(1); // 星标保留
      expect(copiedOpen.myDayAt).toBeNull(); // 我的一天清除
      expect(copiedOpen.myDayOrderKey).toBeNull();

      // 子任务映射到新父任务
      const copiedSub = copiedTasks.find((row) => row.title === '全麦的')!;
      expect(copiedSub.parentId).toBe(copiedOpen.id);
      expect(copiedSub.parentId).not.toBe(open);

      // 全部新行按未上传数据入 outbox
      const queued = (await db.outbox.toArray()).map((entry) => entry.key);
      expect(queued).toContain(`lists:${copyId}`);
      for (const task of copiedTasks) {
        expect(task.remote).toBe(0);
        expect(queued).toContain(`tasks:${task.id}`);
      }
    } finally {
      await disposeDb(db);
    }
  });

  it('分组内复制：沿用 groupId，落位在组内原列表之后', async () => {
    const { db, deps } = await setup();
    try {
      const groupId = (await createGroup(deps, '项目'))!;
      const first = (await createList(deps, '甲'))!;
      const second = (await createList(deps, '乙'))!;
      await setListGroup(deps, first, groupId, null, null);
      // 乙要排在甲后面：与前一项之间生成新键（与 UI 的追加逻辑一致），两次都传 null 会撞键
      const firstKey = (await db.lists.get(first))!.orderKey;
      await setListGroup(deps, second, groupId, firstKey, null);

      const copyId = (await duplicateList(deps, first, '甲（副本）'))!;
      const copy = (await db.lists.get(copyId))!;
      expect(copy.groupId).toBe(groupId);

      const zone = (await db.lists.orderBy('orderKey').toArray())
        .filter((row) => row.deleted === 0 && row.groupId === groupId)
        .map((row) => row.name);
      expect(zone).toEqual(['甲', '甲（副本）', '乙']);
    } finally {
      await disposeDb(db);
    }
  });
});

describe('复制任务到列表（右键菜单）', () => {
  it('复制任务与子任务到目标列表顶部，重置完成态与我的一天', async () => {
    const { db, deps } = await setup();
    try {
      const sourceList = (await createList(deps, '工作'))!;
      const targetList = (await createList(deps, '私人'))!;
      const existing = (await createTask(deps, targetList, '已有任务'))!;
      const task = (await createTask(deps, sourceList, '报告', { dueAt: '2026-01-05' }))!;
      await createSubtask(deps, task, '先写大纲');
      await setTaskStarred(deps, task, true);
      await setTaskMyDay(deps, task, true);
      await setTaskDone(deps, task, true);

      await copyTaskToList(deps, task, targetList);

      const copied = (await db.tasks.where('listId').equals(targetList).toArray()).find(
        (row) => row.title === '报告',
      )!;
      expect(copied).toBeDefined();
      expect(copied.done).toBe(0);
      expect(copied.myDayAt).toBeNull();
      expect(copied.starred).toBe(1);
      expect(copied.dueAt).toBe('2026-01-05');
      // 落在目标列表顶部：比已有任务的排序键更小
      expect(copied.orderKey < (await db.tasks.get(existing))!.orderKey).toBe(true);

      // 子任务跟着复制过来，且重置为未完成
      const copiedSub = (await db.tasks.where('parentId').equals(copied.id).toArray()).find(
        (row) => row.title === '先写大纲',
      )!;
      expect(copiedSub).toBeDefined();
      expect(copiedSub.done).toBe(0);
    } finally {
      await disposeDb(db);
    }
  });

  it('子任务 / 已删除的目标列表不复制', async () => {
    const { db, deps } = await setup();
    try {
      const listId = (await createList(deps, '工作'))!;
      const other = (await createList(deps, '私人'))!;
      const parent = (await createTask(deps, listId, '父任务'))!;
      const sub = (await createSubtask(deps, parent, '子任务'))!;

      const before = (await db.tasks.toArray()).length;
      await copyTaskToList(deps, sub, other); // 子任务不单独复制
      expect((await db.tasks.toArray()).length).toBe(before);

      await db.lists.put({ ...(await db.lists.get(other))!, deleted: 1 });
      await copyTaskToList(deps, parent, other); // 目标列表已删除
      expect((await db.tasks.toArray()).length).toBe(before);
      void sub;
    } finally {
      await disposeDb(db);
    }
  });
});

describe('复制列表：悬空子任务', () => {
  it('parentId 指向已删除行（悬空）的子任务不复制', async () => {
    const { db, deps } = await setup();
    try {
      const listId = (await createList(deps, '工作'))!;
      const parent = (await createTask(deps, listId, '父任务'))!;
      await createSubtask(deps, parent, '孤儿');

      // 模拟悬空：父任务直接墓碑化（不级联），子任务行仍在、parentId 指向已删行
      const parentRow = (await db.tasks.get(parent))!;
      await db.tasks.put({ ...parentRow, deleted: 1 });

      const copyId = (await duplicateList(deps, listId, '副本'))!;
      const copied = await db.tasks.where('listId').equals(copyId).toArray();
      // 顶层父任务已删除不复制；悬空子任务显式跳过
      expect(copied.map((row) => row.title)).toEqual([]);
    } finally {
      await disposeDb(db);
    }
  });
});
