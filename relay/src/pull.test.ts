import { describe, expect, it } from 'vitest';
import {
  mergePullPage,
  type GroupDbRow,
  type ListDbRow,
  type SeqListChange,
  type SeqTaskChange,
  type SeqWireChange,
  type TaskDbRow,
} from './pull';

const TS = '2026-11-27T10:00:00.000Z';

function listRow(seq: number, deleted = 0): ListDbRow {
  return {
    id: `list-${seq}`,
    name: `L${seq}`,
    color: null,
    order_key: 'a0',
    hlc: '1760000000000-00000-dev1',
    seq,
    deleted,
    created_at: TS,
    updated_at: TS,
  };
}

function groupRow(seq: number, deleted = 0): GroupDbRow {
  return {
    id: `group-${seq}`,
    name: `G${seq}`,
    order_key: 'a0',
    hlc: '1760000000000-00000-dev1',
    seq,
    deleted,
    created_at: TS,
    updated_at: TS,
  };
}

function taskRow(seq: number, deleted = 0): TaskDbRow {
  return {
    id: `task-${seq}`,
    list_id: 'list-1',
    parent_id: null,
    title: `T${seq}`,
    notes: null,
    done: 0,
    done_at: null,
    due_at: null,
    starred: 0,
    order_key: 'a0',
    hlc: '1760000000000-00000-dev1',
    seq,
    deleted,
    created_at: TS,
    updated_at: TS,
  };
}

describe('mergePullPage 分页', () => {
  it('单表剩余行数 > limit 时 hasMore 必须为 true', () => {
    const lists = Array.from({ length: 6 }, (_, i) => listRow(i + 1));

    const page = mergePullPage(lists, [], [], 0, 5);

    expect(page.changes).toHaveLength(5);
    expect(page.nextSince).toBe(5);
    // 若只从单表取 limit 条，这里会被误判为 false
    expect(page.hasMore).toBe(true);
  });

  it('恰好 limit 行时 hasMore 为 false', () => {
    const lists = Array.from({ length: 5 }, (_, i) => listRow(i + 1));
    const page = mergePullPage(lists, [], [], 0, 5);
    expect(page.changes).toHaveLength(5);
    expect(page.hasMore).toBe(false);
  });

  it('跨表按 seq 合并，游标停在整页最后一行', () => {
    const lists = [listRow(1), listRow(4)];
    const groups = [groupRow(3)];
    const tasks = [taskRow(2), taskRow(5)];

    const page = mergePullPage(lists, groups, tasks, 0, 10);

    expect(page.changes.map((change) => change.seq)).toEqual([1, 2, 3, 4, 5]);
    expect(page.changes.map((change) => change.entity)).toEqual([
      'lists',
      'tasks',
      'groups',
      'lists',
      'tasks',
    ]);
    expect(page.nextSince).toBe(5);
    expect(page.hasMore).toBe(false);
  });

  it('seq <= since 的行被过滤', () => {
    const lists = [listRow(1), listRow(3)];
    const tasks = [taskRow(2), taskRow(4)];

    const page = mergePullPage(lists, [], tasks, 2, 10);

    expect(page.changes.map((change) => change.seq)).toEqual([3, 4]);
    expect(page.nextSince).toBe(4);
  });

  it('空页保持游标不变', () => {
    const page = mergePullPage([], [], [], 42, 10);
    expect(page.changes).toEqual([]);
    expect(page.nextSince).toBe(42);
    expect(page.hasMore).toBe(false);
  });

  it('墓碑行也带着 deleted 标记返回', () => {
    const page = mergePullPage([listRow(1, 1)], [], [], 0, 10);
    expect(page.changes[0]?.deleted).toBe(true);
  });

  it('列表行缺 group_id 列（D1 未迁移）时按 null 处理；有值时原样往返', () => {
    // Worker 已更新但还没跑 ALTER TABLE 时，SELECT * 里没有 group_id 列：
    // 必须回退为 null（未分组），不能把 undefined 漏进响应
    const change = mergePullPage([listRow(1)], [], [], 0, 10).changes[0];
    expect(change?.entity).toBe('lists');
    expect((change as SeqListChange | undefined)?.data?.groupId).toBeNull();

    const grouped = listRow(2);
    grouped.group_id = '22222222-2222-4222-8222-222222222222';
    const change2 = mergePullPage([grouped], [], [], 0, 10).changes[0];
    expect((change2 as SeqListChange | undefined)?.data?.groupId).toBe(
      '22222222-2222-4222-8222-222222222222',
    );
  });

  it('任务行缺 starred 列（D1 未迁移）时按 false 处理，不得误标全库星标', () => {
    // Worker 已更新但还没跑 ALTER TABLE 时，SELECT * 里没有 starred 列
    const { starred: _omitted, ...unmigrated } = taskRow(1);
    const change = mergePullPage([], [], [unmigrated as TaskDbRow], 0, 10).changes[0];
    expect(change?.entity).toBe('tasks');
    expect(change?.deleted).toBe(false);
    expect((change as SeqTaskChange | undefined)?.data?.starred).toBe(false);

    const starred = taskRow(2);
    starred.starred = 1;
    const change2 = mergePullPage([], [], [starred], 0, 10).changes[0];
    expect(change2?.entity).toBe('tasks');
    expect(change2?.deleted).toBe(false);
    expect((change2 as SeqTaskChange | undefined)?.data?.starred).toBe(true);
  });

  it('任务行缺 my_day 列（D1 未迁移）时按 null 处理，不得把 undefined 漏进响应', () => {
    // Worker 已更新但还没跑 ALTER TABLE 时，SELECT * 里没有这两列
    const { my_day_at: _a, my_day_order_key: _b, ...unmigrated } = taskRow(1);
    const change = mergePullPage([], [], [unmigrated], 0, 10).changes[0];
    expect(change?.entity).toBe('tasks');
    expect((change as SeqTaskChange | undefined)?.data?.myDayAt).toBeNull();
    expect((change as SeqTaskChange | undefined)?.data?.myDayOrderKey).toBeNull();

    const planned = taskRow(2);
    planned.my_day_at = '2026-11-29';
    planned.my_day_order_key = 'a0';
    const change2 = mergePullPage([], [], [planned], 0, 10).changes[0];
    expect((change2 as SeqTaskChange | undefined)?.data?.myDayAt).toBe('2026-11-29');
    expect((change2 as SeqTaskChange | undefined)?.data?.myDayOrderKey).toBe('a0');
  });
});

describe('随机对拍：分页 drain', () => {
  /** 固定种子的 LCG，避免随机测试不可复现 */
  function rng(seed: number): () => number {
    let state = seed >>> 0;
    return () => {
      state = (state * 1_664_525 + 1_013_904_223) >>> 0;
      return state / 2 ** 32;
    };
  }

  function buildRows(seed: number, total: number) {
    const random = rng(seed);
    const lists: ListDbRow[] = [];
    const groups: GroupDbRow[] = [];
    const tasks: TaskDbRow[] = [];
    const all: { seq: number; entity: 'lists' | 'groups' | 'tasks' }[] = [];

    for (let seq = 1; seq <= total; seq += 1) {
      const roll = random();
      const deleted = random() < 0.15 ? 1 : 0;
      if (roll < 0.3) {
        lists.push(listRow(seq, deleted));
        all.push({ seq, entity: 'lists' });
      } else if (roll < 0.45) {
        groups.push(groupRow(seq, deleted));
        all.push({ seq, entity: 'groups' });
      } else {
        tasks.push(taskRow(seq, deleted));
        all.push({ seq, entity: 'tasks' });
      }
    }

    return { lists, groups, tasks, all };
  }

  it('drain 后不丢行、hasMore 正确、游标单调', () => {
    for (const seed of [1, 7, 42, 2026]) {
      for (const limit of [1, 2, 3, 7, 13]) {
        const total = 60;
        const { lists, groups, tasks, all } = buildRows(seed, total);

        let since = 0;
        const seen: SeqWireChange[] = [];

        for (let guard = 0; guard < 500; guard += 1) {
          const page = mergePullPage(lists, groups, tasks, since, limit);
          const remaining = all.filter((row) => row.seq > since).length;

          // hasMore 必须精确等于「是否还有下一行」
          expect(page.hasMore).toBe(remaining > limit);

          if (page.changes.length === 0) {
            expect(page.nextSince).toBe(since);
            expect(page.hasMore).toBe(false);
            break;
          }

          // 游标严格前进，且不超过本页最后一条
          expect(page.nextSince).toBeGreaterThan(since);
          expect(page.nextSince).toBe(page.changes[page.changes.length - 1]!.seq);
          expect(page.changes.length).toBeLessThanOrEqual(limit);

          seen.push(...page.changes);
          since = page.nextSince;

          if (!page.hasMore) break;
        }

        // 一行不少、一行不重，且整体按 seq 升序
        expect(seen).toHaveLength(total);
        expect(new Set(seen.map((change) => change.seq)).size).toBe(total);
        const seqs = seen.map((change) => change.seq);
        expect(seqs).toEqual([...seqs].sort((a, b) => a - b));

        // 实体归属与构造数据一致
        for (const row of all) {
          const found = seen.find((change) => change.seq === row.seq);
          expect(found?.entity).toBe(row.entity);
        }
      }
    }
  });
});
