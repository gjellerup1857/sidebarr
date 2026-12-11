(() => {
  if (window.__sbxYoutubeAdblock) return;
  window.__sbxYoutubeAdblock = true;

  const host = location.hostname || '';
  if (!host.includes('youtube.com') && !host.includes('youtube-nocookie.com')) return;

  let isAdActive = false;
  let originalMuted = false;
  let originalRate = 1;
  let hasSeekedCurrentAd = false;
  let lastAdDuration = 0;
  let lastAdTime = 0;

  const skipBtnSelectors = [
    '.ytp-ad-skip-button',
    '.ytp-skip-ad-button',
    '.ytp-ad-skip-button-modern',
    '.ytp-ad-skip-button-slot button',
    '.ytp-ad-skip-button-container button',
    '[id^="skip-button:"] button',
    'button.ytp-ad-skip-button-modern',
    'button.ytp-skip-ad-button',
    'button[id^="skip-button"]',
    'div[id^="skip-button"] button',
    '.ytp-ad-skip-button-text',
    '[class*="ytp-ad-skip"]',
    '.ytp-ad-overlay-close-button',
    '.ytp-ad-overlay-close-container button',
    '[aria-label="Skip ad"]',
    '[aria-label="跳過廣告"]',
    '[aria-label="略過廣告"]',
    '[aria-label="Skip ads"]',
    '[aria-label="跳過"]',
    '[aria-label="略過"]',
    '[aria-label*="Skip"]',
    '[aria-label*="跳過"]',
    '[aria-label*="略過"]'
  ];

  const clickButton = (btn) => {
    if (!btn || btn.disabled) return;
    try { btn.click(); } catch (e) {}
    try {
      const opts = { bubbles: true, cancelable: true, view: window };
      if (typeof PointerEvent !== 'undefined') {
        btn.dispatchEvent(new PointerEvent('pointerdown', opts));
        btn.dispatchEvent(new PointerEvent('pointerup', opts));
      }
      btn.dispatchEvent(new MouseEvent('mousedown', opts));
      btn.dispatchEvent(new MouseEvent('mouseup', opts));
      btn.dispatchEvent(new MouseEvent('click', opts));
    } catch (e) {}
  };

  const tryClickSkipButtons = () => {
    try {
      const rootList = [document];
      const ytdPlayer = document.querySelector('ytd-player');
      if (ytdPlayer && ytdPlayer.shadowRoot) rootList.push(ytdPlayer.shadowRoot);

      for (const root of rootList) {
        for (const selector of skipBtnSelectors) {
          const btns = root.querySelectorAll(selector);
          for (const btn of btns) {
            clickButton(btn);
          }
        }
      }
    } catch (e) {}
  };

  const dismissAntiAdblock = (video) => {
    try {
      const dialog = document.querySelector('ytd-enforcement-message-view-model, tp-yt-paper-dialog:has(ytd-enforcement-message-view-model)');
      if (dialog) {
        const dismissBtn = dialog.querySelector('button, [role="button"]');
        if (dismissBtn) clickButton(dismissBtn);
        dialog.remove();
        const backdrop = document.querySelector('tp-yt-iron-overlay-backdrop');
        if (backdrop) backdrop.remove();
        if (video && video.paused) {
          video.play().catch(() => {});
        }
      }
    } catch (e) {}
  };

  /**
   * 精準判斷目前是否正在播放廣告
   * 絕不依賴殘留空文字標籤（如 .ytp-ad-text），避免短片正片被誤殺
   */
  const checkIsAdShowing = (player) => {
    if (player) {
      if (player.classList.contains('ad-showing') || player.classList.contains('ad-interrupting')) {
        return true;
      }
    }
    if (document.querySelector('.ad-showing, .ad-interrupting')) return true;

    // 檢查可見的廣告跳過按鈕容器（必須具有實質尺寸，非隱藏空容器）
    const skip = document.querySelector('.ytp-ad-skip-button, .ytp-skip-ad-button, .ytp-ad-skip-button-slot');
    if (skip && skip.offsetParent !== null && (skip.offsetWidth > 0 || skip.offsetHeight > 0)) return true;

    // 檢查活躍可見的廣告 overlay（必須有實質子元素廣告內容，防止空容器誤判）
    const overlay = document.querySelector('.ytp-ad-player-overlay, .ytp-ad-player-overlay-layout');
    if (overlay && overlay.offsetParent !== null && (overlay.offsetWidth > 0 || overlay.offsetHeight > 0) && overlay.children.length > 0) {
      const hasAdContent = overlay.querySelector('.ytp-ad-text, .ytp-ad-preview-container, .ytp-ad-skip-button-slot, [class*="ytp-ad"]');
      if (hasAdContent) return true;
    }

    return false;
  };

  const findVideo = () => {
    const player = document.querySelector('#movie_player') || document.querySelector('.html5-video-player');
    const v = (player && player.querySelector('video')) ||
              document.querySelector('video.html5-main-video') ||
              document.querySelector('video');
    if (v) return v;
    const ytdPlayer = document.querySelector('ytd-player');
    if (ytdPlayer && ytdPlayer.shadowRoot) {
      return ytdPlayer.shadowRoot.querySelector('video');
    }
    return null;
  };

  const triggerNativeSkip = (player) => {
    // 1. 跨世界自訂事件通信（穿透 ISOLATED world 到 MAIN world）
    try {
      window.dispatchEvent(new CustomEvent('sbx-skip-ad'));
    } catch (e) {}

    // 2. 若同處 MAIN world 則直接呼叫掛載函式
    try {
      if (typeof window.__sbxTryNativeSkipAd === 'function') {
        window.__sbxTryNativeSkipAd(player);
      }
    } catch (e) {}
  };

  const isLiveStream = (player, video) => {
    try {
      // 1. 全域初始資料檢查（最快、最精準）
      if (typeof window !== 'undefined') {
        if (window.ytInitialPlayerResponse && window.ytInitialPlayerResponse.videoDetails) {
          const vd = window.ytInitialPlayerResponse.videoDetails;
          if (vd.isLive || vd.isLiveContent) return true;
        }
        if (window.ytplayer && window.ytplayer.config && window.ytplayer.config.args) {
          const args = window.ytplayer.config.args;
          if (args.is_live === '1' || args.is_live === true || args.livestream === '1') return true;
          if (args.raw_player_response && typeof args.raw_player_response === 'object') {
            if (args.raw_player_response.videoDetails && (args.raw_player_response.videoDetails.isLive || args.raw_player_response.videoDetails.isLiveContent)) return true;
          }
        }
      }
      // 2. 播放器物件檢查
      if (player) {
        if (typeof player.getVideoData === 'function') {
          const vd = player.getVideoData();
          if (vd && (vd.isLive || vd.isLiveContent)) return true;
        }
        if (player.classList && player.classList.contains('ytp-live')) return true;
      }
      // 3. 視訊無窮大檢查
      if (video && (!isFinite(video.duration) || video.duration === Infinity)) return true;
      // 4. DOM 結構檢查
      if (document.querySelector('.ytp-live, .ytp-live-badge, ytd-watch-flexy[is-live], ytd-watch-metadata[is-live], ytd-live-chat-frame, #chatframe, yt-live-chat-renderer')) return true;
      // 5. 網址檢查
      if (location.pathname.startsWith('/live/') || location.pathname.endsWith('/live') || location.search.includes('live=1')) return true;
    } catch (e) {}
    return false;
  };

  const processAd = () => {
    try {
      const player = document.querySelector('#movie_player') || document.querySelector('.html5-video-player');
      const video = findVideo();

      if (!video) return;

      dismissAntiAdblock(video);

      const isAdShowing = checkIsAdShowing(player);
      const isLive = isLiveStream(player, video);

      if (isAdShowing) {
        // 0. 優先喚起主世界的原生播放器 skipAd API
        triggerNativeSkip(player);

        // 1. 自動點擊所有跳過按鈕
        tryClickSkipButtons();

        const currentDuration = video.duration || 0;
        if (!isAdActive) {
          isAdActive = true;
          hasSeekedCurrentAd = false;
          lastAdDuration = currentDuration;
          lastAdTime = video.currentTime || 0;
          try { originalMuted = video.muted; } catch (e) { originalMuted = false; }
          try {
            const r = video.playbackRate;
            originalRate = (r && r >= 0.25 && r <= 2) ? r : 1;
          } catch (e) { originalRate = 1; }
        } else if (hasSeekedCurrentAd) {
          // 多維連續廣告檢測：currentTime < 1、時長改變或時間倒退
          if (video.currentTime < 1 || (currentDuration > 0 && Math.abs(currentDuration - lastAdDuration) > 0.5) || video.currentTime < lastAdTime - 2) {
            hasSeekedCurrentAd = false;
            lastAdDuration = currentDuration;
          }
        }
        lastAdTime = video.currentTime || 0;

        // 2. 靜音廣告（防止爆音）
        try {
          if (!video.muted) video.muted = true;
        } catch (e) {}

        // 3. 加速播放（標準最高速率 16x，幾百毫秒內迅速過渡完畢）
        // 關鍵防護：直播（isLiveStream）嚴禁 16x 暴力消耗即時流，避免 Buffer Underrun 卡死轉圈
        if (!isLive) {
          try {
            if (video.playbackRate !== 16) {
              video.playbackRate = 16;
            }
          } catch (e) {}
        } else {
          try {
            if (video.playbackRate > 2 || video.playbackRate < 0.5) {
              video.playbackRate = 1;
            }
          } catch (e) {}
        }

        // 4. 安全快轉到結尾（單次防抖守衛；絕不派發 ended 事件以防 MSE 狀態機崩潰轉圈）
        // 關鍵防護：直播嚴禁 seek 至 duration - 0.1 撞牆卡死，僅對非直播影片快轉
        try {
          if (!isLive && !hasSeekedCurrentAd && video.duration && isFinite(video.duration) && video.duration > 0) {
            // 廣告時長上限安全防線（一般廣告 <= 120 秒）
            if (video.duration <= 120) {
              const target = Math.max(0, video.duration - 0.1);
              if (video.currentTime < target) {
                video.currentTime = target;
                hasSeekedCurrentAd = true;
              }
            }
          }
        } catch (e) {}

        // 5. 確保不暫停
        if (video.paused) {
          video.play().catch(() => {});
        }

        // 6. 再次點擊跳過並喚起原生跳過
        tryClickSkipButtons();
        triggerNativeSkip(player);
      } else {
        // 非廣告狀態
        if (isAdActive) {
          // 廣告剛結束，還原正片狀態
          isAdActive = false;
          hasSeekedCurrentAd = false;
          lastAdDuration = 0;
          lastAdTime = 0;
          try {
            video.playbackRate = (originalRate && originalRate >= 0.25 && originalRate <= 2) ? originalRate : 1;
          } catch (e) {}
          try {
            video.muted = originalMuted;
          } catch (e) {}
          if (video.paused && !video.ended) {
            video.play().catch(() => {});
          }
        }

        // 自癒守衛：若非廣告狀態下發現影片速率異常（例如被殘留 16x），強制拉回正常
        if (video.playbackRate > 2) {
          try {
            video.playbackRate = (originalRate && originalRate >= 0.25 && originalRate <= 2) ? originalRate : 1;
          } catch (e) {}
        }

        // 直播專屬守護：若在直播初始化且處於未啟動之黑屏轉圈狀態，自動安全啟動播放解除 Autoplay Policy
        if (isLive && video.paused && !video.ended && !video._sbxAutoplayHandled) {
          video._sbxAutoplayHandled = true;
          try {
            video.play().catch(() => {
              if (!video.muted) {
                video.muted = true;
                video.play().then(() => {
                  setTimeout(() => { try { video.muted = false; } catch (e) {} }, 500);
                }).catch(() => {});
              }
            });
          } catch (e) {}
        }
      }
    } catch (e) {}
  };

  // 微任務調度（淘汰易在背景視窗凍結的 requestAnimationFrame）
  let isScheduled = false;
  const schedule = () => {
    if (isScheduled) return;
    isScheduled = true;
    const runner = () => {
      isScheduled = false;
      processAd();
    };
    if (typeof queueMicrotask === 'function') {
      queueMicrotask(runner);
    } else {
      setTimeout(runner, 0);
    }
  };

  // 精準 MutationObserver 監聽播放器 DOM 變更（淘汰定時輪詢）
  let playerObserver = null;
  let docObserver = null;

  const attachPlayerObserver = (player) => {
    if (!player || playerObserver) return;
    try {
      playerObserver = new MutationObserver(() => schedule());
      playerObserver.observe(player, {
        attributes: true,
        attributeFilter: ['class'],
        childList: true,
        subtree: true
      });
      if (docObserver) {
        docObserver.disconnect();
        docObserver = null;
      }
    } catch (e) {}
  };

  const setupObservers = () => {
    const player = document.querySelector('#movie_player') || document.querySelector('.html5-video-player');
    if (player) {
      attachPlayerObserver(player);
    } else if (!docObserver && document.documentElement) {
      try {
        docObserver = new MutationObserver(() => {
          const p = document.querySelector('#movie_player') || document.querySelector('.html5-video-player');
          if (p) {
            attachPlayerObserver(p);
            schedule();
          }
        });
        docObserver.observe(document.documentElement, { childList: true, subtree: true });
      } catch (e) {}
    }
  };

  const init = () => {
    processAd();
    setupObservers();
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

  // 1. SPA 導航與生命週期事件監聽
  window.addEventListener('load', init);
  window.addEventListener('yt-navigate-finish', () => {
    isAdActive = false;
    hasSeekedCurrentAd = false;
    lastAdDuration = 0;
    lastAdTime = 0;
    if (playerObserver) {
      playerObserver.disconnect();
      playerObserver = null;
    }
    init();
  });
  window.addEventListener('yt-player-updated', () => {
    init();
  });
  document.addEventListener('visibilitychange', () => {
    processAd();
    setupObservers();
  });

  // 2. 核心媒體事件監聽（捕獲階段，零輪詢即時響應）
  document.addEventListener('play', schedule, true);
  document.addEventListener('playing', schedule, true);
  document.addEventListener('timeupdate', schedule, true);
  document.addEventListener('loadedmetadata', schedule, true);
  document.addEventListener('durationchange', schedule, true);
  document.addEventListener('canplay', schedule, true);
  document.addEventListener('ratechange', () => {
    if (isAdActive) {
      const v = findVideo();
      const player = document.querySelector('#movie_player') || document.querySelector('.html5-video-player');
      if (v && !isLiveStream(player, v) && v.playbackRate !== 16) {
        try { v.playbackRate = 16; } catch (e) {}
      }
    }
  }, true);
  document.addEventListener('volumechange', () => {
    if (isAdActive) {
      const v = findVideo();
      if (v && !v.muted) {
        try { v.muted = true; } catch (e) {}
      }
    }
  }, true);
})();
