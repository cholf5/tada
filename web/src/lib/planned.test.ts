import { describe, expect, it } from 'vitest';
import type { TaskRow } from '../db/schema';
import { groupPlannedTasks } from './planned';

/** 2026-03-04 是周三；2026-03-07 是周六；2026-03-08 是周日；2026-03-09 是周一（已用 node 核实）。 */
const WEDNESDAY = '2026-03-04';
const SATURDAY = '2026-03-07';
const SUNDAY = '2026-03-08';
const MONDAY = '2026-03-09';

let seq = 0;

function makeTask(overrides: Partial<TaskRow> = {}): TaskRow {
  seq += 1;
  const id = overrides.id ?? `task-${seq}`;
  return {
    id,
    listId: 'list-1',
    parentId: null,
    title: `任务 ${id}`,
    notes: null,
    done: 0,
    doneAt: null,
    dueAt: null,
    orderKey: `a${String(seq).padStart(3, '0')}`,
    hlc: '2026-01-01T00:00:00.000Z',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    deleted: 0,
    remote: 0,
    ...overrides,
  };
}

describe('计划内分组', () => {
  it('五组各自归类，组间顺序固定', () => {
    const groups = groupPlannedTasks(
      [
        makeTask({ id: 'future', dueAt: '2026-03-12' }),
        makeTask({ id: 'week-end', dueAt: '2026-03-08' }),
        makeTask({ id: 'week', dueAt: '2026-03-07' }),
        makeTask({ id: 'tomorrow', dueAt: '2026-03-05' }),
        makeTask({ id: 'today', dueAt: WEDNESDAY }),
        makeTask({ id: 'overdue', dueAt: '2026-03-03' }),
      ],
      WEDNESDAY,
    );

    expect(groups.map((group) => group.key)).toEqual([
      'overdue',
      'today',
      'tomorrow',
      'thisWeek',
      'later',
    ]);
    expect(groups[0]!.tasks.map((task) => task.id)).toEqual(['overdue']);
    expect(groups[1]!.tasks.map((task) => task.id)).toEqual(['today']);
    expect(groups[2]!.tasks.map((task) => task.id)).toEqual(['tomorrow']);
    // 本周 = (明天, 本周日]，2026-03-08 周日是本周最后一天
    expect(groups[3]!.tasks.map((task) => task.id)).toEqual(['week', 'week-end']);
    expect(groups[4]!.tasks.map((task) => task.id)).toEqual(['future']);
  });

  it('今天是周日：本周日就是今天，明天（下周一）归「以后」，本周组为空', () => {
    const groups = groupPlannedTasks(
      [
        makeTask({ id: 'tomorrow', dueAt: '2026-03-09' }),
        makeTask({ id: 'today', dueAt: SUNDAY }),
        makeTask({ id: 'overdue', dueAt: '2026-03-07' }),
      ],
      SUNDAY,
    );

    expect(groups.map((group) => group.key)).toEqual(['overdue', 'today', 'later']);
    expect(groups[2]!.tasks.map((task) => task.id)).toEqual(['tomorrow']);
  });

  it('今天是周六：明天即本周日，仍归「明天」而不是「本周」', () => {
    const groups = groupPlannedTasks(
      [
        makeTask({ id: 'next-monday', dueAt: '2026-03-09' }),
        makeTask({ id: 'sunday', dueAt: SUNDAY }),
        makeTask({ id: 'overdue', dueAt: '2026-03-06' }),
      ],
      SATURDAY,
    );

    expect(groups.map((group) => group.key)).toEqual(['overdue', 'tomorrow', 'later']);
    expect(groups[1]!.tasks.map((task) => task.id)).toEqual(['sunday']);
    expect(groups[2]!.tasks.map((task) => task.id)).toEqual(['next-monday']);
  });

  it('今天是周一：本周日（六天后）算本周，下周一算以后', () => {
    const groups = groupPlannedTasks(
      [
        makeTask({ id: 'next-monday', dueAt: '2026-03-16' }),
        makeTask({ id: 'sunday', dueAt: '2026-03-15' }),
        makeTask({ id: 'tomorrow', dueAt: '2026-03-10' }),
      ],
      MONDAY,
    );

    expect(groups.map((group) => group.key)).toEqual(['tomorrow', 'thisWeek', 'later']);
    expect(groups[1]!.tasks.map((task) => task.id)).toEqual(['sunday']);
    expect(groups[2]!.tasks.map((task) => task.id)).toEqual(['next-monday']);
  });

  it('无截止日期、已完成、子任务、已删除的任务先被过滤', () => {
    const groups = groupPlannedTasks(
      [
        makeTask({ id: 'no-due', dueAt: null }),
        makeTask({ id: 'done', dueAt: '2026-03-03', done: 1 }),
        makeTask({ id: 'subtask', dueAt: '2026-03-03', parentId: 'task-1' }),
        makeTask({ id: 'deleted', dueAt: '2026-03-03', deleted: 1 }),
        makeTask({ id: 'kept', dueAt: '2026-03-03' }),
      ],
      WEDNESDAY,
    );

    expect(groups.map((group) => group.key)).toEqual(['overdue']);
    expect(groups[0]!.tasks.map((task) => task.id)).toEqual(['kept']);
  });

  it('空组不出现：只有逾期和以后时键序仍然固定', () => {
    const groups = groupPlannedTasks(
      [
        makeTask({ id: 'future', dueAt: '2027-01-01' }),
        makeTask({ id: 'overdue', dueAt: '2026-01-01' }),
      ],
      WEDNESDAY,
    );

    expect(groups.map((group) => group.key)).toEqual(['overdue', 'later']);
  });

  it('输入为空时返回空数组', () => {
    expect(groupPlannedTasks([], WEDNESDAY)).toEqual([]);
  });

  it('组内按 dueAt 升序、再按 orderKey 排列', () => {
    const groups = groupPlannedTasks(
      [
        makeTask({ id: 'b', dueAt: '2026-03-03', orderKey: 'm' }),
        makeTask({ id: 'a', dueAt: '2026-03-02', orderKey: 'z' }),
        makeTask({ id: 'd', dueAt: '2026-03-03', orderKey: 'b' }),
        makeTask({ id: 'c', dueAt: '2026-03-03', orderKey: 'q' }),
      ],
      WEDNESDAY,
    );

    expect(groups[0]!.tasks.map((task) => task.id)).toEqual(['a', 'd', 'b', 'c']);
  });

  it('dueAt 与 orderKey 都相同时保持输入顺序（排序稳定）', () => {
    const first = makeTask({ id: 'first', dueAt: '2026-03-03', orderKey: 'same' });
    const second = makeTask({ id: 'second', dueAt: '2026-03-03', orderKey: 'same' });
    const groups = groupPlannedTasks([second, first], WEDNESDAY);

    expect(groups[0]!.tasks.map((task) => task.id)).toEqual(['second', 'first']);
  });
});
