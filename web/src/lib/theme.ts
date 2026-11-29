/**
 * 外观：风格（经典 / Fluent）× 明暗（跟随系统 / 日间 / 夜间）。
 *
 * 两个选择都只保存在本机（localStorage），不参与同步：同一个人的不同设备
 * 可能处在不同光线环境和审美习惯里，没必要互相覆盖。
 *
 * 运行时把「风格 × 明暗 × 系统偏好」解析后写到 <html> 上：
 * - data-style="fluent"：风格轴，缺省即经典；主题的组件覆盖按它作用域。
 * - data-palette="classic-dark|fluent-dark"：夜间调色板，缺省即日间
 *   （日间样式由 :root 缺省或 data-style 承载）。每个调色板在 themes/
 *   下只定义一次。
 *
 * 「跟随系统」由 JS 解析（matchMedia）：main.tsx 监听系统切换重新套用，
 * index.html 的内联脚本在首屏绘制前先算一遍，避免闪烁。
 */

export type ThemeMode = 'system' | 'light' | 'dark';

export type ThemeStyle = 'classic' | 'fluent';

/** 实际生效的明暗 */
export type ResolvedTheme = 'light' | 'dark';

/** 解析出的夜间调色板；日间是缺省值，不写 data-palette。 */
export type ThemePalette = 'classic-dark' | 'fluent-dark';

/** 与 index.html 内联脚本里的键保持一致；改这里记得同步改那边。 */
const MODE_KEY = 'tada.theme';
const STYLE_KEY = 'tada.themeStyle';

type ReadableStorage = Pick<Storage, 'getItem'>;
type WritableStorage = Pick<Storage, 'setItem'>;
/** 既要写又要读的场合（保存选择后立即重新解析另一根轴）。 */
type StorageLike = ReadableStorage & WritableStorage;

export interface ThemeRoot {
  setAttribute(name: string, value: string): void;
  removeAttribute(name: string): void;
}

function isThemeMode(value: unknown): value is ThemeMode {
  return value === 'system' || value === 'light' || value === 'dark';
}

function isThemeStyle(value: unknown): value is ThemeStyle {
  return value === 'classic' || value === 'fluent';
}

function defaultStorage(): (ReadableStorage & WritableStorage) | null {
  try {
    return typeof window === 'undefined' ? null : window.localStorage;
  } catch {
    // 部分浏览器的隐私模式会直接在访问 localStorage 时抛错
    return null;
  }
}

/** 读取本机保存的明暗模式；没有、读不到或值不合法时回退到跟随系统。 */
export function readStoredThemeMode(
  storage: ReadableStorage | null = defaultStorage(),
): ThemeMode {
  try {
    const value = storage?.getItem(MODE_KEY);
    return isThemeMode(value) ? value : 'system';
  } catch {
    return 'system';
  }
}

/** 记住明暗选择；写失败（隐私模式、配额满）不影响本次生效。 */
export function writeStoredThemeMode(
  mode: ThemeMode,
  storage: WritableStorage | null = defaultStorage(),
): void {
  try {
    storage?.setItem(MODE_KEY, mode);
  } catch {
    // 忽略：选择记不住只是下次回到默认，不应该打断当前操作
  }
}

/** 读取本机保存的风格；没有、读不到或值不合法时回退到经典。 */
export function readStoredThemeStyle(
  storage: ReadableStorage | null = defaultStorage(),
): ThemeStyle {
  try {
    const value = storage?.getItem(STYLE_KEY);
    return isThemeStyle(value) ? value : 'classic';
  } catch {
    return 'classic';
  }
}

/** 记住风格选择；写失败不影响本次生效。 */
export function writeStoredThemeStyle(
  style: ThemeStyle,
  storage: WritableStorage | null = defaultStorage(),
): void {
  try {
    storage?.setItem(STYLE_KEY, style);
  } catch {
    // 忽略：同上，选择记不住只是下次回到默认
  }
}

/** 当前系统是否偏好深色；无 window（测试 / SSR）时按日间处理。 */
export function systemPrefersDark(): boolean {
  try {
    return (
      typeof window !== 'undefined' &&
      !!window.matchMedia?.('(prefers-color-scheme: dark)').matches
    );
  } catch {
    return false;
  }
}

/** 风格轴写到 <html> 的值：经典不写属性，交给缺省样式。 */
export function styleAttribute(style: ThemeStyle): 'fluent' | null {
  return style === 'fluent' ? 'fluent' : null;
}

/** 解析夜间调色板；日间返回 null 表示不写 data-palette（交给缺省样式）。 */
export function paletteAttribute(
  style: ThemeStyle,
  mode: ThemeMode,
  prefersDark: boolean,
): ThemePalette | null {
  const resolved: ResolvedTheme = mode === 'system' ? (prefersDark ? 'dark' : 'light') : mode;
  return resolved === 'dark' ? `${style}-dark` : null;
}

/** 把风格与调色板套到 <html> 上；缺省值移除属性，交给 CSS 的 :root 缺省。 */
export function applyTheme(
  style: ThemeStyle,
  mode: ThemeMode,
  root: ThemeRoot | null = typeof document === 'undefined'
    ? null
    : document.documentElement,
  prefersDark: boolean = systemPrefersDark(),
): void {
  if (!root) return;
  const styleValue = styleAttribute(style);
  if (styleValue) {
    root.setAttribute('data-style', styleValue);
  } else {
    root.removeAttribute('data-style');
  }
  const paletteValue = paletteAttribute(style, mode, prefersDark);
  if (paletteValue) {
    root.setAttribute('data-palette', paletteValue);
  } else {
    root.removeAttribute('data-palette');
  }
}

/** 读取本机两个选择并立即生效。 */
export function applyStoredTheme(
  root: ThemeRoot | null = typeof document === 'undefined'
    ? null
    : document.documentElement,
  prefersDark: boolean = systemPrefersDark(),
  storage: ReadableStorage | null = defaultStorage(),
): void {
  applyTheme(readStoredThemeStyle(storage), readStoredThemeMode(storage), root, prefersDark);
}

/** 保存明暗选择到本机并立即生效。 */
export function setThemeMode(
  mode: ThemeMode,
  storage: StorageLike | null = defaultStorage(),
  root: ThemeRoot | null = typeof document === 'undefined'
    ? null
    : document.documentElement,
  prefersDark: boolean = systemPrefersDark(),
): void {
  writeStoredThemeMode(mode, storage);
  applyTheme(readStoredThemeStyle(storage), mode, root, prefersDark);
}

/** 保存风格选择到本机并立即生效。 */
export function setThemeStyle(
  style: ThemeStyle,
  storage: StorageLike | null = defaultStorage(),
  root: ThemeRoot | null = typeof document === 'undefined'
    ? null
    : document.documentElement,
  prefersDark: boolean = systemPrefersDark(),
): void {
  writeStoredThemeStyle(style, storage);
  applyTheme(style, readStoredThemeMode(storage), root, prefersDark);
}
