(() => {
  if (window.__sbxYoutubeCleanerMain) return;
  window.__sbxYoutubeCleanerMain = true;

  const host = location.hostname || '';
  if (!host.includes('youtube.com') && !host.includes('youtube-nocookie.com')) return;

  // 陣列型廣告欄位：重置為空陣列 []，維護 InnerTube Schema 合法性，防止 TypeError 或校驗失敗
  const ARRAY_AD_KEYS = new Set([
    'adPlacements',
    'playerAds',
    'adSlots',
    'adSlotsList',
    'adSlotEntry'
  ]);

  // 物件/純量型廣告欄位：安全刪除
  const OBJECT_AD_KEYS = new Set([
    'adPlacementRenderer',
    'adSlotRenderer',
    'inFeedAdLayoutRenderer',
    'adBreakHeartbeatParams',
    'adBreakParams',
    'linearAdSequenceRenderer',
    'playerLegacyDesktopWatchAdsRenderer',
    'adLayoutLoggingData',
    'reelAdRenderer',
    'sparklesTextRenderer',
    'promotedSparklesWebRenderer',
    'compactPromotedVideoRenderer',
    'compactPromotedItemRenderer',
    'promotedVideoRenderer',
    'mastheadAdRenderer',
    'videoAdRenderer',
    'instreamAdPlayerOverlayRenderer',
    'adPlaybackTracking',
    'adVideoId',
    'adIntroRenderer',
    'adBreakService'
  ]);

  const RESPONSE_KEYS = [
    'player_response',
    'raw_player_response',
    'innertube_player_response'
  ];

  /**
   * 深度消毒 YouTube 播放器與頁面資料中的廣告欄位
   * 維護陣列型欄位的型別安全（設為空陣列），徹底消除廣告時間軸且不觸發播放器校驗崩潰
   */
  function cleanAds(data, depth = 0, visited = new WeakSet()) {
    if (!data || typeof data !== 'object' || depth > 15) return data;
    try {
      if (visited.has(data)) return data;
      visited.add(data);

      if (Array.isArray(data)) {
        for (let i = 0; i < data.length; i++) {
          cleanAds(data[i], depth + 1, visited);
        }
        return data;
      }

      // 1. 核心廣告欄位處理
      for (const key of Object.keys(data)) {
        if (ARRAY_AD_KEYS.has(key)) {
          // 保留為合法空陣列，防止 for..of 或 .length 存取 undefined 崩潰
          data[key] = [];
        } else if (OBJECT_AD_KEYS.has(key)) {
          delete data[key];
        } else {
          const val = data[key];
          if (val && typeof val === 'object') {
            cleanAds(val, depth + 1, visited);
          }
        }
      }

      // 2. 播放器配置中的廣告設定
      if (data.playerConfig && typeof data.playerConfig === 'object') {
        if (data.playerConfig.adsConfig) {
          delete data.playerConfig.adsConfig;
        }
        if (data.playerConfig.adBreakHeartbeatParams) {
          delete data.playerConfig.adBreakHeartbeatParams;
        }
      }

      // 3. 處理 player_response 序列化字串或巢狀物件（SPA 換片常見結構）
      for (const respKey of RESPONSE_KEYS) {
        if (data[respKey]) {
          if (typeof data[respKey] === 'string') {
            try {
              const parsed = JSON.parse(data[respKey]);
              data[respKey] = JSON.stringify(cleanAds(parsed, depth + 1, visited));
            } catch (e) {}
          } else if (typeof data[respKey] === 'object') {
            cleanAds(data[respKey], depth + 1, visited);
          }
        }
      }

      // 4. 處理反廣告攔截警示彈窗
      if (data.auxiliaryUi && data.auxiliaryUi.messageRenderers) {
        const mr = data.auxiliaryUi.messageRenderers;
        if (mr.enforcementMessageViewModel) {
          delete data.auxiliaryUi;
        }
      }
    } catch (e) {}
    return data;
  }

  // 1. 攔截 window.ytInitialPlayerResponse
  let initialPlayerResponseVal = window.ytInitialPlayerResponse;
  Object.defineProperty(window, 'ytInitialPlayerResponse', {
    configurable: true,
    enumerable: true,
    get() {
      return initialPlayerResponseVal;
    },
    set(val) {
      initialPlayerResponseVal = cleanAds(val);
    }
  });
  if (initialPlayerResponseVal) {
    initialPlayerResponseVal = cleanAds(initialPlayerResponseVal);
  }

  // 2. 攔截 window.ytInitialData
  let initialDataVal = window.ytInitialData;
  Object.defineProperty(window, 'ytInitialData', {
    configurable: true,
    enumerable: true,
    get() {
      return initialDataVal;
    },
    set(val) {
      initialDataVal = cleanAds(val);
    }
  });
  if (initialDataVal) {
    initialDataVal = cleanAds(initialDataVal);
  }

  // 關鍵防護：全面放行直播串流、分段切片、心跳、Attestation 驗證與統計 API，絕不觸碰串流 ReadableStream 避免卡死轉圈
  function isStreamOrBypassUrl(url) {
    if (!url || typeof url !== 'string') return false;
    return url.includes('liveChunkRead') ||
      url.includes('live_chunk_read') ||
      url.includes('/videoplayback') ||
      url.includes('/heartbeat') ||
      url.includes('/refresh') ||
      url.includes('/live_stream_status') ||
      url.includes('manifest/dash') ||
      url.includes('manifest/hls') ||
      url.includes('m3u8') ||
      url.includes('mpd') ||
      url.includes('/init_segment/') ||
      url.includes('/segment/') ||
      url.includes('/att/get') ||
      url.includes('/att/report') ||
      url.includes('/timedtext') ||
      url.includes('/ptracking') ||
      url.includes('/api/stats/playback') ||
      url.includes('/api/stats/watchtime') ||
      url.includes('/api/stats/qoe') ||
      url.includes('/api/stats/atr');
  }

  // 3. Hook window.fetch
  // 劫持 ad_break、get_midroll_info、以及廣告心跳 stats 為合法成功回應，杜絕網路錯誤引起的轉圈卡死
  const originalFetch = window.fetch;
  if (typeof originalFetch === 'function') {
    window.fetch = async function(...args) {
      const url = typeof args[0] === 'string'
        ? args[0]
        : (args[0] && (args[0].url || args[0].href || args[0].toString())) || '';

      // 關鍵防護：全面最優先放行直播串流、心跳、liveChunkRead、videoplayback 與 playback 統計，絕不阻擋
      if (isStreamOrBypassUrl(url)) {
        return originalFetch.apply(this, args);
      }

      // 核心 API 劫持 1：返回無廣告的合法空資料結構
      if (url.includes('/youtubei/v1/player/ad_break')) {
        return new Response(JSON.stringify({ playerAds: [], adPlacements: [], adSlots: [] }), {
          status: 200,
          statusText: 'OK',
          headers: new Headers({
            'content-type': 'application/json',
            'cache-control': 'no-cache'
          })
        });
      }

      // 核心 API 劫持 2：返回空字串合法回應
      if (url.includes('/get_midroll_info')) {
        return new Response('', {
          status: 200,
          statusText: 'OK',
          headers: new Headers({
            'content-type': 'text/plain',
            'cache-control': 'no-cache'
          })
        });
      }

      // 核心 API 劫持 3：純廣告心跳與廣告統計回報直接返回 HTTP 204 No Content，解除播放器等待心跳超時之轉圈
      // 關鍵：絕不劫持 ptracking 或非廣告之 stats，確保直播與正片 session 建立
      if (url.includes('/api/stats/ads') || url.includes('/pagead/')) {
        return new Response(null, {
          status: 204,
          statusText: 'No Content'
        });
      }

      let response;
      try {
        response = await originalFetch.apply(this, args);
      } catch (err) {
        return originalFetch.apply(this, args);
      }

      if (!response || !response.ok || response.status === 204 || response.status === 304) {
        return response;
      }

      const contentType = (response.headers && response.headers.get('content-type')) || '';
      if (!contentType.includes('application/json')) {
        return response;
      }

      try {
        if (url.includes('/youtubei/v1/player') || url.includes('/youtubei/v1/next') || url.includes('/youtubei/v1/browse')) {
          const clone = response.clone();
          const json = await clone.json();
          const cleaned = cleanAds(json);
          const newHeaders = new Headers(response.headers);
          newHeaders.delete('content-length');
          newHeaders.delete('content-encoding');
          newHeaders.set('content-type', 'application/json; charset=utf-8');
          const modified = new Response(JSON.stringify(cleaned), {
            status: response.status,
            statusText: response.statusText,
            headers: newHeaders
          });
          try {
            Object.defineProperty(modified, 'url', { value: response.url || url, configurable: true });
          } catch (e) {}
          return modified;
        }
      } catch (e) {
        return response;
      }

      return response;
    };
  }

  // 4. Hook XMLHttpRequest
  const origOpen = XMLHttpRequest.prototype.open;
  XMLHttpRequest.prototype.open = function(method, url, ...rest) {
    this._sbxUrl = url ? String(url) : '';
    return origOpen.call(this, method, url, ...rest);
  };

  const origSend = XMLHttpRequest.prototype.send;
  XMLHttpRequest.prototype.send = function(...args) {
    if (this._sbxUrl) {
      if (isStreamOrBypassUrl(this._sbxUrl)) {
        return origSend.apply(this, args);
      }

      if (this._sbxUrl.includes('/youtubei/v1/player/ad_break') || this._sbxUrl.includes('/get_midroll_info')) {
        const isJson = this._sbxUrl.includes('/youtubei/v1/player/ad_break');
        const payload = isJson ? JSON.stringify({ playerAds: [], adPlacements: [], adSlots: [] }) : '';
        try {
          Object.defineProperty(this, 'readyState', { value: 4, writable: true });
          Object.defineProperty(this, 'status', { value: 200, writable: true });
          Object.defineProperty(this, 'statusText', { value: 'OK', writable: true });
          Object.defineProperty(this, 'responseText', { value: payload, writable: true });
          Object.defineProperty(this, 'response', { value: payload, writable: true });
        } catch (e) {
          this._sbxCleanedText = payload;
          this._sbxCleanedResponse = payload;
        }
        setTimeout(() => {
          try {
            this.dispatchEvent(new Event('readystatechange'));
            this.dispatchEvent(new Event('load'));
            this.dispatchEvent(new Event('loadend'));
          } catch (e) {}
        }, 0);
        return;
      }

      if (this._sbxUrl.includes('/api/stats/ads') || this._sbxUrl.includes('/pagead/')) {
        try {
          Object.defineProperty(this, 'readyState', { value: 4, writable: true });
          Object.defineProperty(this, 'status', { value: 204, writable: true });
          Object.defineProperty(this, 'statusText', { value: 'No Content', writable: true });
          Object.defineProperty(this, 'responseText', { value: '', writable: true });
          Object.defineProperty(this, 'response', { value: '', writable: true });
        } catch (e) {
          this._sbxCleanedText = '';
          this._sbxCleanedResponse = '';
        }
        setTimeout(() => {
          try {
            this.dispatchEvent(new Event('readystatechange'));
            this.dispatchEvent(new Event('load'));
            this.dispatchEvent(new Event('loadend'));
          } catch (e) {}
        }, 0);
        return;
      }
    }
    return origSend.apply(this, args);
  };

  const origResponseGetter = Object.getOwnPropertyDescriptor(XMLHttpRequest.prototype, 'response')?.get;
  const origResponseTextGetter = Object.getOwnPropertyDescriptor(XMLHttpRequest.prototype, 'responseText')?.get;

  if (origResponseTextGetter) {
    Object.defineProperty(XMLHttpRequest.prototype, 'responseText', {
      configurable: true,
      enumerable: true,
      get() {
        if (this._sbxCleanedText !== undefined) return this._sbxCleanedText;
        let raw = '';
        try {
          if (this.responseType && this.responseType !== '' && this.responseType !== 'text') {
            return origResponseTextGetter.call(this);
          }
          raw = origResponseTextGetter.call(this);
        } catch (e) {
          return '';
        }
        if (this._sbxUrl && typeof this._sbxUrl === 'string') {
          if (isStreamOrBypassUrl(this._sbxUrl)) {
            return raw;
          }
          if (this._sbxUrl.includes('/youtubei/v1/player/ad_break')) {
            this._sbxCleanedText = JSON.stringify({ playerAds: [], adPlacements: [], adSlots: [] });
            return this._sbxCleanedText;
          }
          if (this._sbxUrl.includes('/get_midroll_info')) {
            this._sbxCleanedText = '';
            return this._sbxCleanedText;
          }
          if (this._sbxUrl.includes('/youtubei/v1/player') || this._sbxUrl.includes('/youtubei/v1/next') || this._sbxUrl.includes('/youtubei/v1/browse')) {
            try {
              const data = JSON.parse(raw);
              this._sbxCleanedText = JSON.stringify(cleanAds(data));
              return this._sbxCleanedText;
            } catch (e) {}
          }
        }
        return raw;
      }
    });
  }

  if (origResponseGetter) {
    Object.defineProperty(XMLHttpRequest.prototype, 'response', {
      configurable: true,
      enumerable: true,
      get() {
        if (this._sbxCleanedResponse !== undefined) return this._sbxCleanedResponse;
        let raw;
        try {
          raw = origResponseGetter.call(this);
        } catch (e) {
          return undefined;
        }
        if (this.responseType && this.responseType !== '' && this.responseType !== 'text' && this.responseType !== 'json') {
          return raw;
        }
        if (raw && (raw instanceof ArrayBuffer || (typeof Blob !== 'undefined' && raw instanceof Blob))) {
          return raw;
        }
        if (this._sbxUrl && typeof this._sbxUrl === 'string') {
          if (isStreamOrBypassUrl(this._sbxUrl)) {
            return raw;
          }
          if (this._sbxUrl.includes('/youtubei/v1/player/ad_break')) {
            this._sbxCleanedResponse = JSON.stringify({ playerAds: [], adPlacements: [], adSlots: [] });
            return this._sbxCleanedResponse;
          }
          if (this._sbxUrl.includes('/get_midroll_info')) {
            this._sbxCleanedResponse = '';
            return this._sbxCleanedResponse;
          }
          if (this._sbxUrl.includes('/youtubei/v1/player') || this._sbxUrl.includes('/youtubei/v1/next') || this._sbxUrl.includes('/youtubei/v1/browse')) {
            if (typeof raw === 'string') {
              try {
                const data = JSON.parse(raw);
                this._sbxCleanedResponse = JSON.stringify(cleanAds(data));
                return this._sbxCleanedResponse;
              } catch (e) {}
            } else if (raw && typeof raw === 'object') {
              this._sbxCleanedResponse = cleanAds(raw);
              return this._sbxCleanedResponse;
            }
          }
        }
        return raw;
      }
    });
  }

  // 5. 原生播放器（#movie_player）原生 API 調用與方法 Hook
  function isPlayerLive(player) {
    try {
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
      if (player) {
        if (typeof player.getVideoData === 'function') {
          const vd = player.getVideoData();
          if (vd && (vd.isLive || vd.isLiveContent)) return true;
        }
        if (player.classList && player.classList.contains('ytp-live')) return true;
      }
      if (document.querySelector('.ytp-live, .ytp-live-badge, ytd-watch-flexy[is-live], ytd-watch-metadata[is-live], ytd-live-chat-frame, #chatframe, yt-live-chat-renderer')) return true;
      if (location.pathname.startsWith('/live/') || location.pathname.endsWith('/live') || location.search.includes('live=1')) return true;
    } catch (e) {}
    return false;
  }

  function tryNativeSkipAd(player) {
    if (!player) {
      player = document.getElementById('movie_player') || document.querySelector('.html5-video-player');
    }
    if (!player) return false;
    try {
      const isLive = isPlayerLive(player);
      const isAd = (typeof player.isAdShowing === 'function' && player.isAdShowing()) ||
                   (player.classList && (player.classList.contains('ad-showing') || player.classList.contains('ad-interrupting')));
      
      // 關鍵保護：若是直播串流且當前非廣告狀態，嚴禁調用 skipAd 避免重置直播管線導致黑屏卡死
      if (isLive && !isAd) {
        return false;
      }

      if (isAd) {
        if (typeof player.skipAd === 'function') {
          player.skipAd();
          return true;
        }
      }
    } catch (e) {}
    return false;
  }
  window.__sbxTryNativeSkipAd = tryNativeSkipAd;

  // 跨世界監聽：接收來自 ISOLATED world（如 youtube-adblock.js）的跳過廣播
  window.addEventListener('sbx-skip-ad', () => {
    tryNativeSkipAd();
  });

  function sanitizePlayerVars(vars) {
    if (!vars || typeof vars !== 'object') return vars;
    try {
      // 直播即時元數據保護：若為純直播狀態且無廣告配置，直接放行，避免破壞直播 SourceBuffer
      if ((vars.isLive || vars.isLiveContent || (vars.videoDetails && vars.videoDetails.isLive)) &&
          !vars.adPlacements && !vars.playerAds && !vars.adSlots && !vars.player_response && !vars.raw_player_response) {
        return vars;
      }

      for (const respKey of RESPONSE_KEYS) {
        if (typeof vars[respKey] === 'string') {
          try {
            const parsed = JSON.parse(vars[respKey]);
            vars[respKey] = JSON.stringify(cleanAds(parsed));
          } catch (e) {}
        } else if (vars[respKey] && typeof vars[respKey] === 'object') {
          cleanAds(vars[respKey]);
        }
      }
      if (vars.playerVars && typeof vars.playerVars === 'object') {
        sanitizePlayerVars(vars.playerVars);
      }
      cleanAds(vars);
    } catch (e) {}
    return vars;
  }

  function wrapMethod(origMethod) {
    if (typeof origMethod !== 'function') return origMethod;
    if (origMethod._sbxHooked) return origMethod;
    const wrapped = function(vars, ...args) {
      if (vars) sanitizePlayerVars(vars);
      return origMethod.call(this, vars, ...args);
    };
    wrapped._sbxHooked = true;
    return wrapped;
  }

  function hookPlayer(player) {
    if (!player) return;

    const HOOK_METHODS = [
      'loadVideoByPlayerVars',
      'cueVideoByPlayerVars',
      'loadVideoById',
      'cueVideoById',
      'updateVideoData'
    ];

    for (const methodName of HOOK_METHODS) {
      try {
        const existing = player[methodName];
        if (typeof existing === 'function' && !existing._sbxHooked) {
          player[methodName] = wrapMethod(existing);
        }
      } catch (e) {}
    }

    try {
      const origGetPlayerResponse = player.getPlayerResponse;
      if (typeof origGetPlayerResponse === 'function' && !origGetPlayerResponse._sbxHooked) {
        const wrappedResponse = function(...args) {
          const res = origGetPlayerResponse.apply(this, args);
          if (res && typeof res === 'object') {
            return cleanAds(res);
          }
          return res;
        };
        wrappedResponse._sbxHooked = true;
        player.getPlayerResponse = wrappedResponse;
      }
    } catch (e) {}

    tryNativeSkipAd(player);
  }

  function tryHookPlayer() {
    try {
      const player = document.getElementById('movie_player') || document.querySelector('.html5-video-player');
      if (player) {
        hookPlayer(player);
      }
    } catch (e) {}
  }

  let checkScheduled = false;
  let lastScheduleTime = 0;
  const schedulePlayerCheck = (immediate = false) => {
    if (checkScheduled) return;
    const now = Date.now();
    // 100ms 節流，防直播聊天室刷屏
    if (!immediate && now - lastScheduleTime < 100) return;
    checkScheduled = true;
    lastScheduleTime = now;
    const run = () => {
      checkScheduled = false;
      tryHookPlayer();
      tryNativeSkipAd();
    };
    if (typeof requestAnimationFrame === 'function') {
      requestAnimationFrame(run);
    } else {
      setTimeout(run, 0);
    }
  };

  // 6. SPA 換片與連播事件監聽
  const handleSpaUpdate = (e) => {
    try {
      if (window.ytInitialPlayerResponse) {
        cleanAds(window.ytInitialPlayerResponse);
      }
      if (window.ytInitialData) {
        cleanAds(window.ytInitialData);
      }
      if (window.ytplayer && window.ytplayer.config && window.ytplayer.config.args) {
        cleanAds(window.ytplayer.config.args);
      }
      if (e && e.detail) {
        cleanAds(e.detail);
      }
      schedulePlayerCheck(true);
    } catch (err) {}
  };

  window.addEventListener('yt-navigate-finish', handleSpaUpdate, true);
  document.addEventListener('yt-navigate-finish', handleSpaUpdate, true);
  window.addEventListener('yt-player-updated', handleSpaUpdate, true);
  document.addEventListener('yt-player-updated', handleSpaUpdate, true);
  window.addEventListener('yt-navigate-start', handleSpaUpdate, true);
  document.addEventListener('yt-navigate-start', handleSpaUpdate, true);
  window.addEventListener('yt-page-data-updated', handleSpaUpdate, true);
  document.addEventListener('yt-page-data-updated', handleSpaUpdate, true);

  // 7. 監聽媒體與 DOM 事件
  document.addEventListener('timeupdate', () => schedulePlayerCheck(), true);
  document.addEventListener('play', () => schedulePlayerCheck(true), true);

  // 8. 透過 MutationObserver 監控播放器元素與 class 變化（去抖調度，避免直播聊天室高頻刷屏拖垮播放器）
  try {
    const observer = new MutationObserver((mutations) => {
      let isRelevant = false;
      for (let i = 0; i < mutations.length; i++) {
        const m = mutations[i];
        if (m.target && (m.target.id === 'movie_player' || (m.target.classList && (m.target.classList.contains('html5-video-player') || m.target.classList.contains('video-ads') || m.target.classList.contains('ytp-ad-module'))))) {
          isRelevant = true;
          break;
        }
      }
      if (isRelevant || mutations.length < 5) {
        schedulePlayerCheck();
      }
    });
    if (document.documentElement) {
      observer.observe(document.documentElement, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: ['class']
      });
    } else {
      document.addEventListener('DOMContentLoaded', () => {
        schedulePlayerCheck(true);
        if (document.documentElement) {
          observer.observe(document.documentElement, {
            childList: true,
            subtree: true,
            attributes: true,
            attributeFilter: ['class']
          });
        }
      });
    }
  } catch (e) {}

  schedulePlayerCheck(true);
})();
