import { useSyncExternalStore } from 'react';
import { getAutoToday, subscribeAutoToday } from '../lib/myday';

/**
 * 「在我的一天中显示今天截止的任务」开关（只存本机）。
 *
 * 设置页与我的一天视图、侧栏计数共用同一份订阅：设置里切换后所有订阅方
 * 立即拿到新值，不需要各自的 localStorage 轮询。
 */
export function useAutoToday(): boolean {
  return useSyncExternalStore(subscribeAutoToday, getAutoToday, getAutoToday);
}
