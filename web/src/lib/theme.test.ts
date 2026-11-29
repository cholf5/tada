import { describe, expect, it } from 'vitest';
import {
  applyStoredTheme,
  applyTheme,
  paletteAttribute,
  readStoredThemeMode,
  readStoredThemeStyle,
  setThemeMode,
  setThemeStyle,
  styleAttribute,
  writeStoredThemeMode,
  writeStoredThemeStyle,
  type ThemeRoot,
} from './theme';

function fakeStorage(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial));
  return {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => {
      data.set(key, value);
    },
  };
}

function fakeRoot() {
  const attributes = new Map<string, string>();
  const root: ThemeRoot = {
    setAttribute: (name, value) => {
      attributes.set(name, value);
    },
    removeAttribute: (name) => {
      attributes.delete(name);
    },
  };
  return { root, attributes };
}

describe('明暗模式存储', () => {
  it('没有保存时默认跟随系统', () => {
    expect(readStoredThemeMode(fakeStorage())).toBe('system');
  });

  it('读取合法的三档值', () => {
    for (const mode of ['system', 'light', 'dark'] as const) {
      expect(readStoredThemeMode(fakeStorage({ 'tada.theme': mode }))).toBe(mode);
    }
  });

  it('非法值回退到跟随系统', () => {
    expect(readStoredThemeMode(fakeStorage({ 'tada.theme': 'blue' }))).toBe('system');
    expect(readStoredThemeMode(fakeStorage({ 'tada.theme': '' }))).toBe('system');
  });

  it('存储不可用或读取出错时回退到跟随系统', () => {
    expect(readStoredThemeMode(null)).toBe('system');
    expect(
      readStoredThemeMode({
        getItem: () => {
          throw new Error('denied');
        },
      }),
    ).toBe('system');
  });

  it('写入模式会覆盖旧值', () => {
    const storage = fakeStorage({ 'tada.theme': 'system' });
    writeStoredThemeMode('dark', storage);
    expect(readStoredThemeMode(storage)).toBe('dark');
  });

  it('写入失败不抛错', () => {
    expect(() =>
      writeStoredThemeMode('dark', {
        setItem: () => {
          throw new Error('quota');
        },
      }),
    ).not.toThrow();
  });
});

describe('风格存储', () => {
  it('没有保存时默认经典', () => {
    expect(readStoredThemeStyle(fakeStorage())).toBe('classic');
  });

  it('读取合法的两档值', () => {
    for (const style of ['classic', 'fluent'] as const) {
      expect(readStoredThemeStyle(fakeStorage({ 'tada.themeStyle': style }))).toBe(style);
    }
  });

  it('非法值回退到经典', () => {
    expect(readStoredThemeStyle(fakeStorage({ 'tada.themeStyle': 'fluent2' }))).toBe('classic');
    expect(readStoredThemeStyle(null)).toBe('classic');
    expect(
      readStoredThemeStyle({
        getItem: () => {
          throw new Error('denied');
        },
      }),
    ).toBe('classic');
  });

  it('写入风格会覆盖旧值，写入失败不抛错', () => {
    const storage = fakeStorage({ 'tada.themeStyle': 'classic' });
    writeStoredThemeStyle('fluent', storage);
    expect(readStoredThemeStyle(storage)).toBe('fluent');
    expect(() =>
      writeStoredThemeStyle('classic', {
        setItem: () => {
          throw new Error('quota');
        },
      }),
    ).not.toThrow();
  });
});

describe('调色板解析', () => {
  it('经典：跟随系统按系统偏好，日间不写 data-palette', () => {
    expect(paletteAttribute('classic', 'system', true)).toBe('classic-dark');
    expect(paletteAttribute('classic', 'system', false)).toBeNull();
    expect(paletteAttribute('classic', 'light', true)).toBeNull();
    expect(paletteAttribute('classic', 'dark', false)).toBe('classic-dark');
  });

  it('Fluent：手动模式优先于系统偏好', () => {
    expect(paletteAttribute('fluent', 'system', true)).toBe('fluent-dark');
    expect(paletteAttribute('fluent', 'system', false)).toBeNull();
    expect(paletteAttribute('fluent', 'light', true)).toBeNull();
    expect(paletteAttribute('fluent', 'dark', false)).toBe('fluent-dark');
  });

  it('风格轴：经典不写 data-style，Fluent 写', () => {
    expect(styleAttribute('classic')).toBeNull();
    expect(styleAttribute('fluent')).toBe('fluent');
  });
});

describe('套用外观', () => {
  it('经典日间不写任何属性', () => {
    const { root, attributes } = fakeRoot();
    applyTheme('classic', 'light', root, false);
    expect(attributes.has('data-style')).toBe(false);
    expect(attributes.has('data-palette')).toBe(false);
  });

  it('经典夜间只写 data-palette', () => {
    const { root, attributes } = fakeRoot();
    applyTheme('classic', 'system', root, true);
    expect(attributes.has('data-style')).toBe(false);
    expect(attributes.get('data-palette')).toBe('classic-dark');
  });

  it('Fluent 日间写 data-style，不写 data-palette', () => {
    const { root, attributes } = fakeRoot();
    applyTheme('fluent', 'system', root, false);
    expect(attributes.get('data-style')).toBe('fluent');
    expect(attributes.has('data-palette')).toBe(false);
  });

  it('Fluent 夜间两个属性都写', () => {
    const { root, attributes } = fakeRoot();
    applyTheme('fluent', 'dark', root, true);
    expect(attributes.get('data-style')).toBe('fluent');
    expect(attributes.get('data-palette')).toBe('fluent-dark');
  });

  it('从 Fluent 切回经典日间时属性全部移除', () => {
    const { root, attributes } = fakeRoot();
    applyTheme('fluent', 'dark', root, true);
    applyTheme('classic', 'light', root, false);
    expect(attributes.has('data-style')).toBe(false);
    expect(attributes.has('data-palette')).toBe(false);
  });

  it('root 为 null 时不抛错', () => {
    expect(() => applyTheme('fluent', 'dark', null, true)).not.toThrow();
  });
});

describe('保存并立即生效', () => {
  it('setThemeStyle 写入存储并同步属性，明暗沿用已存值', () => {
    const storage = fakeStorage({ 'tada.theme': 'dark' });
    const { root, attributes } = fakeRoot();
    setThemeStyle('fluent', storage, root, false);
    expect(readStoredThemeStyle(storage)).toBe('fluent');
    expect(attributes.get('data-style')).toBe('fluent');
    expect(attributes.get('data-palette')).toBe('fluent-dark');
  });

  it('setThemeMode 写入存储并同步属性，风格沿用已存值', () => {
    const storage = fakeStorage({ 'tada.themeStyle': 'fluent' });
    const { root, attributes } = fakeRoot();
    setThemeMode('light', storage, root, true);
    expect(readStoredThemeMode(storage)).toBe('light');
    expect(attributes.get('data-style')).toBe('fluent');
    expect(attributes.has('data-palette')).toBe(false);
  });

  it('applyStoredTheme 从存储读取两个选择，手动日间压过系统夜间', () => {
    const storage = fakeStorage({ 'tada.theme': 'light', 'tada.themeStyle': 'fluent' });
    const { root, attributes } = fakeRoot();
    applyStoredTheme(root, true, storage);
    expect(attributes.get('data-style')).toBe('fluent');
    expect(attributes.has('data-palette')).toBe(false);
  });

  it('存储为空时跟随系统偏好', () => {
    const { root, attributes } = fakeRoot();
    applyStoredTheme(root, true, fakeStorage());
    expect(attributes.has('data-style')).toBe(false);
    expect(attributes.get('data-palette')).toBe('classic-dark');
  });
});
