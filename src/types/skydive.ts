export type AppId = 'sheets' | 'mail' | 'slides' | 'notes' | 'vector' | 'browser';

export type AgentMode = 'act' | 'guide';

export type AgentStatus =
  | 'idle'
  | 'thinking'
  | 'acting'
  | 'guiding'
  | 'paused'
  | 'listening'
  | 'speaking';

export interface WindowState {
  id: AppId;
  title: string;
  isOpen: boolean;
  isMinimized: boolean;
  isMaximized?: boolean;
  prevBounds?: { x: number; y: number; width: number; height: number };
  zIndex: number;
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface SheetRow {
  id: string;
  client: string;
  email: string;
  invoice: string;
  amount: number;
  dueDate: string;
  status: 'Paid' | 'Pending' | 'Overdue';
  notes: string;
}

export interface EmailMessage {
  id: string;
  from: string;
  to: string;
  subject: string;
  body: string;
  date: string;
  unread: boolean;
  folder: 'inbox' | 'sent' | 'drafts';
}

export interface SlideItem {
  id: string;
  title: string;
  subtitle: string;
  bullets: string[];
  accent: 'sky' | 'slate' | 'emerald' | 'amber';
}

export interface NoteDoc {
  id: string;
  title: string;
  updatedAt: string;
  content: string;
}

export interface VectorShape {
  id: string;
  kind: 'rect' | 'circle' | 'text';
  label: string;
  x: number;
  y: number;
  width: number;
  height: number;
  fill: string;
  textColor: string;
}

export interface BrowserTab {
  id: string;
  title: string;
  url: string;
}

export interface DesktopState {
  sheetTitle: string;
  sheetRows: SheetRow[];
  emails: EmailMessage[];
  activeEmailId: string;
  mailFolder: 'inbox' | 'sent';
  composeOpen: boolean;
  composeDraft: {
    to: string;
    subject: string;
    body: string;
  };
  slides: SlideItem[];
  activeSlideId: string;
  notes: NoteDoc[];
  activeNoteId: string;
  vectorShapes: VectorShape[];
  activeBrowserUrl: string;
  browserTabs: BrowserTab[];
}

export interface AnnotationItem {
  id: string;
  kind: 'circle' | 'arrow' | 'box' | 'note';
  targetId?: string;
  x?: number; // normalized 0-1000 fallback
  y?: number;
  width?: number;
  height?: number;
  toTargetId?: string;
  toX?: number;
  toY?: number;
  label?: string;
  color?: string;
  createdAt: number;
}

export type SkydiveAction =
  // Window & OS management
  | { type: 'focus_app'; app: AppId; summary: string }
  | { type: 'close_app'; app: AppId; summary: string }
  | { type: 'minimize_app'; app: AppId; summary: string }
  | { type: 'maximize_app'; app: AppId; summary: string }
  | { type: 'restore_app'; app: AppId; summary: string }
  | { type: 'move_app'; app: AppId; x: number; y: number; summary: string }
  | { type: 'resize_app'; app: AppId; width: number; height: number; summary: string }
  | { type: 'tile_windows'; summary: string }
  | { type: 'close_all_apps'; summary: string }
  | { type: 'open_all_apps'; summary: string }
  // Generic DOM control across every element
  | { type: 'click_element'; targetId: string; summary: string }
  | { type: 'set_input_value'; targetId: string; value: string; summary: string }
  // Sheets
  | { type: 'set_sheet_cell'; rowId: string; field: keyof Omit<SheetRow, 'id'>; value: string | number; summary: string }
  | { type: 'add_sheet_row'; row: Omit<SheetRow, 'id'>; summary: string }
  | { type: 'delete_sheet_row'; rowId: string; summary: string }
  | { type: 'sort_sheet'; field: 'client' | 'amount' | 'dueDate' | 'status'; direction?: 'asc' | 'desc'; summary: string }
  | { type: 'rename_sheet'; title: string; summary: string }
  // Mail
  | { type: 'select_email'; emailId: string; summary: string }
  | { type: 'switch_mail_folder'; folder: 'inbox' | 'sent'; summary: string }
  | { type: 'draft_email'; to: string; subject: string; body: string; summary: string }
  | { type: 'discard_draft'; summary: string }
  | { type: 'send_email'; summary: string }
  | { type: 'delete_email'; emailId: string; summary: string }
  // Slides
  | { type: 'select_slide'; slideId: string; summary: string }
  | { type: 'update_slide'; slideId: string; title?: string; subtitle?: string; bullets?: string[]; accent?: SlideItem['accent']; summary: string }
  | { type: 'add_slide'; title: string; subtitle: string; bullets: string[]; accent?: SlideItem['accent']; summary: string }
  | { type: 'delete_slide'; slideId: string; summary: string }
  // Notes
  | { type: 'select_note'; noteId: string; summary: string }
  | { type: 'update_note'; noteId: string; title?: string; content: string; summary: string }
  | { type: 'append_note'; noteId: string; text: string; summary: string }
  | { type: 'add_note'; title: string; content: string; summary: string }
  | { type: 'delete_note'; noteId: string; summary: string }
  // Vector
  | { type: 'add_vector_shape'; shape: Omit<VectorShape, 'id'>; summary: string }
  | { type: 'update_vector_shape'; shapeId: string; label?: string; fill?: string; textColor?: string; x?: number; y?: number; width?: number; height?: number; summary: string }
  | { type: 'delete_vector_shape'; shapeId: string; summary: string }
  | { type: 'clear_vector_canvas'; summary: string }
  // Browser
  | { type: 'navigate_browser'; url: string; summary: string }
  | { type: 'add_browser_tab'; title: string; url: string; summary: string }
  // System & UI controls
  | { type: 'switch_mode'; mode: AgentMode; summary: string }
  | { type: 'toggle_drawer'; drawer: 'permissions' | 'activity' | 'none'; summary: string }
  | { type: 'toggle_app_permission'; app: AppId; enabled: boolean; summary: string }
  | { type: 'undo_last'; summary: string }
  // Real macOS Desktop Companion actions (when Mac Bridge is paired)
  | { type: 'mac_list_apps'; summary: string }
  | { type: 'mac_open_app'; appName: string; summary: string }
  | { type: 'mac_close_app'; appName: string; closeMode?: 'quit' | 'close_window'; summary: string }
  | { type: 'mac_minimize_app'; appName: string; summary: string }
  | { type: 'mac_maximize_app'; appName: string; summary: string }
  | { type: 'mac_move_window'; appName: string; x: number; y: number; width?: number; height?: number; summary: string }
  | { type: 'mac_type_text'; text: string; summary: string }
  | { type: 'mac_press_hotkey'; key: string; modifiers?: string[]; summary: string }
  | { type: 'mac_click'; x: number; y: number; button?: 'left' | 'right'; doubleClick?: boolean; summary: string }
  | { type: 'mac_scroll'; deltaY: number; summary: string }
  | { type: 'mac_screenshot'; summary: string }
  | { type: 'mac_open_url'; url: string; summary: string }
  // Visual annotations
  | { type: 'annotate_circle'; targetId?: string; x?: number; y?: number; label?: string; color?: string; summary: string }
  | { type: 'annotate_arrow'; targetId?: string; x?: number; y?: number; toTargetId?: string; toX?: number; toY?: number; label?: string; color?: string; summary: string }
  | { type: 'annotate_box'; targetId?: string; x?: number; y?: number; width?: number; height?: number; label?: string; color?: string; summary: string }
  | { type: 'annotate_note'; targetId?: string; x?: number; y?: number; label: string; color?: string; summary: string }
  | { type: 'clear_annotations'; summary: string };

export interface HistoryEntry {
  id: string;
  timestamp: string;
  summary: string;
  app?: AppId;
  kind: 'action' | 'annotation' | 'voice' | 'override' | 'system';
  snapshot?: DesktopState;
}

export interface PermissionsState {
  mic: 'prompt' | 'granted' | 'denied';
  screen: 'idle' | 'active' | 'denied';
  allowAppControl: Record<AppId, boolean>;
  mouseOverrideEnabled: boolean;
  autoClearAnnotations: boolean;
  wakeWordEnabled: boolean;
}

export interface TargetBoxInfo {
  id: string;
  label: string;
  app: AppId | 'workspace';
}
