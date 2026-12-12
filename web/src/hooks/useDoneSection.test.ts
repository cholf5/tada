import { describe, expect, it } from 'vitest';
import { isSelectedTaskHidden } from './useDoneSection';

describe('isSelectedTaskHidden', () => {
  const doneIds = ['a', 'b'];

  it('已完成区收起且选中任务在里面时提示', () => {
    expect(isSelectedTaskHidden(doneIds, 'a', false)).toBe(true);
  });

  it('已完成区展开后不再提示（任务行自身会高亮）', () => {
    expect(isSelectedTaskHidden(doneIds, 'a', true)).toBe(false);
  });

  it('没有选中任务或选中的任务不在已完成区时不提示', () => {
    expect(isSelectedTaskHidden(doneIds, null, false)).toBe(false);
    expect(isSelectedTaskHidden(doneIds, 'c', false)).toBe(false);
  });
});
