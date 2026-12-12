import { useState } from 'react';

/**
 * 已完成折叠区是否正好收着当前选中的任务。
 * 三个条件同时成立才需要提示：区收起、详情开着、该任务就在已完成区里。
 */
export function isSelectedTaskHidden(
  doneTaskIds: readonly string[],
  selectedTaskId: string | null | undefined,
  open: boolean,
): boolean {
  if (open || selectedTaskId == null) return false;
  return doneTaskIds.includes(selectedTaskId);
}

/**
 * 「已完成」折叠区的受控开合状态。
 *
 * 开合完全由用户决定：勾选完成不自动展开（那等于替用户做选择）。选中任务被
 * 收进折叠区时，调用方按 `selectedHidden` 在摘要上给出提示；展开后提示自然消失，
 * 由真正被选中的任务行高亮。
 */
export function useDoneSection(
  doneTaskIds: readonly string[],
  selectedTaskId: string | null | undefined,
): {
  open: boolean;
  setOpen: (open: boolean) => void;
  selectedHidden: boolean;
} {
  const [open, setOpen] = useState(false);
  return {
    open,
    setOpen,
    selectedHidden: isSelectedTaskHidden(doneTaskIds, selectedTaskId, open),
  };
}
