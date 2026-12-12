/**
 * 应用内确认框的请求状态（替代 window.confirm）。
 *
 * 和 prefs / 主题一样是模块级 store：调用方 requestConfirm() 拿到一个 Promise，
 * <ConfirmDialogHost> 订阅同一份状态并渲染唯一的确认框；用户确认、取消、
 * 点击遮罩或按 Escape 时由 resolveConfirm() 结算。
 *
 * 纯状态，不碰 DOM 和 React，node 环境可直接测试（UI 见 ui/ConfirmDialog.tsx）。
 */

export type ConfirmTone = 'danger' | 'default';

/** 图标取 ui/icons 里已有的几个名字，具体渲染由 UI 层负责 */
export type ConfirmIcon = 'trash' | 'check' | 'close';

export interface ConfirmOptions {
  title: string;
  message: string;
  /** 不传时 UI 层按当前语言填「删除」/「取消」 */
  confirmLabel?: string;
  cancelLabel?: string;
  /** 危险操作用 danger（红色图标与主按钮），其余用 default */
  tone?: ConfirmTone;
  icon?: ConfirmIcon;
}

export interface ConfirmRequest {
  id: number;
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  tone: ConfirmTone;
  icon?: ConfirmIcon;
}

let nextId = 1;
let current: ConfirmRequest | null = null;
let pending: ((approved: boolean) => void) | null = null;
const listeners = new Set<() => void>();

function emit(): void {
  for (const listener of listeners) listener();
}

/** useSyncExternalStore 的 getSnapshot：无请求时返回稳定的 null */
export function getConfirmRequest(): ConfirmRequest | null {
  return current;
}

export function subscribeConfirm(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/**
 * 打开确认框并等待结果。
 * 同时只存在一个：新的请求把尚未结算的旧请求按「取消」处理，避免悬挂的 Promise。
 */
export function requestConfirm(options: ConfirmOptions): Promise<boolean> {
  if (pending) resolveConfirm(false);
  return new Promise<boolean>((resolve) => {
    pending = resolve;
    current = {
      id: nextId++,
      title: options.title,
      message: options.message,
      confirmLabel: options.confirmLabel,
      cancelLabel: options.cancelLabel,
      tone: options.tone ?? 'danger',
      icon: options.icon,
    };
    emit();
  });
}

/** 结算当前确认框；没有待处理请求时忽略（重复点击等竞态）。 */
export function resolveConfirm(approved: boolean): void {
  if (!pending) return;
  const resolve = pending;
  pending = null;
  current = null;
  emit();
  resolve(approved);
}
