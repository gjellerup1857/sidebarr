export const DEFAULT_FAVICON = 'data:image/svg+xml,' + encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="#8a8f98" stroke-width="1.3" stroke-linecap="round"><circle cx="8" cy="8" r="6"/><path d="M2.2 8h11.6M8 2c2 1.8 2.8 3.8 2.8 6S10 12.2 8 14c-2-1.8-2.8-3.8-2.8-6S6 3.8 8 2z"/></svg>'
);

export const GOOGLE_URL = 'https://www.google.com/';

export const IS_MAC = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform || '');

export const KEY_NAME_MAP = {
  ' ': 'Space',
  'ArrowLeft': 'Left',
  'ArrowRight': 'Right',
  'ArrowUp': 'Up',
  'ArrowDown': 'Down',
  ',': 'Comma',
  '.': 'Period',
  '/': 'Slash',
  ';': 'Semicolon',
  "'": 'Quote',
  '[': 'BracketLeft',
  ']': 'BracketRight',
  '\\': 'Backslash',
  '`': 'Backquote',
  '-': 'Minus',
  '=': 'Equal',
  '+': 'Plus'
};

export const RESERVED_SHORTCUTS = [
  'Ctrl+T', 'Ctrl+W', 'Ctrl+N', 'Ctrl+Shift+N', 'Ctrl+Shift+T', 'Ctrl+Shift+W',
  'Ctrl+Tab', 'Ctrl+Shift+Tab', 'Ctrl+1', 'Ctrl+2', 'Ctrl+3', 'Ctrl+4', 'Ctrl+5',
  'Ctrl+6', 'Ctrl+7', 'Ctrl+8', 'Ctrl+9',
  'Ctrl+L', 'Ctrl+E', 'Ctrl+D', 'Ctrl+Shift+D', 'Ctrl+H', 'Ctrl+J',
  'Ctrl+Shift+I', 'Ctrl+Shift+J', 'Ctrl+Shift+C', 'Ctrl+Shift+O', 'Ctrl+Shift+M',
  'Ctrl+Shift+B', 'Ctrl+Shift+Q', 'Ctrl+R', 'Ctrl+F5', 'Ctrl+F', 'Ctrl+F4',
  'Ctrl+U', 'Ctrl+P', 'Ctrl+S', 'Ctrl+A', 'Ctrl+Z', 'Ctrl+Y', 'Ctrl+X', 'Ctrl+C',
  'Ctrl+V', 'Ctrl+0', 'Ctrl++', 'Ctrl+=', 'Ctrl+-',
  'F1', 'F2', 'F3', 'F4', 'F5', 'F6', 'F7', 'F8', 'F9', 'F10', 'F11', 'F12',
  'Alt+Left', 'Alt+Right', 'Alt+Home', 'Alt+D', 'Alt+E', 'Alt+F', 'Alt+Space',
  'Cmd+T', 'Cmd+W', 'Cmd+N', 'Cmd+Shift+N', 'Cmd+Shift+T', 'Cmd+Shift+W',
  'Cmd+Shift+P', 'Cmd+Shift+I', 'Cmd+Shift+J', 'Cmd+Shift+C', 'Cmd+Shift+H',
  'Cmd+L', 'Cmd+D', 'Cmd+Shift+D', 'Cmd+H', 'Cmd+R', 'Cmd+Shift+R', 'Cmd+F',
  'Cmd+P', 'Cmd+A', 'Cmd+Z', 'Cmd+Shift+Z', 'Cmd+X', 'Cmd+C', 'Cmd+V', 'Cmd+M',
  'Cmd+Q', 'Cmd+Comma', 'Cmd+0', 'Cmd++', 'Cmd+=', 'Cmd+-',
  'Cmd+Left', 'Cmd+Right', 'Cmd+Up', 'Cmd+Down', 'Cmd+1', 'Cmd+2', 'Cmd+3',
  'Cmd+4', 'Cmd+5', 'Cmd+6', 'Cmd+7', 'Cmd+8', 'Cmd+9',
  'Space', 'Shift+Space', 'Escape'
];
