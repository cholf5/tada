import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  getConfirmRequest,
  requestConfirm,
  resolveConfirm,
  subscribeConfirm,
} from './confirm';

afterEach(() => {
  // 用例中途失败时清掉未结算的请求，避免影响后面的用例
  if (getConfirmRequest()) resolveConfirm(false);
});

describe('应用内确认框状态', () => {
  it('请求打开后按确认结算 true，并清空状态', async () => {
    const answer = requestConfirm({ title: '删除任务？', message: '文案' });
    expect(getConfirmRequest()).toMatchObject({
      title: '删除任务？',
      message: '文案',
      tone: 'danger',
    });
    resolveConfirm(true);
    await expect(answer).resolves.toBe(true);
    expect(getConfirmRequest()).toBeNull();
  });

  it('取消结算 false', async () => {
    const answer = requestConfirm({ title: 't', message: 'm' });
    resolveConfirm(false);
    await expect(answer).resolves.toBe(false);
  });

  it('重复结算只生效一次', async () => {
    const answer = requestConfirm({ title: 't', message: 'm' });
    resolveConfirm(true);
    resolveConfirm(false);
    await expect(answer).resolves.toBe(true);
  });

  it('新请求把未结算的旧请求按取消处理', async () => {
    const first = requestConfirm({ title: 'A', message: 'a' });
    const second = requestConfirm({ title: 'B', message: 'b' });
    await expect(first).resolves.toBe(false);
    expect(getConfirmRequest()?.title).toBe('B');
    resolveConfirm(true);
    await expect(second).resolves.toBe(true);
  });

  it('打开 / 结算各广播一次', () => {
    const listener = vi.fn();
    const unsubscribe = subscribeConfirm(listener);
    void requestConfirm({ title: 't', message: 'm' });
    expect(listener).toHaveBeenCalledTimes(1);
    resolveConfirm(true);
    expect(listener).toHaveBeenCalledTimes(2);
    unsubscribe();
  });
});
