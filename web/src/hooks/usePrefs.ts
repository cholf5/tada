import { useSyncExternalStore } from 'react';
import { getPrefs, subscribePrefs } from '../lib/prefs';
import type { Prefs } from '../lib/prefs';

/**
 * 行为偏好（只存本机）。
 *
 * 设置页与视图 / 侧栏 / 快捷操作共用同一份订阅：设置里切换后所有订阅方
 * 立即拿到新值，不需要各自的 localStorage 轮询。
 */
export function usePrefs(): Readonly<Prefs> {
  return useSyncExternalStore(subscribePrefs, getPrefs, getPrefs);
}
