import { useState, useEffect, useRef } from 'preact/hooks';
import styles from './SidepanelApp.module.css';
import { SiteList } from '../components/SiteList.jsx';
import { SettingsModal } from '../components/SettingsModal.jsx';
import { Toast } from '../components/Toast.jsx';
import { GOOGLE_URL } from '../shared/constants.js';
import {
  initSharedState,
  sitesSignal,
  activeSiteIdSignal,
  themeSignal,
  customColorSignal,
  customTextColorSignal,
  shortcutSignal,
  themeStylesComputed,
  saveSites,
  saveActiveSiteId,
  saveTheme,
  saveCustomColor,
  saveCustomTextColor,
  saveShortcut
} from '../shared/state.js';

export function SidepanelApp() {
  initSharedState();

  const [currentFrameUrl, setCurrentFrameUrl] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [embedError, setEmbedError] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [toastState, setToastState] = useState({ msg: '', visible: false, action: null });
  const [isFullscreen, setIsFullscreen] = useState(false);

  const iframeRef = useRef(null);
  const toastTimerRef = useRef(null);
  const winIdRef = useRef(null);
  const undoStackRef = useRef([]);

  const shutdownMediaStreams = () => {
    setCurrentFrameUrl('about:blank');
    try {
      if (iframeRef.current) {
        iframeRef.current.src = 'about:blank';
      }
      const iframes = document.querySelectorAll('iframe');
      iframes.forEach((iframe) => {
        try { iframe.src = 'about:blank'; } catch (e) {}
      });
    } catch (e) {}
  };

  const showToast = (msg, action = null) => {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    setToastState({ msg, visible: true, action });
    toastTimerRef.current = setTimeout(() => {
      setToastState((prev) => ({ ...prev, visible: false }));
    }, action ? 4000 : 2200);
  };

  useEffect(() => {
    let port = null;
    try {
      if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.connect) {
        port = chrome.runtime.connect({ name: 'sbx-sidepanel' });
      }
    } catch (e) {}

    try {
      chrome.windows.getCurrent().then((win) => {
        winIdRef.current = win ? win.id : null;
      }).catch(() => {});
    } catch (e) {}

    try {
      if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.session) {
        chrome.storage.session.get(['pendingOpenSettings']).then((data) => {
          if (data && data.pendingOpenSettings) {
            setShowSettings(true);
            chrome.storage.session.remove('pendingOpenSettings').catch(() => {});
          }
        }).catch(() => {});
      }
    } catch (e) {}

    const onMessage = (msg) => {
      if (msg && msg.type === 'closeSidePanel') {
        shutdownMediaStreams();
        if (typeof window !== 'undefined' && window.close) {
          window.close();
        }
      } else if (msg && msg.type === 'openSettings') {
        setShowSettings(true);
      }
    };

    if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.onMessage) {
      chrome.runtime.onMessage.addListener(onMessage);
    }

    window.addEventListener('beforeunload', shutdownMediaStreams);
    window.addEventListener('pagehide', shutdownMediaStreams);

    const handleVisibility = () => {
      if (document.visibilityState === 'hidden') {
        // 側邊欄處於隱藏狀態時，確保不必要的背景任務不持續搶佔 CPU
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('beforeunload', shutdownMediaStreams);
      window.removeEventListener('pagehide', shutdownMediaStreams);
      if (toastTimerRef.current) {
        clearTimeout(toastTimerRef.current);
      }
      shutdownMediaStreams();
      if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.onMessage) {
        chrome.runtime.onMessage.removeListener(onMessage);
      }
      if (port) {
        try { port.disconnect(); } catch (e) {}
      }
    };
  }, []);

  const activeSiteId = activeSiteIdSignal.value;
  const sites = sitesSignal.value;

  useEffect(() => {
    if (activeSiteId && activeSiteId !== 'google') {
      const target = sites.find((item) => item.id === activeSiteId);
      if (target && target.url) {
        loadUrl(target.url);
      } else {
        loadUrl(GOOGLE_URL);
      }
    } else {
      loadUrl(GOOGLE_URL);
    }
  }, [activeSiteId, sites]);

  useEffect(() => {
    const handleFullscreen = () => {
      const fsEl = document.fullscreenElement || document.webkitFullscreenElement || null;
      setIsFullscreen(!!fsEl);
    };

    document.addEventListener('fullscreenchange', handleFullscreen);
    document.addEventListener('webkitfullscreenchange', handleFullscreen);
    return () => {
      document.removeEventListener('fullscreenchange', handleFullscreen);
      document.removeEventListener('webkitfullscreenchange', handleFullscreen);
    };
  }, []);

  const loadUrl = (url) => {
    if (!url) return;
    if (url.startsWith('chrome-extension://')) {
      setEmbedError(true);
      setIsLoading(false);
      setCurrentFrameUrl('');
      return;
    }
    // 記憶體徹底釋放：切換站點前先同步銷毀舊 iframe 的 src，終止背景 WebRTC / AudioContext / 解碼執行緒
    if (iframeRef.current && iframeRef.current.src && iframeRef.current.src !== 'about:blank') {
      try { iframeRef.current.src = 'about:blank'; } catch (e) {}
    }
    setEmbedError(false);
    setIsLoading(true);
    setCurrentFrameUrl(url);
  };

  const handleSelectSite = async (site) => {
    if (activeSiteId === site.id) {
      await handleClosePanel();
      return;
    }

    try {
      await chrome.runtime.sendMessage({ type: 'openSite', siteId: site.id, url: site.url });
    } catch (e) {}
    await saveActiveSiteId(site.id);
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

  const handleAddCurrentTab = async () => {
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

  const handleClosePanel = () => {
    // 1. 立即非同步通知背景恢復頁面常駐列，零 await 阻礙，徹底消除收回延遲
    try {
      chrome.runtime.sendMessage({ type: 'closeSite', windowId: winIdRef.current }).catch(() => {});
    } catch (e) {}

    // 2. 零延遲立即呼叫原生關閉，讓瀏覽器原生滑動收回動畫以 60/120fps 第一時間流暢展開
    if (typeof window !== 'undefined' && window.close) {
      window.close();
    }

    // 3. 備援安全防線：由 beforeunload/pagehide 同步斷電，並以微延遲保障極致流暢性
    setTimeout(shutdownMediaStreams, 16);
  };

  const handleOpenExternal = () => {
    const site = sites.find((s) => s.id === activeSiteId);
    const url = site ? site.url : currentFrameUrl;
    if (url) {
      chrome.tabs.create({ url }).catch(() => {});
    }
  };

  return (
    <div className={styles.app} style={themeStylesComputed.value}>
      <main className={styles.main}>
        {isLoading && <div className={styles.loadingBar} />}

        {embedError ? (
          <div className={styles.embedError}>
            <p style={{ fontWeight: 600 }}>此頁面無法直接嵌入側邊欄</p>
            <p style={{ fontSize: '12px', opacity: 0.7, marginTop: '6px' }}>
              該擴充功能頁面未開放給其他擴充功能嵌入（受瀏覽器安全限制）
            </p>
            <button type="button" className={styles.embedBtn} onClick={handleOpenExternal}>
              在新分頁開啟
            </button>
          </div>
        ) : (currentFrameUrl && currentFrameUrl !== 'about:blank') ? (
          <iframe
            key={currentFrameUrl}
            ref={iframeRef}
            className={styles.siteFrame}
            src={currentFrameUrl}
            allow="autoplay *; encrypted-media *; fullscreen *; picture-in-picture *; clipboard-read *; clipboard-write *; web-share *; camera *; microphone *"
            onLoad={() => setIsLoading(false)}
          />
        ) : (
          <div className={styles.emptyState}>
            <div className={styles.emptyTitle}>尚未開啟網站</div>
            <div className={styles.emptySub}>點擊右側網站圖示即可在側邊欄開啟</div>
          </div>
        )}
      </main>

      <nav className={`${styles.rail} ${isFullscreen ? styles.fullscreenHidden : ''}`}>
        <div className={styles.railTop}>
          <SiteList
            sites={sitesSignal.value}
            activeSiteId={activeSiteId}
            onSelectSite={handleSelectSite}
            onRemoveSite={handleRemoveSite}
            onReorderSites={handleReorderSites}
          />
        </div>

        <div className={styles.railBottom}>
          <button
            type="button"
            className={styles.ctrlBtn}
            title="將目前分頁加入側邊欄"
            onClick={handleAddCurrentTab}
          >
            <svg width="18" height="18" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
              <path d="M8 3.2v9.6M3.2 8h9.6" />
            </svg>
          </button>

          <button
            type="button"
            className={styles.ctrlBtn}
            title="收回/關閉側邊欄"
            onClick={handleClosePanel}
          >
            <svg width="18" height="18" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
              <path d="M6 3.2l4.8 4.8L6 12.8" />
            </svg>
          </button>

          <button
            type="button"
            className={`${styles.ctrlBtn} ${showSettings ? styles.active : ''}`}
            title="設定"
            onClick={() => setShowSettings(!showSettings)}
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
              <path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z" />
              <circle cx="12" cy="12" r="3" />
            </svg>
          </button>
        </div>
      </nav>

      {showSettings && (
        <SettingsModal
          theme={themeSignal.value}
          customColor={customColorSignal.value}
          customTextColor={customTextColorSignal.value}
          shortcut={shortcutSignal.value}
          onThemeChange={saveTheme}
          onCustomColorPreview={(c) => {
            customColorSignal.value = c;
            themeSignal.value = 'custom';
          }}
          onCustomColorChange={saveCustomColor}
          onCustomTextColorPreview={(tc) => {
            customTextColorSignal.value = tc;
          }}
          onCustomTextColorChange={saveCustomTextColor}
          onResetTextColor={() => saveCustomTextColor('')}
          onShortcutChange={saveShortcut}
          onToast={(msg) => showToast(msg)}
        />
      )}

      <Toast message={toastState.msg} visible={toastState.visible} action={toastState.action} />
    </div>
  );
}
