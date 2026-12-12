import { LIMITS } from '@tada/shared';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { subtasksOf } from '../db/repo';
import type { ListRow, TaskRow, TadaDb } from '../db/schema';
import { useLive } from '../hooks/useLive';
import { useI18n } from '../hooks/useI18n';
import { useToday } from '../hooks/useToday';
import type { SubtaskCounts } from '../hooks/useSubtaskCounts';
import { formatCompletedAt, formatCreatedAt, formatDue, isOverdue } from '../lib/dates';
import { listDisplayName } from '../lib/listName';
import { confirmDelete, getContextMenuEnabled } from '../lib/prefs';
import { copyTaskMarkdown } from '../lib/taskMarkdown';
import type { AppActions } from '../state/actions';
import { ContextMenu, useContextMenu } from './ContextMenu';
import { buildSubtaskMenuItems } from './menuItems';
import { confirmPendingSubtasks } from './taskHandlers';
import { Icon } from './icons';
import { NotesEditor } from './NotesEditor';
import { TaskTitleText, handleTitleButtonKeyDown } from './TaskTitleText';

/**
 * 任务详情内容组件：只渲染 header / body / footer，不自带容器。
 * 容器（桌面右栏面板 / 移动端全屏）由 TaskDetailHost 按视口形态决定，
 * role 与 aria-label 挂在容器上，这里不再重复。
 *
 * 布局对齐 MS TO DO：头部一行（完成圆圈 + 标题 + 星标 + 关闭），
 * 下面依次是步骤清单（子任务）、选项行（我的一天 / 截止日期 / 所属列表 /
 * 复制 Markdown）、备注块，底部是完成时间（已完成时）、创建时间 + 删除。
 */
export function TaskDetail({
  db,
  task,
  lists,
  actions,
  subtaskCounts,
  onOpenTask,
  onClose,
}: {
  db: TadaDb;
  task: TaskRow;
  lists: ListRow[];
  actions: AppActions;
  /** 全局聚合的子任务进度，用于完成前的确认（比详情内的实时查询更早就绪） */
  subtaskCounts?: SubtaskCounts;
  /** 在父任务 / 子任务之间切换详情 */
  onOpenTask: (id: string) => void;
  /** Esc 与关闭按钮都走这里；容器层负责还焦点与清理 history */
  onClose: () => void;
}) {
  const { t, lang } = useI18n();
  const today = useToday();
  const subtaskMenu = useContextMenu();
  // 右键菜单当前指向的子任务快照：菜单渲染期间行可能重渲染，动作按快照执行
  const [menuSubtask, setMenuSubtask] = useState<TaskRow | null>(null);
  const titleRef = useRef<HTMLInputElement | null>(null);
  const subtaskInputRef = useRef<HTMLInputElement | null>(null);
  const dueDateInputRef = useRef<HTMLInputElement | null>(null);
  // 用户真正改过内容才标记 dirty；只聚焦不算，远端同步仍然可以刷新
  const titleDirty = useRef(false);

  const [subtaskTitle, setSubtaskTitle] = useState('');
  const isSubtask = task.parentId !== null;
  // 复制为 Markdown 的瞬时反馈：成功后图标短暂切成对勾（与配对面板的 copied 时长一致）
  const [copied, setCopied] = useState(false);

  // 只有顶层任务才有子任务；子任务本身不再嵌套
  const subtasks =
    useLive(
      async () => (isSubtask ? [] : subtasksOf(db, task.id)),
      [db, task.id, isSubtask],
    ) ?? [];

  const parent =
    useLive(
      async () => (task.parentId ? ((await db.tasks.get(task.parentId)) ?? null) : null),
      [db, task.parentId],
    ) ?? null;

  // 创建 / 完成时间只做展示；格式化失败（异常数据）时为空串，footer 里整行隐藏
  const createdAtText = formatCreatedAt(task.createdAt, lang);
  const completedAtText =
    task.done === 1 && task.doneAt ? formatCompletedAt(task.doneAt, lang) : '';

  useEffect(() => {
    titleRef.current?.focus();
    titleRef.current?.select();
  }, []);

  // 详情打开期间远端更新了标题：用户没编辑标题时同步成新值
  useEffect(() => {
    const input = titleRef.current;
    if (input && !titleDirty.current && input.value !== task.title) {
      input.value = task.title;
    }
  }, [task.title]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const saveTitle = (input: HTMLInputElement) => {
    const value = input.value.trim();
    titleDirty.current = false;
    if (!value) {
      input.value = task.title;
      return;
    }
    if (value !== task.title) void actions.updateTask(task.id, { title: value });
  };

  const addSubtask = async (event: FormEvent) => {
    event.preventDefault();
    const value = subtaskTitle.trim();
    if (!value) return;
    setSubtaskTitle('');
    await actions.createSubtask(task.id, value);
    subtaskInputRef.current?.focus();
  };

  const handleDelete = () => {
    void confirmDelete(
      isSubtask ? t('detail.deleteSubtaskConfirm') : t('detail.deleteTaskConfirm'),
      isSubtask ? t('confirm.deleteSubtaskTitle') : t('confirm.deleteTitle'),
    ).then((confirmed) => {
      if (!confirmed) return;
      void actions.deleteTask(task.id);
      onClose();
    });
  };

  const handleToggleDone = () => {
    // 有未完成子任务时先确认，取消则父任务保持未完成
    void confirmPendingSubtasks(task, subtaskCounts?.get(task.id)).then((confirmed) => {
      if (!confirmed) return;
      void actions.setTaskDone(task.id, task.done === 0);
    });
  };

  // 详情里的子任务已经 live 加载好，直接传入不再查库；失败（非安全上下文）不给反馈
  const handleCopyMarkdown = async () => {
    if (await copyTaskMarkdown(task, subtasks)) setCopied(true);
  };

  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 1600);
    return () => clearTimeout(timer);
  }, [copied]);

  const inMyDay = task.myDayAt === today;

  // 截止日期行：原生 date input 透明覆盖整行，点击行任意位置尝试直接弹系统选择器；
  // 不支持 showPicker 的浏览器退化为聚焦该输入框（键盘仍可改值）
  const openDuePicker = () => {
    const input = dueDateInputRef.current;
    if (!input) return;
    const withPicker = input as HTMLInputElement & { showPicker?: () => void };
    try {
      if (withPicker.showPicker) withPicker.showPicker();
    } catch {
      input.focus();
    }
  };

  // 星标 / 我的一天只给未完成的顶层任务：子任务跟随父任务，详情里不放切换入口
  const showTaskExtras = !isSubtask && task.done === 0;

  return (
    <div className="detail-body">
      <header className="detail-head">
        <label className="checkbox">
          <input
            type="checkbox"
            checked={task.done === 1}
            onChange={handleToggleDone}
            aria-label={task.done === 1 ? t('task.markUndone') : t('task.markDone')}
          />
          <span className="checkmark" aria-hidden="true">
            <Icon name="check" size={12} />
          </span>
        </label>
        <input
          ref={titleRef}
          className="detail-title"
          defaultValue={task.title}
          maxLength={LIMITS.taskTitle}
          aria-label={t('task.titleLabel')}
          onChange={() => {
            titleDirty.current = true;
          }}
          onBlur={(event) => saveTitle(event.currentTarget)}
          onKeyDown={(event) => {
            if (event.key === 'Enter') {
              event.preventDefault();
              event.currentTarget.blur();
            }
          }}
        />
        {showTaskExtras ? (
          <button
            type="button"
            className={`icon-btn star-btn${task.starred === 1 ? ' is-starred' : ''}`}
            aria-label={task.starred === 1 ? t('task.unstar') : t('task.star')}
            aria-pressed={task.starred === 1}
            onClick={() => void actions.setTaskStarred(task.id, task.starred !== 1)}
          >
            <Icon name="star" size={18} />
          </button>
        ) : null}
        <button
          type="button"
          className="icon-btn"
          aria-label={t('common.close')}
          onClick={onClose}
        >
          <Icon name="close" size={18} />
        </button>
      </header>

      {isSubtask ? (
        <div className="detail-parent">
          <span>{t('detail.parent')}</span>
          {parent && parent.deleted === 0 ? (
            // 同任务行：button 里不能嵌 <a>，改用 span + role="button"
            <span
              role="button"
              tabIndex={0}
              className="link-btn"
              onClick={() => onOpenTask(parent.id)}
              onKeyDown={(event) =>
                handleTitleButtonKeyDown(event, () => onOpenTask(parent.id))
              }
            >
              <TaskTitleText title={parent.title} />
            </span>
          ) : (
            <span className="detail-parent-missing">{t('detail.parentDeleted')}</span>
          )}
        </div>
      ) : null}

      {isSubtask ? null : (
        <div className="detail-steps">
          {subtasks.length > 0 ? (
            <ul className="step-list">
              {subtasks.map((subtask) => (
                <li
                  key={subtask.id}
                  className={`step-row${subtask.done === 1 ? ' is-done' : ''}`}
                  onContextMenu={(event) => {
                    if (!getContextMenuEnabled()) return;
                    event.preventDefault();
                    setMenuSubtask(subtask);
                    subtaskMenu.openAt({ x: event.clientX, y: event.clientY });
                  }}
                >
                  <label className="checkbox">
                    <input
                      type="checkbox"
                      checked={subtask.done === 1}
                      onChange={() => {
                        void actions.setTaskDone(subtask.id, subtask.done === 0);
                      }}
                      aria-label={
                        subtask.done === 1
                          ? t('detail.markSubtaskUndone')
                          : t('detail.markSubtaskDone')
                      }
                    />
                    <span className="checkmark" aria-hidden="true">
                      <Icon name="check" size={12} />
                    </span>
                  </label>

                  {/* 同任务行：button 里不能嵌 <a>，改用 span + role="button" */}
                  <span
                    role="button"
                    tabIndex={0}
                    className="step-text"
                    onClick={() => onOpenTask(subtask.id)}
                    onKeyDown={(event) =>
                      handleTitleButtonKeyDown(event, () => onOpenTask(subtask.id))
                    }
                  >
                    <TaskTitleText title={subtask.title} />
                  </span>

                  <button
                    type="button"
                    className="icon-btn tiny step-remove"
                    aria-label={t('detail.deleteSubtask')}
                    onClick={() => {
                      void confirmDelete(
                        t('detail.deleteSubtaskConfirmNamed', { title: subtask.title }),
                        t('confirm.deleteSubtaskTitle'),
                      ).then((confirmed) => {
                        if (confirmed) void actions.deleteTask(subtask.id);
                      });
                    }}
                  >
                    <Icon name="close" size={14} />
                  </button>
                </li>
              ))}
            </ul>
          ) : null}

          {/* 添加步骤：accent 色的「＋ + 输入」，回车即提交（单输入框表单隐式提交） */}
          <form className="step-add" onSubmit={addSubtask}>
            <Icon name="plus" size={18} />
            <input
              ref={subtaskInputRef}
              value={subtaskTitle}
              maxLength={LIMITS.taskTitle}
              onChange={(event) => setSubtaskTitle(event.target.value)}
              placeholder={t('detail.addSubtaskPlaceholder')}
              aria-label={t('detail.addSubtask')}
              autoComplete="off"
            />
          </form>
        </div>
      )}

      {/* 选项行：我的一天 / 截止日期 / 所属列表只给顶层任务（子任务跟随父任务）；
          复制 Markdown 对子任务同样可用（仅复制标题与备注），不能丢这个入口 */}
      <div className="detail-options">
        {showTaskExtras ? (
          <button
            type="button"
            className={`detail-option is-primary${inMyDay ? ' is-active' : ''}`}
            aria-pressed={inMyDay}
            onClick={() => void actions.setTaskMyDay(task.id, !inMyDay)}
          >
            <Icon name="sunrise" size={17} />
            <span>{inMyDay ? t('task.removeFromMyDay') : t('task.addToMyDay')}</span>
          </button>
        ) : null}

        {isSubtask ? null : (
          <>
            {/* 截止日期：原生 date input 透明覆盖整行，清除按钮要盖在 input 之上 */}
            <div className="detail-option detail-option-date" onClick={openDuePicker}>
              <Icon name="calendar" size={17} />
              <span
                className={
                  task.dueAt && isOverdue(task.dueAt, today) ? 'is-overdue' : undefined
                }
              >
                {task.dueAt ? formatDue(task.dueAt, today, lang) : t('detail.dueDate')}
              </span>
              {task.dueAt ? (
                <button
                  type="button"
                  className="icon-btn tiny detail-option-clear"
                  aria-label={t('detail.clearDueDate')}
                  onClick={(event) => {
                    event.stopPropagation();
                    void actions.updateTask(task.id, { dueAt: null });
                  }}
                >
                  <Icon name="close" size={14} />
                </button>
              ) : null}
              <input
                ref={dueDateInputRef}
                type="date"
                value={task.dueAt ?? ''}
                aria-label={t('detail.dueDate')}
                onChange={(event) => {
                  void actions.updateTask(task.id, { dueAt: event.target.value || null });
                }}
              />
            </div>

            <label className="detail-option">
              <Icon name="list" size={17} />
              <span>{t('detail.list')}</span>
              <span className="detail-option-select">
                <select
                  value={task.listId}
                  onChange={(event) => {
                    void actions.moveTask(task.id, event.target.value);
                  }}
                >
                  {lists.map((list) => (
                    <option key={list.id} value={list.id}>
                      {listDisplayName(list, t)}
                    </option>
                  ))}
                </select>
                <Icon name="chevron" size={14} />
              </span>
            </label>
          </>
        )}

        <button
          type="button"
          className="detail-option"
          onClick={() => void handleCopyMarkdown()}
        >
          <Icon name={copied ? 'check' : 'clipboardCopy'} size={17} />
          <span>{t('task.copyMarkdown')}</span>
        </button>
      </div>

      {/* 备注是 Markdown 源文本：编辑走「写入 / 预览」两态，保存链路在 NotesEditor 内 */}
      <NotesEditor
        notes={task.notes}
        onSave={(next) => void actions.updateTask(task.id, { notes: next })}
      />

      <footer className="detail-footer">
        <span className="footer-meta">
          {completedAtText ? (
            <span className="footer-created">
              {t('detail.completedAt', { date: completedAtText })}
            </span>
          ) : null}
          {createdAtText ? (
            <span className="footer-created">
              {t('detail.createdAt', { date: createdAtText })}
            </span>
          ) : null}
        </span>
        <button
          type="button"
          className="icon-btn detail-delete"
          aria-label={t('common.delete')}
          onClick={handleDelete}
        >
          <Icon name="trash" size={18} />
        </button>
      </footer>

      {subtaskMenu.position && menuSubtask ? (
        <ContextMenu
          position={subtaskMenu.position}
          items={buildSubtaskMenuItems(menuSubtask, {
            t,
            onToggleDone: () => void actions.setTaskDone(menuSubtask.id, menuSubtask.done === 0),
            onDelete: () => {
              void confirmDelete(
                t('detail.deleteSubtaskConfirmNamed', { title: menuSubtask.title }),
                t('confirm.deleteSubtaskTitle'),
              ).then((confirmed) => {
                if (confirmed) void actions.deleteTask(menuSubtask.id);
              });
            },
          })}
          onClose={() => {
            subtaskMenu.close();
            setMenuSubtask(null);
          }}
        />
      ) : null}
    </div>
  );
}
