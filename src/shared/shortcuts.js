import { IS_MAC, KEY_NAME_MAP, RESERVED_SHORTCUTS } from './constants.js';

export function normalizeCombo(combo) {
  if (!combo) return '';
  const parts = combo.split('+');
  const mods = [];
  const keys = [];
  for (const p of parts) {
    if (['Ctrl', 'Alt', 'Shift', 'Cmd', 'Win', 'MacCtrl'].includes(p)) mods.push(p);
    else keys.push(p);
  }
  const order = ['Ctrl', 'Alt', 'Shift', 'Cmd', 'Win', 'MacCtrl'];
  mods.sort((a, b) => order.indexOf(a) - order.indexOf(b));
  return mods.concat(keys).join('+');
}

export function comboFromEvent(e) {
  if (e.key === 'Control' || e.key === 'Alt' || e.key === 'Shift' || e.key === 'Meta') return null;
  const parts = [];
  if (e.ctrlKey) parts.push('Ctrl');
  if (e.altKey) parts.push('Alt');
  if (e.shiftKey) parts.push('Shift');
  if (e.metaKey) parts.push(IS_MAC ? 'Cmd' : 'Win');
  if (parts.length === 0) return null;
  let key = KEY_NAME_MAP[e.key] || e.key;
  if (key.length === 1) key = key.toUpperCase();
  parts.push(key);
  return parts.join('+');
}

export function shortcutConflicts(combo) {
  if (!combo) return null;
  const norm = normalizeCombo(combo);
  const hit = RESERVED_SHORTCUTS.some((r) => normalizeCombo(r) === norm);
  return hit ? '此快捷鍵與瀏覽器或其他擴充功能的快捷鍵衝突，無法使用' : null;
}
