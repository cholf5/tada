import { describe, expect, it } from 'vitest';
import {
  changeSchema,
  entityDataSchemas,
  groupDataSchema,
  listDataSchema,
  pushBodySchema,
  taskDataSchema,
} from './schemas';

const UUID = '11111111-1111-4111-8111-111111111111';
const TS = '2026-11-27T10:00:00.000Z';

const LIST = {
  name: '工作',
  color: '#e5484d',
  orderKey: 'a0',
  createdAt: TS,
  updatedAt: TS,
};

const TASK = {
  listId: UUID,
  parentId: null,
  title: '写代码',
  notes: null,
  done: false,
  doneAt: null,
  dueAt: '2026-11-27',
  orderKey: 'a0',
  createdAt: TS,
  updatedAt: TS,
};

const HLC = '1760000000000-00000-dev1';

describe('listDataSchema', () => {
  it('接受合法数据，color 允许 null / 省略', () => {
    expect(listDataSchema.parse(LIST).name).toBe('工作');
    expect(listDataSchema.parse({ ...LIST, color: null }).color).toBeNull();
    expect(listDataSchema.parse({ ...LIST, color: undefined }).color).toBeUndefined();
  });

  it('color 只接受 #RRGGBB', () => {
    for (const color of ['#e5484d', '#ABCDEF', '#000000']) {
      expect(listDataSchema.safeParse({ ...LIST, color }).success).toBe(true);
    }
    for (const color of ['#fff', 'red', 'rgb(0,0,0)', '#gggggg', 'e5484d']) {
      expect(listDataSchema.safeParse({ ...LIST, color }).success).toBe(false);
    }
  });

  it('createdAt / updatedAt 必须是 ISO-8601', () => {
    expect(listDataSchema.safeParse({ ...LIST, createdAt: '2026-11-27' }).success).toBe(false);
    expect(listDataSchema.safeParse({ ...LIST, createdAt: 'not-a-date' }).success).toBe(false);
    expect(listDataSchema.safeParse({ ...LIST, updatedAt: '' }).success).toBe(false);
    expect(
      listDataSchema.safeParse({ ...LIST, createdAt: '2026-11-27T10:00:00+08:00' }).success,
    ).toBe(true);
    expect(listDataSchema.safeParse({ ...LIST, createdAt: '2026-11-27T10:00:00Z' }).success).toBe(
      true,
    );
  });

  it('name 长度上界', () => {
    expect(listDataSchema.safeParse({ ...LIST, name: 'x'.repeat(200) }).success).toBe(true);
    expect(listDataSchema.safeParse({ ...LIST, name: 'x'.repeat(201) }).success).toBe(false);
    expect(listDataSchema.safeParse({ ...LIST, name: '' }).success).toBe(false);
  });

  it('groupId 接受 uuid / null / 省略（旧数据校验通过）', () => {
    // 带 groupId 的新数据：原样保留
    const grouped = listDataSchema.parse({ ...LIST, groupId: UUID });
    expect(grouped.groupId).toBe(UUID);
    expect(listDataSchema.safeParse({ ...LIST, groupId: null }).success).toBe(true);
    expect(listDataSchema.safeParse({ ...LIST, groupId: undefined }).success).toBe(true);
    // 不带 groupId 的旧客户端数据照常通过
    const legacy = listDataSchema.parse({ ...LIST });
    expect(legacy).toEqual(LIST);
    expect('groupId' in legacy).toBe(false);
    // groupId 必须是 uuid，与其他引用字段同规格
    expect(listDataSchema.safeParse({ ...LIST, groupId: 'not-a-uuid' }).success).toBe(false);
  });
});

describe('groupDataSchema', () => {
  const GROUP = {
    name: '项目',
    orderKey: 'a0',
    createdAt: TS,
    updatedAt: TS,
  };

  it('接受合法数据', () => {
    expect(groupDataSchema.parse(GROUP)).toEqual(GROUP);
  });

  it('name 长度上界与 listName 同限', () => {
    expect(groupDataSchema.safeParse({ ...GROUP, name: 'x'.repeat(200) }).success).toBe(true);
    expect(groupDataSchema.safeParse({ ...GROUP, name: 'x'.repeat(201) }).success).toBe(false);
    expect(groupDataSchema.safeParse({ ...GROUP, name: '' }).success).toBe(false);
  });

  it('未知字段被 strip 而不是报错', () => {
    const parsed = groupDataSchema.parse({ ...GROUP, color: '#e5484d' });
    expect(parsed).toEqual(GROUP);
    expect(parsed).not.toHaveProperty('color');
  });
});

describe('taskDataSchema', () => {
  it('接受合法数据', () => {
    const parsed = taskDataSchema.parse(TASK);
    expect(parsed).toEqual(TASK);
  });

  it('dueAt 只接受 YYYY-MM-DD 或 null', () => {
    expect(taskDataSchema.safeParse({ ...TASK, dueAt: null }).success).toBe(true);
    expect(taskDataSchema.safeParse({ ...TASK, dueAt: undefined }).success).toBe(true);
    expect(taskDataSchema.safeParse({ ...TASK, dueAt: '2026-01-01' }).success).toBe(true);
    for (const dueAt of ['2026-1-1', '2026-01-01T00:00:00.000Z', '20260101', '', 'tomorrow']) {
      expect(taskDataSchema.safeParse({ ...TASK, dueAt }).success).toBe(false);
    }
  });

  it('doneAt 只接受 ISO-8601 或 null', () => {
    expect(taskDataSchema.safeParse({ ...TASK, doneAt: null }).success).toBe(true);
    expect(taskDataSchema.safeParse({ ...TASK, doneAt: TS }).success).toBe(true);
    expect(taskDataSchema.safeParse({ ...TASK, doneAt: '2026-01-01' }).success).toBe(false);
    expect(taskDataSchema.safeParse({ ...TASK, doneAt: 'done' }).success).toBe(false);
  });

  it('title / notes 的长度上界', () => {
    expect(taskDataSchema.safeParse({ ...TASK, title: 'x'.repeat(2000) }).success).toBe(true);
    expect(taskDataSchema.safeParse({ ...TASK, title: 'x'.repeat(2001) }).success).toBe(false);
    expect(taskDataSchema.safeParse({ ...TASK, notes: 'x'.repeat(20_000) }).success).toBe(true);
    expect(taskDataSchema.safeParse({ ...TASK, notes: 'x'.repeat(20_001) }).success).toBe(false);
  });

  it('listId / parentId 必须是 uuid', () => {
    expect(taskDataSchema.safeParse({ ...TASK, listId: 'not-a-uuid' }).success).toBe(false);
    expect(taskDataSchema.safeParse({ ...TASK, parentId: 'nope' }).success).toBe(false);
    expect(taskDataSchema.safeParse({ ...TASK, parentId: UUID }).success).toBe(true);
  });

  it('未知字段被 strip 而不是报错', () => {
    const parsed = taskDataSchema.parse({ ...TASK, futureField: 'ignored', another: 1 });
    expect(parsed).not.toHaveProperty('futureField');
    expect(parsed).not.toHaveProperty('another');
  });

  it('starred 接受 boolean / null / 省略（TC-001：旧数据校验通过）', () => {
    // 带 starred 的新数据：原样保留
    const starred = taskDataSchema.parse({ ...TASK, starred: true });
    expect(starred.starred).toBe(true);
    expect(taskDataSchema.safeParse({ ...TASK, starred: false }).success).toBe(true);
    // 显式 null 与省略都合法：不带 starred 的旧客户端数据照常通过
    expect(taskDataSchema.safeParse({ ...TASK, starred: null }).success).toBe(true);
    const legacy = taskDataSchema.parse({ ...TASK });
    expect(legacy).toEqual(TASK);
    expect('starred' in legacy).toBe(false);
  });

  it('myDayAt / myDayOrderKey 接受合法值 / null / 省略（TC-011：旧数据校验通过）', () => {
    // 带我的一天标记的新数据：原样保留
    const planned = taskDataSchema.parse({
      ...TASK,
      myDayAt: '2026-11-29',
      myDayOrderKey: 'a0',
    });
    expect(planned.myDayAt).toBe('2026-11-29');
    expect(planned.myDayOrderKey).toBe('a0');
    // 显式 null（移出我的一天）与省略（旧客户端数据）都合法
    expect(taskDataSchema.safeParse({ ...TASK, myDayAt: null, myDayOrderKey: null }).success).toBe(
      true,
    );
    const legacy = taskDataSchema.parse({ ...TASK });
    expect(legacy).toEqual(TASK);
    expect('myDayAt' in legacy).toBe(false);
    expect('myDayOrderKey' in legacy).toBe(false);
    // 格式约束：日期必须 YYYY-MM-DD，排序键与 orderKey 同源（非空 + 长度上界）
    expect(taskDataSchema.safeParse({ ...TASK, myDayAt: '2026-1-1' }).success).toBe(false);
    expect(taskDataSchema.safeParse({ ...TASK, myDayOrderKey: '' }).success).toBe(false);
    expect(taskDataSchema.safeParse({ ...TASK, myDayOrderKey: 'x'.repeat(501) }).success).toBe(
      false,
    );
  });
});

describe('实体映射与同步负载', () => {
  it('entityDataSchemas 覆盖全部实体', () => {
    expect(Object.keys(entityDataSchemas).sort()).toEqual(['groups', 'lists', 'tasks']);
    expect(entityDataSchemas.lists).toBe(listDataSchema);
    expect(entityDataSchemas.groups).toBe(groupDataSchema);
    expect(entityDataSchemas.tasks).toBe(taskDataSchema);
  });

  it('changeSchema 校验 id / hlc / entity', () => {
    const base = { entity: 'tasks', id: UUID, hlc: HLC, deleted: false };
    expect(changeSchema.safeParse(base).success).toBe(true);
    expect(changeSchema.safeParse({ ...base, id: 'x' }).success).toBe(false);
    expect(changeSchema.safeParse({ ...base, hlc: 'bad' }).success).toBe(false);
    expect(changeSchema.safeParse({ ...base, entity: 'notes' }).success).toBe(false);
    // groups 是合法实体类型
    expect(changeSchema.safeParse({ ...base, entity: 'groups' }).success).toBe(true);
  });

  it('pushBodySchema 最多 500 条改动', () => {
    const change = { entity: 'lists', id: UUID, hlc: HLC, deleted: true };
    expect(pushBodySchema.safeParse({ changes: Array(500).fill(change) }).success).toBe(true);
    expect(pushBodySchema.safeParse({ changes: Array(501).fill(change) }).success).toBe(false);
  });
});
