import { describe, expect, it } from 'vitest';
import { addedTaskIds } from './useEnteringIds';

describe('任务进入列表判定', () => {
  it('首次拿到数据只做种子，不算进入', () => {
    expect(addedTaskIds(null, ['a', 'b'])).toEqual([]);
  });

  it('只挑出上一次没有的 id', () => {
    expect(addedTaskIds(new Set(['a']), ['a', 'b'])).toEqual(['b']);
  });

  it('空列表里出现第一个任务算进入', () => {
    expect(addedTaskIds(new Set(), ['a'])).toEqual(['a']);
  });

  it('顺序变化不算进入', () => {
    expect(addedTaskIds(new Set(['a', 'b']), ['b', 'a'])).toEqual([]);
  });

  it('任务离开后再次回来算进入', () => {
    expect(addedTaskIds(new Set(['b']), ['a', 'b'])).toEqual(['a']);
  });
});
