import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  DEFAULT_WALLPAPER_PREFS,
  WALLPAPER_NONE,
  applyWallpaperDocument,
  getWallpaperPrefs,
  readWallpaperPrefs,
  setWallpaperPrefs,
  subscribeWallpaperPrefs,
} from './wallpaper';

/** 内存版 Storage：只实现壁纸偏好用到的两个方法 */
function makeStorage(): Pick<Storage, 'getItem' | 'setItem'> {
  const map = new Map<string, string>();
  return {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => void map.set(key, value),
  };
}

describe('readWallpaperPrefs', () => {
  it('没有存储时返回全默认值', () => {
    expect(readWallpaperPrefs(null)).toEqual(DEFAULT_WALLPAPER_PREFS);
  });

  it('合法 JSON 覆盖对应字段，其余保持默认', () => {
    const storage = makeStorage();
    storage.setItem(
      'tada.wallpaper',
      JSON.stringify({ id: 'aurora', visibility: 80, blur: 6 }),
    );
    expect(readWallpaperPrefs(storage)).toEqual({ id: 'aurora', visibility: 80, blur: 6 });
  });

  it('未知 id 回落为无壁纸，越界数值被 clamp', () => {
    const storage = makeStorage();
    storage.setItem(
      'tada.wallpaper',
      JSON.stringify({ id: 'no-such-art', visibility: 999, blur: -3 }),
    );
    expect(readWallpaperPrefs(storage)).toEqual({
      id: WALLPAPER_NONE,
      visibility: 100,
      blur: 0,
    });
  });

  it('类型不对的字段落回默认，坏 JSON 整体落回默认', () => {
    const badType = makeStorage();
    badType.setItem('tada.wallpaper', JSON.stringify({ id: 42, visibility: 'half' }));
    expect(readWallpaperPrefs(badType)).toEqual(DEFAULT_WALLPAPER_PREFS);

    const broken = makeStorage();
    broken.setItem('tada.wallpaper', '{oops');
    expect(readWallpaperPrefs(broken)).toEqual(DEFAULT_WALLPAPER_PREFS);

    const notObject = makeStorage();
    notObject.setItem('tada.wallpaper', JSON.stringify(['dune']));
    expect(readWallpaperPrefs(notObject)).toEqual(DEFAULT_WALLPAPER_PREFS);
  });
});

describe('setWallpaperPrefs / getWallpaperPrefs', () => {
  beforeEach(() => {
    // 回到默认态：node 环境没有 window，storage 为 null 时 setPrefs 只改内存
    setWallpaperPrefs({ ...DEFAULT_WALLPAPER_PREFS }, null);
  });

  it('写入后 getWallpaperPrefs 立即生效并落盘', () => {
    const storage = makeStorage();
    setWallpaperPrefs({ id: 'dune', blur: 4 }, storage);
    expect(getWallpaperPrefs().id).toBe('dune');
    expect(getWallpaperPrefs().blur).toBe(4);
    expect(JSON.parse(storage.getItem('tada.wallpaper')!)).toMatchObject({
      id: 'dune',
      blur: 4,
    });
  });

  it('补丁只改指定字段，其余保留', () => {
    setWallpaperPrefs({ id: 'ridge' }, null);
    setWallpaperPrefs({ visibility: 55 }, null);
    expect(getWallpaperPrefs()).toEqual({ id: 'ridge', visibility: 55, blur: 0 });
  });

  it('值没变化时不广播 listener', () => {
    const listener = vi.fn();
    const unsubscribe = subscribeWallpaperPrefs(listener);
    setWallpaperPrefs({ id: getWallpaperPrefs().id }, null);
    expect(listener).not.toHaveBeenCalled();
    setWallpaperPrefs({ id: 'quartz' }, null);
    expect(listener).toHaveBeenCalledTimes(1);
    unsubscribe();
  });
});

describe('applyWallpaperDocument', () => {
  beforeEach(() => {
    setWallpaperPrefs({ ...DEFAULT_WALLPAPER_PREFS }, null);
  });

  function makeRoot(): { attrs: Map<string, string>; setAttribute: (n: string, v: string) => void; removeAttribute: (n: string) => void } {
    const attrs = new Map<string, string>();
    return {
      attrs,
      setAttribute: (name, value) => void attrs.set(name, value),
      removeAttribute: (name) => void attrs.delete(name),
    };
  }

  it('有壁纸时写 data-wallpaper="on"，无壁纸移除属性', () => {
    const root = makeRoot();
    setWallpaperPrefs({ id: 'cloud' }, null);
    applyWallpaperDocument(root);
    expect(root.attrs.get('data-wallpaper')).toBe('on');

    setWallpaperPrefs({ id: WALLPAPER_NONE }, null);
    applyWallpaperDocument(root);
    expect(root.attrs.has('data-wallpaper')).toBe(false);
  });

  it('未知 id 不算有壁纸', () => {
    const root = makeRoot();
    applyWallpaperDocument(root, { id: 'no-such-art', visibility: 30, blur: 0 });
    expect(root.attrs.has('data-wallpaper')).toBe(false);
  });
});
