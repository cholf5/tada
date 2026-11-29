/**
 * 自定义壁纸的本地读写（wallpapers 表，单行 blob）。
 *
 * 上传的图片本体不参与同步 / 备份（壁纸是一台设备的观感），但存取要
 * 让「设置页缩略图」和「背景层」同时感知变化——这里带一个小订阅器，
 * 保存 / 移除成功后广播，两个消费处各自重取。
 */

import { WALLPAPER_CUSTOM } from '../lib/wallpaper';
import type { TadaDb, WallpaperRow } from './schema';

export function getCustomWallpaper(db: TadaDb): Promise<WallpaperRow | undefined> {
  return db.wallpapers.get(WALLPAPER_CUSTOM);
}

export async function saveCustomWallpaper(
  db: TadaDb,
  processed: { blob: Blob; mime: string },
): Promise<void> {
  await db.wallpapers.put({
    id: WALLPAPER_CUSTOM,
    mime: processed.mime,
    blob: processed.blob,
    updatedAt: new Date().toISOString(),
  });
  notifyCustomWallpaperChanged();
}

export async function clearCustomWallpaper(db: TadaDb): Promise<void> {
  await db.wallpapers.delete(WALLPAPER_CUSTOM);
  notifyCustomWallpaperChanged();
}

// 模块级订阅：设置页换图 / 移除后，背景层与缩略图即时跟随（照 prefs 的订阅模式）
const listeners = new Set<() => void>();

export function subscribeCustomWallpaper(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function notifyCustomWallpaperChanged(): void {
  for (const listener of listeners) listener();
}
