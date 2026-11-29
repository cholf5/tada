import { LIMITS } from '@tada/shared';
import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { useI18n } from '../hooks/useI18n';
import { markdownIndent, markdownListEnter, type TextareaEdit } from '../lib/markdownInput';
import { MarkdownView } from './MarkdownView';

/**
 * 详情里的备注编辑器：GitHub 式「写入 / 预览」两态切换。
 * 写入态是原生 textarea（非受控），预览态渲染当前草稿的 Markdown。
 * 两个分支都保持挂载、用 hidden 切换：textarea 不卸载、草稿不丢，
 * 点预览时焦点离开 textarea 自然触发 onBlur 保存。
 * 保存时机维持原状（仅 onBlur），全空白存 null，无变化不落库。
 */

/** 程序化改值不触发 onChange，写回后要同步 dirty 标记，见 handleKeyDown */
function applyTextareaEdit(textarea: HTMLTextAreaElement, edit: TextareaEdit) {
  textarea.value = edit.value;
  textarea.setSelectionRange(edit.selectionStart, edit.selectionEnd);
}
export function NotesEditor({
  notes,
  onSave,
}: {
  notes: string | null;
  onSave: (next: string | null) => void;
}) {
  const { t } = useI18n();
  const [mode, setMode] = useState<'write' | 'preview'>('write');
  // 切到预览那一刻的草稿快照：预览「看到的是自己刚写的东西」（GitHub 行为）
  const [previewSource, setPreviewSource] = useState('');
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  // 用户真正改过内容才标记 dirty；只聚焦不算，远端同步仍然可以刷新
  const notesDirty = useRef(false);

  // 详情打开期间远端更新了备注：用户没编辑时同步成新值
  useEffect(() => {
    const textarea = textareaRef.current;
    const next = notes ?? '';
    if (textarea && !notesDirty.current && textarea.value !== next) {
      textarea.value = next;
    }
  }, [notes]);

  const saveNotes = (textarea: HTMLTextAreaElement) => {
    const value = textarea.value;
    const next = value.trim() === '' ? null : value;
    notesDirty.current = false;
    if (next !== notes) onSave(next);
  };

  const switchTo = (next: 'write' | 'preview') => {
    if (next === mode) return;
    if (next === 'preview') {
      setPreviewSource(textareaRef.current?.value ?? notes ?? '');
    }
    setMode(next);
  };

  // 写入态输入优化：回车续写列表（无序补 -、有序自增）、Tab/Shift+Tab 缩进
  const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    // 中文输入法组合中的 Enter / Tab 是确认候选与选词，交给 IME
    if (event.nativeEvent.isComposing) return;
    const textarea = event.currentTarget;
    if (event.key === 'Enter' && !event.shiftKey && !event.metaKey && !event.ctrlKey && !event.altKey) {
      const edit = markdownListEnter(textarea.value, textarea.selectionStart, textarea.selectionEnd);
      if (edit) {
        event.preventDefault();
        applyTextareaEdit(textarea, edit);
        notesDirty.current = true;
      }
      return;
    }
    if (event.key === 'Tab') {
      event.preventDefault();
      const edit = markdownIndent(
        textarea.value,
        textarea.selectionStart,
        textarea.selectionEnd,
        event.shiftKey,
      );
      applyTextareaEdit(textarea, edit);
      notesDirty.current = true;
    }
  };

  return (
    <div className="detail-notes-wrap">
      <div className="detail-notes-bar">
        <span className="detail-notes-label">{t('detail.notes')}</span>
        <div className="theme-switch is-compact" role="group" aria-label={t('detail.notes')}>
          <button
            type="button"
            aria-pressed={mode === 'write'}
            onClick={() => switchTo('write')}
          >
            {t('detail.write')}
          </button>
          <button
            type="button"
            aria-pressed={mode === 'preview'}
            onClick={() => switchTo('preview')}
          >
            {t('detail.preview')}
          </button>
        </div>
      </div>
      <textarea
        ref={textareaRef}
        className="detail-notes"
        defaultValue={notes ?? ''}
        placeholder={t('detail.notesPlaceholder')}
        maxLength={LIMITS.taskNotes}
        aria-label={t('detail.notes')}
        rows={4}
        hidden={mode !== 'write'}
        onChange={() => {
          notesDirty.current = true;
        }}
        onKeyDown={handleKeyDown}
        onBlur={(event) => saveNotes(event.currentTarget)}
      />
      <div className="md-preview" hidden={mode !== 'preview'}>
        {previewSource.trim() === '' ? (
          <span className="md-preview-empty">{t('detail.previewEmpty')}</span>
        ) : (
          <MarkdownView source={previewSource} />
        )}
      </div>
    </div>
  );
}
