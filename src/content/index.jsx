import { render } from 'preact';
import { ContentRail } from './ContentRail.jsx';
import { getSettings, subscribeStorage } from '../shared/storage.js';

(() => {
  try {
    if (typeof window === 'undefined' || window.top !== window.self) return;
  } catch (e) {
    return;
  }
  if (window.__sbx_content_rail_initialized__) return;
  window.__sbx_content_rail_initialized__ = true;

  // 1. 預設先維持隱藏狀態，待向 background 確認當前視窗狀態後再決定顯示，杜絕載入時閃爍與雙面板重疊
  let panelOpen = true;
  let isFullscreen = false;

  // Shadow DOM host
  const hostId = 'sbx-rail-container';
  let host = document.getElementById(hostId);
  if (host) host.remove();

  host = document.createElement('div');
  host.id = hostId;
  // 關鍵防護：初始樣式強制 display: none，杜絕非同步載入期間的雙面板閃現
  host.style.cssText = 'all: initial !important; position: static !important; display: none !important;';
  document.documentElement.appendChild(host);

  const shadowRoot = host.attachShadow({ mode: 'open' });

  // 樣式注入：優先採用 0ms 同步內聯樣式，徹底杜絕跨域 CSP 網路請求警告與 FOUC 閃爍；若未內聯則降級為 link 標籤
  try {
    const styleEl = document.createElement('style');
    styleEl.id = 'sbx-rail-styles';
    styleEl.textContent = '__SBX_INLINE_CSS__';
    shadowRoot.appendChild(styleEl);

    if (styleEl.textContent === '__SBX_INLINE_CSS__' && window.top === window.self) {
      const styleLink = document.createElement('link');
      styleLink.rel = 'stylesheet';
      styleLink.href = chrome.runtime.getURL('content.css');
      shadowRoot.appendChild(styleLink);
    }
  } catch (e) {}

  const mountPoint = document.createElement('div');
  shadowRoot.appendChild(mountPoint);

  function updatePageLayout() {
    const shouldShow = !panelOpen && !isFullscreen;
    if (shouldShow) {
      document.documentElement.classList.add('sbx-has-rail');
      if (host) {
        host.style.setProperty('display', '', '');
      }
    } else {
      document.documentElement.classList.remove('sbx-has-rail');
      if (host) {
        host.style.setProperty('display', 'none', 'important');
      }
    }
  }

  let lastVisible = null;
  function renderApp() {
    const isVisible = !panelOpen && !isFullscreen;
    if (lastVisible === isVisible) return;
    lastVisible = isVisible;
    render(<ContentRail isVisible={isVisible} />, mountPoint);
    updatePageLayout();
  }

  // 查詢當前狀態
  try {
    if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.sendMessage) {
      chrome.runtime.sendMessage({ type: 'getPanelState' }).then((res) => {
        if (res && typeof res.panelOpen === 'boolean') {
          panelOpen = res.panelOpen;
        } else {
          panelOpen = false;
        }
        renderApp();
      }).catch(() => {
        panelOpen = false;
        renderApp();
      });
    } else {
      panelOpen = false;
      renderApp();
    }
  } catch (e) {
    panelOpen = false;
    renderApp();
  }

  subscribeStorage((diff) => {
    if (diff.panelOpen !== undefined) {
      panelOpen = !!diff.panelOpen;
      renderApp();
    }
  });

  const checkFullscreen = () => {
    const fsEl = document.fullscreenElement || document.webkitFullscreenElement || null;
    isFullscreen = !!fsEl;
    renderApp();
  };

  document.addEventListener('fullscreenchange', checkFullscreen);
  document.addEventListener('webkitfullscreenchange', checkFullscreen);

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      try {
        if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.sendMessage) {
          chrome.runtime.sendMessage({ type: 'getPanelState' }).then((res) => {
            if (res && typeof res.panelOpen === 'boolean') {
              panelOpen = res.panelOpen;
              renderApp();
            }
          }).catch(() => {});
        }
      } catch (e) {}
    }
  });

  if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.onMessage) {
    chrome.runtime.onMessage.addListener((msg) => {
      if (!msg) return;
      if (msg.type === 'showRail') {
        panelOpen = false;
        renderApp();
      } else if (msg.type === 'hideRail') {
        panelOpen = true;
        renderApp();
      } else if (msg.type === 'panelStateChanged') {
        panelOpen = !!msg.panelOpen;
        renderApp();
      }
    });
  }
})();
