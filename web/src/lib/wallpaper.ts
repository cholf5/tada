/**
 * 壁纸偏好：选中的壁纸 + 可见度 + 模糊（设置页「外观」页签）。
 *
 * 只存本机（localStorage），不参与同步——与主题 / 语言同一待遇；也不塞进
 * `tada.prefs`：那里集中收布尔开关，这里存的是枚举与数值，单独一个 key、
 * 独立校验，坏数据整体回默认，不需要迁移。
 *
 * `data-wallpaper` 属性由本模块写进 <html>，CSS 据此把侧栏 / 顶栏等实色面
 * 换成半透明磨砂（见 styles.css 的壁纸分区）。index.html 的内联脚本会在
 * 首屏绘制前先读同一个 key 防闪烁——改 key 名记得同步那边。
 *
 * 纯逻辑不碰 canvas，node 环境可直接测试（Storage / 根元素参数注入）。
 */

import { isBuiltinWallpaper } from './wallpaperArt';

const KEY = 'tada.wallpaper';

/** 无壁纸：界面各层维持实色，与没有这个功能时完全一致 */
export const WALLPAPER_NONE = 'none';
/** 自定义壁纸：本体是 IndexedDB wallpapers 表里的单行 blob（db/wallpaperStore.ts） */
export const WALLPAPER_CUSTOM = 'custom';

/** 这个 id 会不会真的画出壁纸：内置注册表里的 id，或本机上传的自定义壁纸 */
export function isRenderableWallpaper(id: string): boolean {
  return id === WALLPAPER_CUSTOM || isBuiltinWallpaper(id);
}

export interface WallpaperPrefs {
  /** 内置壁纸 id（wallpaperArt.ts 注册表）、'custom' 或 'none' */
  id: string;
  /** 壁纸可见度 0-100：0 隐藏，100 完全显示 */
  visibility: number;
  /** 壁纸模糊半径 0-20（px），0 为关闭 */
  blur: number;
}

export const DEFAULT_WALLPAPER_PREFS: Readonly<WallpaperPrefs> = {
  id: WALLPAPER_NONE,
  visibility: 30,
  blur: 0,
};

type StorageLike = Pick<Storage, 'getItem' | 'setItem'>;

function defaultStorage(): StorageLike | null {
  try {
    return typeof window === 'undefined' ? null : window.localStorage;
  } catch {
    // 部分浏览器的隐私模式会直接在访问 localStorage 时抛错
    return null;
  }
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/** 读取壁纸偏好：缺字段 / 类型不对 / 坏 JSON 的部分落回默认值。 */
export function readWallpaperPrefs(
  storage: StorageLike | null = defaultStorage(),
): WallpaperPrefs {
  try {
    const raw = storage?.getItem(KEY);
    if (!raw) return { ...DEFAULT_WALLPAPER_PREFS };
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
      return { ...DEFAULT_WALLPAPER_PREFS };
    }
    const stored = parsed as Record<string, unknown>;
    const id = typeof stored.id === 'string' ? stored.id : DEFAULT_WALLPAPER_PREFS.id;
    return {
      // 未知 id（旧版本注册表变动后遗留）当作没有壁纸处理
      id: isRenderableWallpaper(id) ? id : WALLPAPER_NONE,
      visibility:
        typeof stored.visibility === 'number' && Number.isFinite(stored.visibility)
          ? clamp(stored.visibility, 0, 100)
          : DEFAULT_WALLPAPER_PREFS.visibility,
      blur:
        typeof stored.blur === 'number' && Number.isFinite(stored.blur)
          ? clamp(stored.blur, 0, 20)
          : DEFAULT_WALLPAPER_PREFS.blur,
    };
  } catch {
    return { ...DEFAULT_WALLPAPER_PREFS };
  }
}

// 模块级 store：设置页改选择 / 拖滑杆后，背景层即时跟随（照 prefs 的订阅模式）
let current = readWallpaperPrefs();
const listeners = new Set<() => void>();

/** useSyncExternalStore 的 getSnapshot：读模块缓存，保证同一次渲染内一致 */
export function getWallpaperPrefs(): Readonly<WallpaperPrefs> {
  return current;
}

export function subscribeWallpaperPrefs(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** 写偏好并广播；写失败（隐私模式、配额满）不影响本次生效。 */
export function setWallpaperPrefs(
  patch: Partial<WallpaperPrefs>,
  storage: StorageLike | null = defaultStorage(),
): void {
  const next: WallpaperPrefs = {
    id: patch.id !== undefined ? patch.id : current.id,
    visibility: clamp(patch.visibility ?? current.visibility, 0, 100),
    blur: clamp(patch.blur ?? current.blur, 0, 20),
  };
  try {
    storage?.setItem(KEY, JSON.stringify(next));
  } catch {
    // 忽略：记不住只是下次回到默认，不应该打断当前操作
  }
  const changed =
    next.id !== current.id || next.visibility !== current.visibility || next.blur !== current.blur;
  if (!changed) return;
  current = next;
  for (const listener of listeners) listener();
}

/**
 * 把壁纸开关套到 <html> 上：有壁纸时写 data-wallpaper="on"，CSS 据此把
 * 界面各层换半透明；无壁纸移除属性，样式回到实色缺省。照 applyTheme 的
 * 注入模式，根元素与当前值都可参数化以便测试。
 */
export function applyWallpaperDocument(
  root:
    | { setAttribute(name: string, value: string): void; removeAttribute(name: string): void }
    | null = typeof document === 'undefined' ? null : document.documentElement,
  prefs: WallpaperPrefs = current,
): void {
  if (!root) return;
  if (isRenderableWallpaper(prefs.id)) {
    root.setAttribute('data-wallpaper', 'on');
  } else {
    root.removeAttribute('data-wallpaper');
  }
}
