export type ColorKind = 'project' | 'chat' | 'codex-cloud';
export interface SidebarRow {
  element: HTMLElement;
  id: string;
  primary?: HTMLElement;
  projectContainer?: HTMLElement;
}
