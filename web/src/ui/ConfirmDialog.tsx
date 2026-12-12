import {
  useEffect,
  useRef,
  useSyncExternalStore,
  type KeyboardEvent as ReactKeyboardEvent,
} from 'react';
import { createPortal } from 'react-dom';
import { useI18n } from '../hooks/useI18n';
import { getConfirmRequest, resolveConfirm, subscribeConfirm } from '../lib/confirm';
import { Icon } from './icons';

/**
 * 唯一的应用内确认框：删除任务 / 列表 / 分组、级联完成、解除配对共用。
 *
 * - 请求来自 lib/confirm 的模块级 store，这里只负责渲染和交互；
 * - portal 到 document.body，不受侧栏 / 详情面板的 overflow 与层叠上下文裁剪；
 * - 打开时锁背景滚动、焦点落在「取消」（破坏性操作的安全落点），关闭后还原；
 * - Escape / 点击遮罩 = 取消，Tab 只在两个按钮之间循环。
 */
export function ConfirmDialogHost() {
  const request = useSyncExternalStore(subscribeConfirm, getConfirmRequest, getConfirmRequest);
  const { t } = useI18n();
  const cancelRef = useRef<HTMLButtonElement | null>(null);
  const acceptRef = useRef<HTMLButtonElement | null>(null);
  const lastFocusedRef = useRef<HTMLElement | null>(null);

  // 打开时记住来源焦点、锁滚动、聚焦取消；关闭 / 切换请求时原样恢复。
  // request 为 null 时整个组件不渲染 portal，所以依赖只会随「换了一问」变化。
  useEffect(() => {
    if (!request) return;
    lastFocusedRef.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    cancelRef.current?.focus();
    return () => {
      document.body.style.overflow = previousOverflow;
      lastFocusedRef.current?.focus();
    };
  }, [request]);

  if (!request) return null;

  const danger = request.tone === 'danger';
  const icon = request.icon ?? (danger ? 'trash' : 'check');
  const confirmLabel = request.confirmLabel ?? t('common.delete');
  const cancelLabel = request.cancelLabel ?? t('common.cancel');

  const handleKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Escape') {
      // 拦断传播：别让底下的详情面板 / 抽屉把这次 Escape 也处理掉
      event.preventDefault();
      event.stopPropagation();
      resolveConfirm(false);
      return;
    }
    if (event.key !== 'Tab') return;
    const first = cancelRef.current;
    const last = acceptRef.current;
    if (!first || !last) return;
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  };

  return createPortal(
    <div
      className="confirm-overlay"
      // 只认遮罩本身：卡片内按下不关，避免拖选文案时误触
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) resolveConfirm(false);
      }}
    >
      <div
        className="confirm-card"
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="confirm-title"
        aria-describedby="confirm-message"
        onKeyDown={handleKeyDown}
      >
        <span className={`confirm-icon${danger ? ' is-danger' : ''}`} aria-hidden="true">
          <Icon name={icon} size={22} />
        </span>
        <h2 id="confirm-title" className="confirm-title">
          {request.title}
        </h2>
        <p id="confirm-message" className="confirm-message">
          {request.message}
        </p>
        <div className="confirm-actions">
          <button
            ref={cancelRef}
            type="button"
            className="btn confirm-cancel"
            onClick={() => resolveConfirm(false)}
          >
            {cancelLabel}
          </button>
          <button
            ref={acceptRef}
            type="button"
            className={`btn confirm-accept${danger ? ' is-danger' : ''}`}
            onClick={() => resolveConfirm(true)}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
