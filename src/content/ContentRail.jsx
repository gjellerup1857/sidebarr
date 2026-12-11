import { useState, useEffect, useRef } from 'preact/hooks';
import styles from './ContentRail.module.css';
import { SiteList } from '../components/SiteList.jsx';
import { Toast } from '../components/Toast.jsx';
import { comboFromEvent, normalizeCombo } from '../shared/shortcuts.js';
import {
  initSharedState,
  sitesSignal,
  activeSiteIdSignal,
  shortcutSignal,
  themeStylesComputed,
  saveSites,
  saveActiveSiteId
} from '../shared/state.js';

export function ContentRail({ isVisible }) {
  initSharedState();

  const [isMinimized, setIsMinimized] = useState(false);
  const isCollapsed = isMinimized;
  const [toastState, setToastState] = useState({ msg: '', visible: false, action: null });

  const toastTimerRef = useRef(null);
  const undoStackRef = useRef([]);

  const showToast = (msg, action = null) => {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    setToastState({ msg, visible: true, action });
    toastTimerRef.current = setTimeout(() => {
      setToastState((prev) => ({ ...prev, visible: false }));
    }, action ? 4000 : 2200);
  };

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, []);

  const shortcut = shortcutSignal.value;

  useEffect(() => {
    if (!shortcut) return;

    const handleKeyDown = (e) => {
      const activeTag = document.activeElement ? document.activeElement.tagName : '';
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes(activeTag) || (document.activeElement && document.activeElement.isContentEditable)) {
        return;
      }

      const combo = comboFromEvent(e);
      if (!combo) return;

      if (normalizeCombo(combo) === normalizeCombo(shortcut)) {
        e.preventDefault();
        e.stopPropagation();
        try {
          chrome.runtime.sendMessage({ type: 'togglePanel' });
        } catch (err) {}
      }
    };

    window.addEventListener('keydown', handleKeyDown, true);
    return () => window.removeEventListener('keydown', handleKeyDown, true);
  }, [shortcut]);

  const handleSelectSite = async (site) => {
    try {
      await chrome.runtime.sendMessage({
        type: 'openSite',
        siteId: site.id,
        url: site.url
      });
    } catch (e) {
      showToast('開啟側邊欄失敗');
    }
  };

  const handleRemoveSite = async (siteId) => {
    const list = sitesSignal.value;
    const index = list.findIndex((s) => s.id === siteId);
    if (index < 0) return;
    const removedSite = list[index];
    const wasActive = activeSiteIdSignal.value === siteId;
    const next = list.filter((s) => s.id !== siteId);

    if (wasActive) {
      await saveActiveSiteId('google');
    }
    await saveSites(next);

    undoStackRef.current.push({ site: removedSite, index, wasActive });

    const handleUndo = async () => {
      const itemToRestore = undoStackRef.current.pop();
      if (!itemToRestore) return;
      const currentList = [...sitesSignal.value];
      const insertIdx = Math.min(itemToRestore.index, currentList.length);
      currentList.splice(insertIdx, 0, itemToRestore.site);
      await saveSites(currentList);
      if (itemToRestore.wasActive) {
        await saveActiveSiteId(itemToRestore.site.id);
      }
      if (undoStackRef.current.length > 0) {
        const nextUndo = undoStackRef.current[undoStackRef.current.length - 1];
        showToast(`已復原「${itemToRestore.site.name}」`, {
          label: `復原「${nextUndo.site.name}」`,
          onClick: handleUndo
        });
      } else {
        showToast(`已復原「${itemToRestore.site.name}」`);
      }
    };

    showToast(`已移除「${removedSite.name}」`, {
      label: '復原',
      onClick: handleUndo
    });
  };

  const handleReorderSites = async (newList) => {
    await saveSites(newList);
  };

  const handleAddCurrentSite = async () => {
    try {
      const res = await chrome.runtime.sendMessage({ type: 'addCurrentSite' });
      if (res && res.success && res.site) {
        const next = [...sitesSignal.value, res.site];
        await saveSites(next);
        showToast(`已加入「${res.site.name}」`);
      } else {
        showToast(res && res.error ? res.error : '加入失敗');
      }
    } catch (e) {
      showToast('加入失敗：' + e.message);
    }
  };

  const handleExpandGoogle = async () => {
    try {
      await chrome.runtime.sendMessage({ type: 'expandGoogle' });
    } catch (e) {}
  };

  const handleOpenSettings = async () => {
    try {
      await chrome.runtime.sendMessage({ type: 'openSettings' });
    } catch (e) {
      showToast('喚醒設定失敗');
    }
  };

  const toggleMinimization = () => {
    const next = !isMinimized;
    setIsMinimized(next);
    try {
      document.documentElement.classList.toggle('sbx-rail-collapsed', next);
    } catch (e) {}
  };
  const toggleCollapse = toggleMinimization;

  return (
    <div
      className={`${styles.railRoot} ${!isVisible ? styles.hidden : ''} ${isMinimized ? (styles.minimized || styles.collapsed) : ''}`}
      style={{
        ...themeStylesComputed.value,
        ...(!isVisible ? { display: 'none', visibility: 'hidden', pointerEvents: 'none' } : {})
      }}
      aria-label="Sidebarr 常駐側邊欄"
    >
      <div className={styles.topSection}>
        <SiteList
          sites={sitesSignal.value}
          activeSiteId={null}
          onSelectSite={handleSelectSite}
          onRemoveSite={handleRemoveSite}
          onReorderSites={handleReorderSites}
        />
      </div>

      <div className={styles.bottomSection}>
        {/* 折疊避讓按鈕：收折時縮至右緣 6px 細線，再次點擊展開 */}
        <button
          type="button"
          className={styles.ctrlBtn}
          title={isMinimized ? "展開常駐面板" : "折疊避讓（完全露出網頁內容）"}
          onClick={toggleMinimization}
        >
          <svg width="18" height="18" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
            {isMinimized ? (
              <path d="M10 3.2 5.2 8l4.8 4.8" />
            ) : (
              <path d="M6 3.2l4.8 4.8L6 12.8" />
            )}
          </svg>
        </button>

        <button
          type="button"
          className={styles.ctrlBtn}
          title="將目前分頁加入側邊欄"
          onClick={handleAddCurrentSite}
        >
          <svg width="18" height="18" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
            <path d="M8 3.2v9.6M3.2 8h9.6" />
          </svg>
        </button>

        <button
          type="button"
          className={styles.ctrlBtn}
          title="展開側邊欄（Google）"
          onClick={handleExpandGoogle}
        >
          <svg width="18" height="18" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
            <path d="M10 3.2 5.2 8l4.8 4.8" />
          </svg>
        </button>

        <button
          type="button"
          className={styles.ctrlBtn}
          title="設定"
          onClick={handleOpenSettings}
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            <path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z" />
            <circle cx="12" cy="12" r="3" />
          </svg>
        </button>
      </div>

      <Toast message={toastState.msg} visible={toastState.visible} action={toastState.action} />
    </div>
  );
}
