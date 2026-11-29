export type View =
  | { kind: 'today' }
  | { kind: 'planned' }
  | { kind: 'important' }
  | { kind: 'all' }
  | { kind: 'completed' }
  | { kind: 'list'; id: string }
  | { kind: 'settings' };
