import { LIMITS } from '@tada/shared';
import { useRef, useState, type FormEvent } from 'react';
import { useI18n } from '../hooks/useI18n';
import type { AppActions } from '../state/actions';
import { Icon } from './icons';

/** 单列表页的快速添加：回车创建、清空、保持焦点 */
export function QuickAdd({
  listId,
  actions,
  myDay = false,
}: {
  listId: string;
  actions: AppActions;
  /** 我的一天模式：创建的任务落进指定列表并自动加入今天 */
  myDay?: boolean;
}) {
  const { t } = useI18n();
  const [title, setTitle] = useState('');
  const inputRef = useRef<HTMLInputElement | null>(null);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const value = title.trim();
    if (!value) return;
    setTitle('');
    await actions.createTask(listId, value, myDay ? { myDay: true } : undefined);
    inputRef.current?.focus();
  };

  return (
    <form className="quick-add" onSubmit={submit}>
      <span className="quick-add-icon" aria-hidden="true">
        <Icon name="plus" size={18} />
      </span>
      <input
        ref={inputRef}
        value={title}
        maxLength={LIMITS.taskTitle}
        onChange={(event) => setTitle(event.target.value)}
        placeholder={myDay ? t('quickAdd.mydayPlaceholder') : t('quickAdd.placeholder')}
        aria-label={myDay ? t('quickAdd.mydayAria') : t('quickAdd.aria')}
        autoComplete="off"
      />
    </form>
  );
}
