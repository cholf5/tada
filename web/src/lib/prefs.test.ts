import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  DEFAULT_PREFS,
  confirmDelete,
  getPrefs,
  readPrefs,
  setPrefs,
  subscribePrefs,
} from './prefs';

/** 内存版 Storage：只实现 prefs 用到的两个方法 */
function makeStorage(): Pick<Storage, 'getItem' | 'setItem'> {
  const map = new Map<string, string>();
  return {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => void map.set(key, value),
  };
}

describe('readPrefs', () => {
  it('没有存储时返回全默认值', () => {
    expect(readPrefs(null)).toEqual(DEFAULT_PREFS);
  });

  it('合法 JSON 与默认值浅合并：只覆盖写过的字段', () => {
    const storage = makeStorage();
    storage.setItem('tada.prefs', JSON.stringify({ hideEmptySmartLists: true }));
    const prefs = readPrefs(storage);
    expect(prefs.hideEmptySmartLists).toBe(true);
    expect(prefs.confirmDelete).toBe(DEFAULT_PREFS.confirmDelete);
    expect(prefs.smartImportant).toBe(DEFAULT_PREFS.smartImportant);
  });

  it('类型不对的字段落回默认，坏 JSON 整体落回默认', () => {
    const badType = makeStorage();
    badType.setItem('tada.prefs', JSON.stringify({ confirmDelete: 'yes', smartAll: false }));
    expect(readPrefs(badType).confirmDelete).toBe(DEFAULT_PREFS.confirmDelete);
    expect(readPrefs(badType).smartAll).toBe(false);

    const broken = makeStorage();
    broken.setItem('tada.prefs', '{oops');
    expect(readPrefs(broken)).toEqual(DEFAULT_PREFS);

    const notObject = makeStorage();
    notObject.setItem('tada.prefs', JSON.stringify(['x']));
    expect(readPrefs(notObject)).toEqual(DEFAULT_PREFS);
  });
});

describe('setPrefs / getPrefs', () => {
  beforeEach(() => {
    // 回到默认态：node 环境没有 window，storage 为 null 时 setPrefs 只改内存
    setPrefs({ ...DEFAULT_PREFS }, null);
  });

  it('写入后 getPrefs 立即生效并落盘', () => {
    const storage = makeStorage();
    setPrefs({ completionSound: false }, storage);
    expect(getPrefs().completionSound).toBe(false);
    expect(JSON.parse(storage.getItem('tada.prefs')!)).toMatchObject({ completionSound: false });
  });

  it('值没变化时不广播 listener', () => {
    const listener = vi.fn();
    const unsubscribe = subscribePrefs(listener);
    setPrefs({ confirmDelete: getPrefs().confirmDelete }, null);
    expect(listener).not.toHaveBeenCalled();
    setPrefs({ confirmDelete: !getPrefs().confirmDelete }, null);
    expect(listener).toHaveBeenCalledTimes(1);
    unsubscribe();
  });
});

describe('confirmDelete', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    setPrefs({ confirmDelete: DEFAULT_PREFS.confirmDelete }, null);
  });

  it('开关关闭时不弹框直接放行', () => {
    setPrefs({ confirmDelete: false }, null);
    const spy = vi.fn();
    vi.stubGlobal('window', { confirm: spy });
    expect(confirmDelete('删除？')).toBe(true);
    expect(spy).not.toHaveBeenCalled();
  });

  it('开关开启时转给 window.confirm', () => {
    setPrefs({ confirmDelete: true }, null);
    const spy = vi.fn(() => false);
    vi.stubGlobal('window', { confirm: spy });
    expect(confirmDelete('删除？')).toBe(false);
    expect(spy).toHaveBeenCalledWith('删除？');
  });
});
