import { useEffect, useState, useSyncExternalStore } from 'react';
import { getCustomWallpaper, subscribeCustomWallpaper } from '../db/wallpaperStore';
import type { TadaDb } from '../db/schema';
import {
  getWallpaperPrefs,
  subscribeWallpaperPrefs,
  type WallpaperPrefs,
} from '../lib/wallpaper';

/**
 * 壁纸偏好（只存本机）。
 *
 * 设置页与背景层共用同一份订阅：设置里换壁纸 / 拖滑杆后背景层立即跟随，
 * 不需要各自的 localStorage 轮询。
 */
export function useWallpaper(): Readonly<WallpaperPrefs> {
  return useSyncExternalStore(subscribeWallpaperPrefs, getWallpaperPrefs, getWallpaperPrefs);
}

/**
 * 当前生效的明暗（canvas 壁纸用它挑日间 / 夜间配色）。
 *
 * 不重新实现 matchMedia 解析，直接观察 theme.ts 写在 <html> 上的
 * data-palette 属性：它就是明暗解析的唯一结果，手动锁定与跟随系统
 * 的切换都会经过它。
 */
export function useResolvedDark(): boolean {
  const [dark, setDark] = useState(
    () =>
      typeof document !== 'undefined' &&
      (document.documentElement.getAttribute('data-palette') ?? '').endsWith('-dark'),
  );

  useEffect(() => {
    const root = document.documentElement;
    const update = () => {
      setDark((root.getAttribute('data-palette') ?? '').endsWith('-dark'));
    };
    update();
    const observer = new MutationObserver(update);
    observer.observe(root, { attributes: true, attributeFilter: ['data-palette'] });
    return () => observer.disconnect();
  }, []);

  return dark;
}

/**
 * 自定义壁纸的 objectURL：blob 变化（上传 / 移除）与组件卸载时 revoke，
 * 照 BrandingCard 的对象 URL 生命周期管理。
 */
export function useCustomWallpaperUrl(db: TadaDb): string | null {
  const [version, setVersion] = useState(0);
  const [url, setUrl] = useState<string | null>(null);

  useEffect(() => subscribeCustomWallpaper(() => setVersion((v) => v + 1)), []);

  useEffect(() => {
    let cancelled = false;
    let objectUrl: string | null = null;
    void getCustomWallpaper(db).then((row) => {
      if (cancelled) return;
      if (row) {
        objectUrl = URL.createObjectURL(row.blob);
        setUrl(objectUrl);
      } else {
        setUrl(null);
      }
    });
    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [db, version]);

  return url;
}
