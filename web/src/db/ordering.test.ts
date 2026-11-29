import { describe, expect, it } from 'vitest';
import { keyAtEnd, keyAtStart, keyBetween, moveNeighborKeys } from '../db/ordering';

describe('fractional order key', () => {
  it('空列表生成第一个键', () => {
    expect(keyAtStart(null)).toBe('a0');
    expect(keyAtEnd(null)).toBe('a0');
  });

  it('头部插入的键比起始键小', () => {
    const first = keyAtStart(null);
    const head = keyAtStart(first);
    expect(head < first).toBe(true);
  });

  it('尾部插入的键比末尾键大', () => {
    const first = keyAtEnd(null);
    const last = keyAtEnd(first);
    expect(last > first).toBe(true);
  });

  it('中间插入的键严格落在两者之间', () => {
    const low = 'a0';
    const high = 'a1';
    const middle = keyBetween(low, high);
    expect(middle > low).toBe(true);
    expect(middle < high).toBe(true);
  });

  it('连续在头部插入始终按倒序排列', () => {
    let cursor: string | null = null;
    const inserted: string[] = [];
    for (let i = 0; i < 20; i += 1) {
      cursor = keyAtStart(cursor);
      inserted.push(cursor);
    }

    expect([...inserted].sort()).toEqual([...inserted].reverse());
    expect(new Set(inserted).size).toBe(inserted.length);
  });

  it('连续在尾部追加始终按正序排列', () => {
    let cursor: string | null = null;
    const appended: string[] = [];
    for (let i = 0; i < 20; i += 1) {
      cursor = keyAtEnd(cursor);
      appended.push(cursor);
    }

    expect([...appended].sort()).toEqual(appended);
  });
});

describe('moveNeighborKeys（右键菜单上移 / 下移）', () => {
  const zone = [
    { id: 'a', orderKey: 'a0' },
    { id: 'b', orderKey: 'a1' },
    { id: 'c', orderKey: 'a2' },
    { id: 'd', orderKey: 'a3' },
  ];

  it('上移：目标槽位是前两项之间，新键严格落在其中', () => {
    expect(moveNeighborKeys(zone, 'c', 'up')).toEqual({ previousKey: 'a0', nextKey: 'a1' });
    const moved = keyBetween('a0', 'a1');
    expect(moved > 'a0' && moved < 'a1').toBe(true);
  });

  it('下移：目标槽位是后两项之间', () => {
    expect(moveNeighborKeys(zone, 'b', 'down')).toEqual({ previousKey: 'a2', nextKey: 'a3' });
  });

  it('下移到末尾：只贴住最后一项', () => {
    expect(moveNeighborKeys(zone, 'c', 'down')).toEqual({ previousKey: 'a3', nextKey: null });
  });

  it('上移到头部：previousKey 为 null', () => {
    expect(moveNeighborKeys(zone, 'b', 'up')).toEqual({ previousKey: null, nextKey: 'a0' });
  });

  it('边界返回 null（第一位不能上移、最后一位不能下移）', () => {
    expect(moveNeighborKeys(zone, 'a', 'up')).toBeNull();
    expect(moveNeighborKeys(zone, 'd', 'down')).toBeNull();
  });

  it('单项区域内上下移都不可用；id 不在区域内也返回 null', () => {
    expect(moveNeighborKeys([zone[0]!], 'a', 'up')).toBeNull();
    expect(moveNeighborKeys([zone[0]!], 'a', 'down')).toBeNull();
    expect(moveNeighborKeys(zone, 'missing', 'up')).toBeNull();
  });
});
