import { describe, expect, it } from 'vitest';
import {
  createGroup,
  createList,
  deleteGroup,
  liveGroups,
  liveLists,
  renameGroup,
  reorderGroup,
  setListGroup,
} from './repo';
import { disposeDb, makeDb, makeDeps } from '../test/helpers';

async function setup() {
  const db = makeDb();
  const deps = makeDeps(db);
  return { db, deps };
}

describe('列表分组', () => {
  it('创建分组：追加到末尾、入 outbox，liveGroups 按 orderKey 排序', async () => {
    const { db, deps } = await setup();
    try {
      const first = (await createGroup(deps, '项目'))!;
      const second = (await createGroup(deps, '生活'))!;

      expect(first).not.toBeNull();
      const rows = await liveGroups(db);
      expect(rows.map((row) => row.name)).toEqual(['项目', '生活']);
      expect(rows[0]!.orderKey < rows[1]!.orderKey).toBe(true);
      expect(rows[0]!.deleted).toBe(0);
      expect(rows[0]!.remote).toBe(0);

      const queued = (await db.outbox.toArray()).map((row) => row.key);
      expect(queued).toContain(`groups:${first}`);
      expect(queued).toContain(`groups:${second}`);
    } finally {
      await disposeDb(db);
    }
  });

  it('空标题被拒绝；重命名与组间排序只写一行', async () => {
    const { db, deps } = await setup();
    try {
      const id = (await createGroup(deps, '项目'))!;
      expect(await createGroup(deps, '   ')).toBeNull();

      await renameGroup(deps, id, '新名字');
      expect((await db.groups.get(id))?.name).toBe('新名字');

      await reorderGroup(deps, id, null, 'a0');
      const row = (await db.groups.get(id))!;
      expect(row.orderKey < 'a0').toBe(true);

      // 无变化时（同名 / 同位）不再产生新 hlc
      const hlcAfterRename = row.hlc;
      await renameGroup(deps, id, '新名字');
      expect((await db.groups.get(id))?.hlc).toBe(hlcAfterRename);
    } finally {
      await disposeDb(db);
    }
  });

  it('setListGroup：移进分组、移出分组，各产生一条 lists outbox', async () => {
    const { db, deps } = await setup();
    try {
      const groupId = (await createGroup(deps, '项目'))!;
      const listId = (await createList(deps, '工作'))!;

      await setListGroup(deps, listId, groupId, null, null);
      let row = (await db.lists.get(listId))!;
      expect(row.groupId).toBe(groupId);

      // 移回未分组
      await setListGroup(deps, listId, null, null, null);
      row = (await db.lists.get(listId))!;
      expect(row.groupId).toBeNull();

      // outbox 按 key 折叠：两次移动只留一条，且 hlc 与行一致
      const queued = (await db.outbox.toArray()).filter((entry) => entry.key === `lists:${listId}`);
      expect(queued).toHaveLength(1);
      expect(queued[0]!.hlc).toBe(row.hlc);
    } finally {
      await disposeDb(db);
    }
  });

  it('setListGroup：组不存在或已删除时不写，不产生悬空引用', async () => {
    const { db, deps } = await setup();
    try {
      const groupId = (await createGroup(deps, '项目'))!;
      const listId = (await createList(deps, '工作'))!;

      // 组不存在
      await setListGroup(deps, listId, 'missing-group', null, null);
      expect((await db.lists.get(listId))?.groupId).toBeUndefined();

      // 组已删除
      const before = (await db.lists.get(listId))!.hlc;
      await db.groups.put({ ...(await db.groups.get(groupId))!, deleted: 1 });
      await setListGroup(deps, listId, groupId, null, null);
      expect((await db.lists.get(listId))?.hlc).toBe(before);
    } finally {
      await disposeDb(db);
    }
  });

  it('删除未上传过的分组：物理删组，组内列表全部回到未分组', async () => {
    const { db, deps } = await setup();
    try {
      const groupId = (await createGroup(deps, '项目'))!;
      const inGroup = (await createList(deps, '工作'))!;
      const outside = (await createList(deps, '私人'))!;
      await setListGroup(deps, inGroup, groupId, null, null);

      const outboxBefore = (await db.outbox.toArray()).map((entry) => entry.key);
      expect(outboxBefore).toContain(`groups:${groupId}`);

      await deleteGroup(deps, groupId);

      expect(await db.groups.get(groupId)).toBeUndefined();
      // 未上传过的组不推墓碑
      expect((await db.outbox.toArray()).map((entry) => entry.key)).not.toContain(
        `groups:${groupId}`,
      );
      // 组内列表回到未分组且各自入 outbox；组外列表不受影响
      expect((await db.lists.get(inGroup))?.groupId).toBeNull();
      expect((await db.lists.get(outside))?.groupId).toBeUndefined();
      expect((await db.outbox.toArray()).map((entry) => entry.key)).toContain(
        `lists:${inGroup}`,
      );
      expect((await liveLists(db)).map((row) => row.name)).toEqual(['工作', '私人']);
    } finally {
      await disposeDb(db);
    }
  });

  it('删除已上传过的分组：组写墓碑，组内列表归位并全部入 outbox', async () => {
    const { db, deps } = await setup();
    try {
      const groupId = (await createGroup(deps, '项目'))!;
      const first = (await createList(deps, '工作'))!;
      const second = (await createList(deps, '学习'))!;
      await setListGroup(deps, first, groupId, null, null);
      await setListGroup(deps, second, groupId, null, null);

      // 模拟已上传过：整行标 remote
      const groupRow = (await db.groups.get(groupId))!;
      await db.groups.put({ ...groupRow, remote: 1 });

      await deleteGroup(deps, groupId);

      const after = (await db.groups.get(groupId))!;
      expect(after.deleted).toBe(1);
      expect(after.remote).toBe(1);

      for (const id of [first, second]) {
        const row = (await db.lists.get(id))!;
        expect(row.groupId).toBeNull();
      }
      const queued = (await db.outbox.toArray()).map((entry) => entry.key);
      expect(queued).toContain(`groups:${groupId}`);
      expect(queued).toContain(`lists:${first}`);
      expect(queued).toContain(`lists:${second}`);
    } finally {
      await disposeDb(db);
    }
  });

  it('已删除的分组不出现在 liveGroups', async () => {
    const { db, deps } = await setup();
    try {
      const groupId = (await createGroup(deps, '项目'))!;
      await deleteGroup(deps, groupId);
      expect(await liveGroups(db)).toEqual([]);
    } finally {
      await disposeDb(db);
    }
  });
});
