import { useState, useEffect, useRef } from 'preact/hooks';
import styles from './SettingsModal.module.css';
import { comboFromEvent, shortcutConflicts } from '../shared/shortcuts.js';

export function SettingsModal({
  theme,
  customColor,
  customTextColor,
  shortcut,
  onThemeChange,
  onCustomColorChange,
  onCustomColorPreview,
  onCustomTextColorChange,
  onCustomTextColorPreview,
  onResetTextColor,
  onShortcutChange,
  onToast
}) {
  const [recording, setRecording] = useState(false);
  const [shortcutError, setShortcutError] = useState('');
  const [commandShortcut, setCommandShortcut] = useState('');

  const modalRef = useRef(null);
  const colorDebounceRef = useRef(null);
  const textColorDebounceRef = useRef(null);
  const pendingColorRef = useRef(null);
  const pendingTextColorRef = useRef(null);
  const onColorChangeRef = useRef(onCustomColorChange);
  const onTextColorChangeRef = useRef(onCustomTextColorChange);

  useEffect(() => {
    if (modalRef.current && typeof modalRef.current.focus === 'function') {
      modalRef.current.focus();
    }
  }, []);

  useEffect(() => {
    onColorChangeRef.current = onCustomColorChange;
  }, [onCustomColorChange]);

  useEffect(() => {
    onTextColorChangeRef.current = onCustomTextColorChange;
  }, [onCustomTextColorChange]);

  useEffect(() => {
    try {
      if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.sendMessage) {
        chrome.runtime.sendMessage({ type: 'getShortcutInfo' }).then((res) => {
          if (res && res.commandShortcut) {
            setCommandShortcut(res.commandShortcut);
          }
        }).catch(() => {});
      }
    } catch (e) {}
  }, []);

  useEffect(() => {
    return () => {
      if (colorDebounceRef.current) {
        clearTimeout(colorDebounceRef.current);
        if (pendingColorRef.current !== null && onColorChangeRef.current) {
          onColorChangeRef.current(pendingColorRef.current);
        }
      }
      if (textColorDebounceRef.current) {
        clearTimeout(textColorDebounceRef.current);
        if (pendingTextColorRef.current !== null && onTextColorChangeRef.current) {
          onTextColorChangeRef.current(pendingTextColorRef.current);
        }
      }
    };
  }, []);

  useEffect(() => {
    if (!recording) return;

    const handleKeyDown = (e) => {
      e.preventDefault();
      e.stopPropagation();

      if (e.key === 'Escape') {
        setRecording(false);
        setShortcutError('');
        return;
      }

      const combo = comboFromEvent(e);
      if (!combo) return;

      const conflict = shortcutConflicts(combo);
      if (conflict) {
        setShortcutError(conflict);
        return;
      }

      setShortcutError('');
      setRecording(false);
      if (onShortcutChange) onShortcutChange(combo);
      if (onToast) onToast(`快捷鍵已設定為 ${combo}`);
    };

    window.addEventListener('keydown', handleKeyDown, true);
    return () => window.removeEventListener('keydown', handleKeyDown, true);
  }, [recording, onShortcutChange, onToast]);

  const handleClearShortcut = () => {
    setRecording(false);
    setShortcutError('');
    if (onShortcutChange) onShortcutChange('');
    if (onToast) onToast('已清除快捷鍵');
  };

  const handleOpenBrowserShortcuts = () => {
    try {
      if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.sendMessage) {
        chrome.runtime.sendMessage({ type: 'openShortcutsPage' }).catch(() => {});
      }
    } catch (e) {}
  };

  const handleCustomColorInput = (value) => {
    pendingColorRef.current = value;
    if (onCustomColorPreview) {
      onCustomColorPreview(value);
    }
    if (colorDebounceRef.current) clearTimeout(colorDebounceRef.current);
    colorDebounceRef.current = setTimeout(() => {
      pendingColorRef.current = null;
      if (onColorChangeRef.current) onColorChangeRef.current(value);
    }, 300);
  };

  const handleCustomTextColorInput = (value) => {
    pendingTextColorRef.current = value;
    if (onCustomTextColorPreview) {
      onCustomTextColorPreview(value);
    }
    if (textColorDebounceRef.current) clearTimeout(textColorDebounceRef.current);
    textColorDebounceRef.current = setTimeout(() => {
      pendingTextColorRef.current = null;
      if (onTextColorChangeRef.current) onTextColorChangeRef.current(value);
    }, 300);
  };

  const handleResetTextColorClick = () => {
    if (textColorDebounceRef.current) clearTimeout(textColorDebounceRef.current);
    pendingTextColorRef.current = null;
    if (onResetTextColor) onResetTextColor();
  };

  return (
    <div ref={modalRef} tabIndex={-1} className={styles.settings} role="dialog" aria-label="側邊欄設定">
      <div className={styles.sTitle}>面板顏色</div>
      <div className={styles.optRow}>
        <button
          type="button"
          className={`${styles.optBtn} ${theme === 'auto' ? styles.active : ''}`}
          onClick={() => onThemeChange && onThemeChange('auto')}
        >
          自動
        </button>
        <button
          type="button"
          className={`${styles.optBtn} ${theme === 'light' ? styles.active : ''}`}
          onClick={() => onThemeChange && onThemeChange('light')}
        >
          淺色
        </button>
        <button
          type="button"
          className={`${styles.optBtn} ${theme === 'dark' ? styles.active : ''}`}
          onClick={() => onThemeChange && onThemeChange('dark')}
        >
          深色
        </button>
      </div>

      <label className={styles.customLabel}>
        <input
          type="color"
          className={styles.colorInput}
          value={customColor || '#f2f3f5'}
          onInput={(e) => handleCustomColorInput(e.currentTarget.value)}
        />
        <span>自訂面板顏色</span>
      </label>

      <div className={styles.sTitle} style={{ marginTop: '4px' }}>文字 / 圖示顏色</div>
      <label className={styles.customLabel}>
        <input
          type="color"
          className={styles.colorInput}
          value={customTextColor || '#5f6368'}
          onInput={(e) => handleCustomTextColorInput(e.currentTarget.value)}
        />
        <span>自訂文字 / 圖示顏色</span>
      </label>

      {customTextColor && (
        <button
          type="button"
          className={styles.resetBtn}
          onClick={handleResetTextColorClick}
        >
          重設為自動顏色
        </button>
      )}

      <div className={styles.sTitle} style={{ marginTop: '4px' }}>快捷鍵</div>
      <div className={styles.shortcutRow}>
        <button
          type="button"
          className={`${styles.shortcutInput} ${!shortcut ? styles.unset : ''} ${recording ? styles.recording : ''}`}
          onClick={() => setRecording(!recording)}
        >
          {recording ? '按下快捷鍵…' : (shortcut || '未設定')}
        </button>
        {shortcut && !recording && (
          <button
            type="button"
            className={styles.shortcutClear}
            title="清除快捷鍵"
            onClick={handleClearShortcut}
          >
            ✕
          </button>
        )}
      </div>

      {shortcutError && <div className={styles.error}>{shortcutError}</div>}

      <div className={styles.hint}>
        {commandShortcut
          ? `瀏覽器預設快捷鍵：${commandShortcut}`
          : '預設快捷鍵未指派，自訂快捷鍵僅在網頁環境生效'}
      </div>

      <button
        type="button"
        className={styles.shortcutLink}
        onClick={handleOpenBrowserShortcuts}
      >
        修改瀏覽器預設快捷鍵…
      </button>
    </div>
  );
}
