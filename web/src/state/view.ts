export type View =
  | { kind: 'today' }
  | { kind: 'planned' }
  | { kind: 'all' }
  | { kind: 'completed' }
  | { kind: 'list'; id: string }
  | { kind: 'settings' };
