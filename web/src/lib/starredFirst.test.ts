import { describe, expect, it } from 'vitest';
import { sortStarredFirst } from './starredFirst';

/** 只要 Pick 出来的两个字段，其余行字段与排序无关；starred 取值与行上的 Flag 一致 */
const row = (id: string, orderKey: string, starred: 0 | 1 | undefined = undefined) => ({
  id,
  orderKey,
  starred,
});

describe('sortStarredFirst', () => {
  it('关闭时保持原顺序，返回副本而不是原数组', () => {
    const rows = [row('a', 'a2'), row('b', 'a1'), row('c', 'a3', 1)];
    const sorted = sortStarredFirst(rows, false);
    expect(sorted.map((r) => r.id)).toEqual(['a', 'b', 'c']);
    expect(sorted).not.toBe(rows);
    expect(rows.map((r) => r.id)).toEqual(['a', 'b', 'c']);
  });

  it('开启时星标在前、未星标在后，组内都按 orderKey', () => {
    const rows = [
      row('a', 'a2'),
      row('b', 'a1'),
      row('s2', 'b2', 1),
      row('s1', 'b1', 1),
      row('c', 'a3'),
    ];
    expect(sortStarredFirst(rows, true).map((r) => r.id)).toEqual([
      's1',
      's2',
      'b',
      'a',
      'c',
    ]);
  });

  it('缺 starred 字段的旧行按未星标处理', () => {
    const rows = [row('a', 'a1', undefined), row('s1', 'z9', undefined), row('b', 'a2', 0)];
    expect(sortStarredFirst(rows, true).map((r) => r.id)).toEqual(['a', 'b', 's1']);
  });
});
