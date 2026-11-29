export type View =
  | { kind: 'myday' }
  | { kind: 'planned' }
  | { kind: 'important' }
  | { kind: 'all' }
  | { kind: 'completed' }
  | { kind: 'list'; id: string }
  | { kind: 'settings' };
