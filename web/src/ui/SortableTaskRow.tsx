import type { CSSProperties, SyntheticEvent } from 'react';
import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import type { ListRow, TaskRow as Row } from '../db/schema';
import type { SubtaskCounts } from '../hooks/useSubtaskCounts';
import { TaskRow } from './TaskRow';
import type { TaskHandlers } from './taskHandlers';

/** 未完成任务的可拖拽外壳：把 dnd-kit 的节点/手柄接到 TaskRow 上。 */
export function SortableTaskRow({
  task,
  lists,
  handlers,
  subtaskCounts,
  selected,
  entering,
  showList = false,
  listName,
}: {
  task: Row;
  lists: ListRow[];
  handlers: TaskHandlers;
  subtaskCounts?: SubtaskCounts;
  /** 详情面板正开着本行：高亮选中态 */
  selected?: boolean;
  /** 刚进入当前列表：挂载时播一次下滑动画 */
  entering?: boolean;
  /** 跨列表聚合视图（我的一天）：行上补所属列表名 */
  showList?: boolean;
  listName?: string;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: task.id,
  });

  const style: CSSProperties = {
    transform: CSS.Translate.toString(transform),
    transition,
    zIndex: isDragging ? 2 : undefined,
  };

  return (
    <TaskRow
      task={task}
      lists={lists}
      showList={showList}
      listName={listName}
      subtaskCounts={subtaskCounts}
      selected={selected}
      entering={entering}
      rowRef={setNodeRef}
      style={style}
      draggable
      dragging={isDragging}
      dragHandleProps={{ attributes, listeners }}
      onRowPointerDown={listeners?.onPointerDown as ((event: SyntheticEvent) => void) | undefined}
      onToggle={handlers.onToggle}
      onOpen={handlers.onOpen}
      onRename={handlers.onRename}
      onMove={handlers.onMove}
      onDelete={handlers.onDelete}
      onToggleStar={handlers.onToggleStar}
      onToggleMyDay={handlers.onToggleMyDay}
      menuHandlers={handlers}
    />
  );
}
