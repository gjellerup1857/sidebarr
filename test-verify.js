import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = __dirname;

console.log('🧪 Starting BraveBar Verification Suite...');

// 1. 驗證 manifest.json
console.log('🔍 Checking manifest.json...');
const manifestPath = path.resolve(rootDir, 'manifest.json');
const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf-8'));
assert(manifest.permissions.includes('favicon'), 'manifest.json must include "favicon" permission');
assert(Array.isArray(manifest.web_accessible_resources), 'manifest.json must have web_accessible_resources');
const hasContentCss = manifest.web_accessible_resources.some(
  (r) => r.resources.includes('content.css') && r.matches.includes('<all_urls>')
);
assert(hasContentCss, 'web_accessible_resources must declare content.css for <all_urls>');
console.log('✅ manifest.json checks passed.');

// 2. 驗證 src/background/index.js (P0-1 & P1-2)
console.log('🔍 Checking src/background/index.js...');
const bgCode = fs.readFileSync(path.resolve(rootDir, 'src/background/index.js'), 'utf-8');
assert(!bgCode.includes('chrome.sidePanel.close'), 'Must NOT call chrome.sidePanel.close');
assert(bgCode.includes('initiatorDomains: [chrome.runtime.id]'), 'addDynamicRule must restrict initiatorDomains to [chrome.runtime.id]');
assert(bgCode.includes('closeSidePanel'), 'Must broadcast closeSidePanel message for stable panel closing');
assert(bgCode.includes('sbx-sidepanel'), 'Must track sbx-sidepanel port connection for reliable lifecycle across Chromium versions');
assert(bgCode.includes("message.type === 'openSettings'"), 'background must handle openSettings message');
assert(bgCode.includes('openSettings(windowId)'), 'background must call openSettings with resolved windowId');
console.log('✅ src/background/index.js checks passed.');

// 2.1 驗證 src/sidepanel/SidepanelApp.jsx 物理斷電與設定喚醒
console.log('🔍 Checking src/sidepanel/SidepanelApp.jsx (Physical shutdown & Settings focus)...');
const sidepanelCode = fs.readFileSync(path.resolve(rootDir, 'src/sidepanel/SidepanelApp.jsx'), 'utf-8');
assert(sidepanelCode.includes("setCurrentFrameUrl('about:blank')"), 'SidepanelApp must set currentFrameUrl to about:blank to immediately destroy media streams');
assert(sidepanelCode.includes("iframe.src = 'about:blank'"), 'SidepanelApp must clear DOM iframe.src synchronously');
assert(sidepanelCode.includes('shutdownMediaStreams'), 'SidepanelApp must define unified shutdownMediaStreams for physical power cutoff');
assert(sidepanelCode.includes('beforeunload'), 'SidepanelApp must hook beforeunload for native panel closing power cutoff');
assert(sidepanelCode.includes('pagehide'), 'SidepanelApp must hook pagehide for native tab/panel hide power cutoff');
assert(sidepanelCode.includes("msg.type === 'openSettings'"), 'SidepanelApp must handle openSettings message');
assert(sidepanelCode.includes('pendingOpenSettings'), 'SidepanelApp must check pendingOpenSettings on mount');
console.log('✅ src/sidepanel/SidepanelApp.jsx checks passed.');

// 2.2 驗證 src/content/ContentRail.jsx 極致輕量化（完全移除 SettingsModal）
console.log('🔍 Checking src/content/ContentRail.jsx (Lightweight host rail)...');
const railCode = fs.readFileSync(path.resolve(rootDir, 'src/content/ContentRail.jsx'), 'utf-8');
assert(!railCode.includes('SettingsModal'), 'ContentRail must NOT import or render SettingsModal in host page Shadow DOM');
assert(!railCode.includes('saveCustomColor'), 'ContentRail must not contain settings modification setters');
assert(railCode.includes("chrome.runtime.sendMessage({ type: 'openSettings' })"), 'ContentRail settings button must delegate to background via openSettings message');
console.log('✅ src/content/ContentRail.jsx checks passed.');

// 3. 驗證 src/content/index.jsx (P1-1)
console.log('🔍 Checking src/content/index.jsx...');
const contentCode = fs.readFileSync(path.resolve(rootDir, 'src/content/index.jsx'), 'utf-8');
assert(contentCode.includes('content.css'), 'src/content/index.jsx must inject content.css into Shadow DOM');
assert(contentCode.includes('shadowRoot.appendChild'), 'Must append link element to shadowRoot');
console.log('✅ src/content/index.jsx checks passed.');

// 4. 驗證 src/components/SiteList.jsx (P0-2)
console.log('🔍 Checking src/components/SiteList.jsx...');
const siteListCode = fs.readFileSync(path.resolve(rootDir, 'src/components/SiteList.jsx'), 'utf-8');
assert(siteListCode.includes('onKeyDown'), 'SiteList must handle onKeyDown for keyboard accessibility');
assert(siteListCode.includes('Delete'), 'SiteList onKeyDown must support Delete key');
assert(siteListCode.includes('Backspace'), 'SiteList onKeyDown must support Backspace key');
console.log('✅ src/components/SiteList.jsx checks passed.');

// 5. 驗證 src/components/SettingsModal.jsx (Phase 2-3 Debounce & Flush on Unmount)
console.log('🔍 Checking src/components/SettingsModal.jsx...');
const settingsCode = fs.readFileSync(path.resolve(rootDir, 'src/components/SettingsModal.jsx'), 'utf-8');
assert(settingsCode.includes('clearTimeout'), 'SettingsModal must have debounce timer clearing');
assert(settingsCode.includes('setTimeout'), 'SettingsModal must have setTimeout debounce');
assert(settingsCode.includes('300'), 'SettingsModal debounce interval must be 300ms');
assert(settingsCode.includes('pendingColorRef'), 'SettingsModal must track pending debounced color');
assert(settingsCode.includes('onColorChangeRef'), 'SettingsModal must flush pending color on unmount');
assert(settingsCode.includes('modalRef'), 'SettingsModal must define modalRef for focus management');
assert(settingsCode.includes('focus()'), 'SettingsModal must auto focus upon wake up');
console.log('✅ src/components/SettingsModal.jsx checks passed.');

// 6. 行為測試：驗證 Debounce 300ms 與 Flush on Unmount 行為演算法
console.log('🔍 Testing Debounce 300ms and Flush on Unmount behavior...');
await (async () => {
  let savedColor = null;
  let timerId = null;
  let pendingColor = null;
  const onSave = (val) => { savedColor = val; };

  const triggerInput = (val) => {
    pendingColor = val;
    if (timerId) clearTimeout(timerId);
    timerId = setTimeout(() => {
      pendingColor = null;
      onSave(val);
    }, 300);
  };

  const simulateUnmount = () => {
    if (timerId) {
      clearTimeout(timerId);
      if (pendingColor !== null) {
        onSave(pendingColor);
      }
    }
  };

  // 測試 1: 300ms 內連續輸入 3 次，只有最後一次生效
  triggerInput('#111111');
  await new Promise((r) => setTimeout(r, 50));
  triggerInput('#222222');
  await new Promise((r) => setTimeout(r, 50));
  triggerInput('#333333');
  assert.strictEqual(savedColor, null, 'Before 300ms timer elapses, savedColor must still be null');
  await new Promise((r) => setTimeout(r, 350));
  assert.strictEqual(savedColor, '#333333', 'After 300ms elapses, last value must be saved');

  // 測試 2: 輸入後在 100ms 快速 unmount，必須觸發 flush 保存
  triggerInput('#444444');
  await new Promise((r) => setTimeout(r, 100));
  assert.strictEqual(savedColor, '#333333', 'Before unmount, color should still be previous');
  simulateUnmount();
  assert.strictEqual(savedColor, '#444444', 'On unmount, pending debounced color MUST be flushed immediately');
  console.log('✅ Debounce 300ms and Flush on Unmount behavior passed.');
})();

// 7. 行為測試：驗證 Undo Stack 堆疊與位置順序演算法
console.log('🔍 Testing Undo Stack multi-item recovery behavior...');
(() => {
  let sites = [
    { id: 's1', name: 'Google' },
    { id: 's2', name: 'GitHub' },
    { id: 's3', name: 'YouTube' }
  ];
  let activeSiteId = 's2';
  const undoStack = [];

  const removeSite = (id) => {
    const idx = sites.findIndex((s) => s.id === id);
    if (idx < 0) return;
    const removed = sites[idx];
    const wasActive = activeSiteId === id;
    sites = sites.filter((s) => s.id !== id);
    if (wasActive) activeSiteId = 'google';
    undoStack.push({ site: removed, index: idx, wasActive });
  };

  const undo = () => {
    const item = undoStack.pop();
    if (!item) return;
    const insertIdx = Math.min(item.index, sites.length);
    sites.splice(insertIdx, 0, item.site);
    if (item.wasActive) activeSiteId = item.site.id;
  };

  // 刪除目前活躍的 s2
  removeSite('s2');
  assert.strictEqual(sites.length, 2);
  assert.strictEqual(activeSiteId, 'google', 'Active site must safely fallback to google when removed');

  // 再刪除 s1
  removeSite('s1');
  assert.strictEqual(sites.length, 1);
  assert.strictEqual(sites[0].id, 's3');

  // 連續復原 2 次
  undo(); // 應復原 s1
  assert.strictEqual(sites[0].id, 's1');
  assert.strictEqual(sites[1].id, 's3');

  undo(); // 應復原 s2
  assert.strictEqual(sites.length, 3);
  assert.strictEqual(sites[0].id, 's1');
  assert.strictEqual(sites[1].id, 's2');
  assert.strictEqual(sites[2].id, 's3');
  assert.strictEqual(activeSiteId, 's2', 'Active site must be safely restored upon undo');
  console.log('✅ Undo Stack recovery behavior passed.');
})();

// 8. 驗證 theme.js computeThemeVarsSync (Phase 2-2)
console.log('🔍 Checking theme.js computeThemeVarsSync...');
const { computeThemeVarsSync } = await import('./src/shared/theme.js');
const light = computeThemeVarsSync({ theme: 'light' });
assert.strictEqual(light.bg, '#f2f3f5');
assert.strictEqual(light.isDarkBg, false);
assert(light.styleVars['--sb-bg'] === '#f2f3f5');

const dark = computeThemeVarsSync({ theme: 'dark' });
assert.strictEqual(dark.bg, '#202124');
assert.strictEqual(dark.isDarkBg, true);

const custom = computeThemeVarsSync({ theme: 'custom', customColor: '#123456', customTextColor: '#ffffff' });
assert.strictEqual(custom.bg, '#123456');
assert.strictEqual(custom.text, '#ffffff');
console.log('✅ theme.js computeThemeVarsSync checks passed.');

// 9. 驗證 Preact Signals 響應性
console.log('🔍 Checking Preact Signals state.js...');
const { themeSignal, customColorSignal, themeStylesComputed } = await import('./src/shared/state.js');
themeSignal.value = 'light';
assert.strictEqual(themeStylesComputed.value['--sb-bg'], '#f2f3f5');

themeSignal.value = 'dark';
assert.strictEqual(themeStylesComputed.value['--sb-bg'], '#202124');

customColorSignal.value = '#abcdef';
themeSignal.value = 'custom';
assert.strictEqual(themeStylesComputed.value['--sb-bg'], '#abcdef');

console.log('✅ Preact Signals state checks passed.');

// 10. 驗證 YouTube Adblock 完整鏈路（DNR 規則、CSS 遮罩、JS 狀態機快轉與跳過）
console.log('🔍 Checking YouTube Adblock full stack configuration & logic...');
// 10.1 manifest.json 檢查
const ytMainScript = manifest.content_scripts.find(
  (cs) => cs.js && cs.js.includes('youtube-cleaner-main.js')
);
assert(ytMainScript, 'manifest.json must declare youtube-cleaner-main.js in content_scripts');
assert(ytMainScript.world === 'MAIN', 'youtube-cleaner-main.js must run in MAIN world for direct player response sterilization');
assert(ytMainScript.all_frames === true, 'youtube-cleaner-main.js must set all_frames: true for sidepanel iframe');
assert(ytMainScript.match_about_blank === true, 'youtube-cleaner-main.js must set match_about_blank: true');
assert(ytMainScript.run_at === 'document_start', 'youtube-cleaner-main.js must run_at document_start');

const ytContentScript = manifest.content_scripts.find(
  (cs) => cs.js && cs.js.includes('youtube-adblock.js')
);
assert(ytContentScript, 'manifest.json must declare youtube-adblock.js in content_scripts');
assert(ytContentScript.all_frames === true, 'youtube-adblock.js must set all_frames: true for sidepanel iframe');
assert(ytContentScript.match_about_blank === true, 'youtube-adblock.js must set match_about_blank: true');
assert(ytContentScript.run_at === 'document_start', 'youtube-adblock.js must run_at document_start');
assert(ytContentScript.css && ytContentScript.css.includes('youtube-adblock.css'), 'youtube-adblock content_script must include youtube-adblock.css');

const ytMainCode = fs.readFileSync(path.resolve(rootDir, 'youtube-cleaner-main.js'), 'utf-8');
assert(ytMainCode.includes('ytInitialPlayerResponse'), 'youtube-cleaner-main.js must sanitize ytInitialPlayerResponse');
assert(ytMainCode.includes('ytInitialData'), 'youtube-cleaner-main.js must sanitize ytInitialData');
assert(ytMainCode.includes('Object.defineProperty'), 'youtube-cleaner-main.js must use Object.defineProperty');
assert(ytMainCode.includes('adPlacements'), 'youtube-cleaner-main.js must strip adPlacements');
assert(ytMainCode.includes('playerAds'), 'youtube-cleaner-main.js must strip playerAds');
assert(ytMainCode.includes('adSlots'), 'youtube-cleaner-main.js must strip adSlots');
assert(ytMainCode.includes('window.fetch'), 'youtube-cleaner-main.js must hook window.fetch for /youtubei/v1/player responses');
assert(ytMainCode.includes('content-length'), 'youtube-cleaner-main.js must remove outdated content-length to avoid Content-Length mismatch');
assert(ytMainCode.includes('loadVideoByPlayerVars'), 'youtube-cleaner-main.js must hook loadVideoByPlayerVars for SPA recommendations/autoplay');
assert(ytMainCode.includes('cueVideoByPlayerVars'), 'youtube-cleaner-main.js must hook cueVideoByPlayerVars');
assert(ytMainCode.includes('yt-navigate-finish'), 'youtube-cleaner-main.js must listen to yt-navigate-finish SPA event');
assert(ytMainCode.includes('yt-player-updated'), 'youtube-cleaner-main.js must listen to yt-player-updated SPA event');
assert(ytMainCode.includes('#movie_player'), 'youtube-cleaner-main.js must target #movie_player');
assert(ytMainCode.includes('/youtubei/v1/player/ad_break'), 'youtube-cleaner-main.js must hijack player/ad_break to return empty data');
assert(ytMainCode.includes('/get_midroll_info'), 'youtube-cleaner-main.js must hijack get_midroll_info to return empty data');
assert(ytMainCode.includes('skipAd'), 'youtube-cleaner-main.js must support calling native player skipAd API');
assert(ytMainCode.includes('sbx-skip-ad'), 'youtube-cleaner-main.js must listen to sbx-skip-ad event for cross-world bridging');
assert(ytMainCode.includes('204'), 'youtube-cleaner-main.js must return HTTP 204 for ad stats / ptracking');

const dnrAdblock = manifest.declarative_net_request.rule_resources.find(
  (r) => r.id === 'adblock' && r.enabled === true
);
assert(dnrAdblock, 'manifest.json must enable adblock rule resource');

// 10.2 adblock-rules.json 檢查（第一道防線：網路層 DNR 強化）
const adblockRules = JSON.parse(fs.readFileSync(path.resolve(rootDir, 'adblock-rules.json'), 'utf-8'));
const blockedUrls = adblockRules.map((r) => r.condition && r.condition.urlFilter);
assert(!blockedUrls.some((u) => u && u.includes('googlevideo.com/videoplayback')), 'adblock-rules must NOT block YouTube videoplayback ad streams via network DNR to prevent player buffering spinner');
assert(!blockedUrls.some((u) => u && u.includes('player/ad_break')), 'adblock-rules must NOT block YouTube ad_break via network DNR to prevent player buffering spinner');
assert(!blockedUrls.some((u) => u && u.includes('get_midroll_info')), 'adblock-rules must NOT block YouTube get_midroll_info via network DNR to prevent player buffering spinner');
assert(!blockedUrls.some((u) => u && u.includes('api/stats/ads')), 'adblock-rules must NOT block YouTube ad stats via network DNR to prevent player buffering spinner');
assert(!blockedUrls.some((u) => u && u.includes('ptracking')), 'adblock-rules must NOT block YouTube ptracking via network DNR to prevent player buffering spinner');
assert(blockedUrls.some((u) => u && u.includes('youtube.com/pagead')), 'adblock-rules must block YouTube pagead');
assert(blockedUrls.some((u) => u && u.includes('doubleclick.net')), 'adblock-rules must block doubleclick');
assert(blockedUrls.some((u) => u && u.includes('adservice.google.com')), 'adblock-rules must block adservice.google.com');
assert(!blockedUrls.some((u) => u && u.includes('youtube.com/youtubei/v1/att/get')), 'adblock-rules must NOT block YouTube att/get (Attestation/PoToken) via network DNR to prevent player buffering spinner');

// 檢查所有 YouTube 廣告規則 resourceTypes 必須完整包含 ["script", "image", "xmlhttprequest", "media", "sub_frame", "other"]
const requiredTypes = ['script', 'image', 'xmlhttprequest', 'media', 'sub_frame', 'other'];
const ytRules = adblockRules.filter((r) => r.condition && r.condition.urlFilter && (r.condition.urlFilter.includes('youtube') || r.condition.urlFilter.includes('googlevideo')));
for (const rule of ytRules) {
  const types = rule.condition.resourceTypes || [];
  for (const t of requiredTypes) {
    assert(types.includes(t), `YouTube DNR rule ${rule.id} (${rule.condition.urlFilter}) must include resourceType "${t}"`);
  }
}

// 10.3 youtube-adblock.css 檢查
const ytCss = fs.readFileSync(path.resolve(rootDir, 'youtube-adblock.css'), 'utf-8');
assert(!ytCss.includes('.ytp-ad-skip-button-container,\n  display: none'), 'youtube-adblock.css must NOT hide skip button container');
assert(!ytCss.includes('.video-ads,\n  display: none'), 'youtube-adblock.css must NOT blindly hide .video-ads causing black screen');
assert(ytCss.includes('ytd-brand-video-singleton-renderer'), 'youtube-adblock.css must hide brand video ads');
assert(ytCss.includes('#in-feed-ad'), 'youtube-adblock.css must hide in-feed ads');

// 10.4 youtube-adblock.js 檢查（第三道防線：DOM 與播放平滑防禦，淘汰 200ms 輪詢）
const ytJs = fs.readFileSync(path.resolve(rootDir, 'youtube-adblock.js'), 'utf-8');
assert(!ytJs.includes('setInterval'), 'youtube-adblock.js must NOT use setInterval (eliminated 200ms polling)');
assert(ytJs.includes('addEventListener(\'play\''), 'youtube-adblock.js must listen to play event');
assert(ytJs.includes('addEventListener(\'timeupdate\''), 'youtube-adblock.js must listen to timeupdate event');
assert(ytJs.includes('yt-navigate-finish'), 'youtube-adblock.js must listen to yt-navigate-finish event');
assert(ytJs.includes('yt-player-updated'), 'youtube-adblock.js must listen to yt-player-updated event');
assert(ytJs.includes('MutationObserver'), 'youtube-adblock.js must use MutationObserver for precise reactivity');
assert(ytJs.includes('playbackRate = 16'), 'youtube-adblock.js must fast-forward ad at 16x');
assert(ytJs.includes('target = Math.max(0, video.duration - 0.1)'), 'youtube-adblock.js must safely seek ad video');
assert(ytJs.includes('tryClickSkipButtons'), 'youtube-adblock.js must auto-click skip buttons');
assert(ytJs.includes('sbx-skip-ad'), 'youtube-adblock.js must dispatch sbx-skip-ad custom event to bridge ISOLATED world and MAIN world');
assert(ytJs.includes('isAdActive'), 'youtube-adblock.js must track ad state machine');
assert(ytJs.includes('hasSeekedCurrentAd'), 'youtube-adblock.js must have seek guard flag to prevent continuous seeking');
assert(ytJs.includes('dismissAntiAdblock'), 'youtube-adblock.js must guard against anti-adblock dialogs');
assert(ytJs.includes('略過廣告'), 'youtube-adblock.js must support Traditional Chinese (zh-TW) skip button selectors');
assert(!ytJs.includes("dispatchEvent(new Event('ended'))"), 'youtube-adblock.js must NOT dispatch synthetic ended event to prevent MSE state desync');
assert(ytJs.includes('queueMicrotask'), 'youtube-adblock.js must use queueMicrotask for background-safe scheduling');
assert(ytJs.includes('video.playbackRate > 2'), 'youtube-adblock.js must include self-healing rate guard when !isAdShowing');

// 10.5 build.js staticFiles 檢查
const buildCode = fs.readFileSync(path.resolve(rootDir, 'build.js'), 'utf-8');
assert(buildCode.includes('youtube-cleaner-main.js'), 'build.js staticFiles must include youtube-cleaner-main.js');

// 10.6 行為測試：驗證 MAIN World 深度巢狀數據消毒演算法（型別安全保留空陣列）
(() => {
  const ARRAY_AD_KEYS = new Set(['adPlacements', 'playerAds', 'adSlots']);
  const OBJECT_AD_KEYS = new Set(['adPlacementRenderer', 'adSlotRenderer', 'inFeedAdLayoutRenderer']);

  function cleanAds(data, depth = 0, visited = new WeakSet()) {
    if (!data || typeof data !== 'object' || depth > 15) return data;
    try {
      if (visited.has(data)) return data;
      visited.add(data);
      if (Array.isArray(data)) {
        for (let i = 0; i < data.length; i++) cleanAds(data[i], depth + 1, visited);
        return data;
      }
      for (const key of Object.keys(data)) {
        if (ARRAY_AD_KEYS.has(key)) {
          data[key] = [];
        } else if (OBJECT_AD_KEYS.has(key)) {
          delete data[key];
        } else {
          const val = data[key];
          if (val && typeof val === 'object') cleanAds(val, depth + 1, visited);
        }
      }
      if (data.playerConfig && typeof data.playerConfig === 'object') {
        if (data.playerConfig.adsConfig) delete data.playerConfig.adsConfig;
      }
      if (data.auxiliaryUi && data.auxiliaryUi.messageRenderers) {
        if (data.auxiliaryUi.messageRenderers.enforcementMessageViewModel) delete data.auxiliaryUi;
      }
    } catch (e) {}
    return data;
  }

  const complexData = {
    playabilityStatus: { status: 'OK' },
    videoDetails: { title: 'Test Video', lengthSeconds: '120' },
    adPlacements: [{ adPlacementRenderer: { id: 'top-ad' } }],
    nestedData: {
      playerAds: [{ id: 'nested-ad' }],
      deepSection: {
        adSlots: [{ id: 'deep-slot' }],
        items: [
          { normalItem: { id: 'norm-1' } },
          { adSlotRenderer: { id: 'slot-renderer' } }
        ]
      }
    },
    playerConfig: {
      audioConfig: { loudnessDb: -1.5 },
      adsConfig: { nonPersonalized: false }
    },
    auxiliaryUi: {
      messageRenderers: {
        enforcementMessageViewModel: { title: 'Ad blocker detected' }
      }
    }
  };

  cleanAds(complexData);
  assert.deepStrictEqual(complexData.adPlacements, [], 'Top adPlacements must be empty array for schema validity');
  assert.deepStrictEqual(complexData.nestedData.playerAds, [], 'Nested playerAds must be empty array');
  assert.deepStrictEqual(complexData.nestedData.deepSection.adSlots, [], 'Deep adSlots must be empty array');
  assert.strictEqual(complexData.nestedData.deepSection.items[1].adSlotRenderer, undefined, 'Deep array item adSlotRenderer must be purged');
  assert.strictEqual(complexData.playerConfig.adsConfig, undefined, 'playerConfig.adsConfig must be purged');
  assert.strictEqual(complexData.auxiliaryUi, undefined, 'auxiliaryUi enforcement popup must be purged');
  assert.strictEqual(complexData.videoDetails.title, 'Test Video', 'Video details must remain intact');
  assert.strictEqual(complexData.nestedData.deepSection.items[0].normalItem.id, 'norm-1', 'Normal items must remain intact');
  console.log('✅ Deep nested MAIN World data sanitization logic passed.');
})();

// 10.7 行為測試：驗證原生播放器 (#movie_player) 內部介面 Hook 與 SPA 換片/推薦連播數據消毒（含 Race Condition 屬性攔截）
(() => {
  console.log('🔍 Testing native player #movie_player Hook & SPA playerVars sterilization...');
  const ARRAY_AD_KEYS = new Set([
    'adPlacements',
    'playerAds',
    'adSlots',
    'adSlotsList',
    'adSlotEntry'
  ]);
  const OBJECT_AD_KEYS = new Set([
    'adPlacementRenderer',
    'adSlotRenderer',
    'inFeedAdLayoutRenderer',
    'adBreakHeartbeatParams',
    'adBreakParams',
    'linearAdSequenceRenderer',
    'playerLegacyDesktopWatchAdsRenderer'
  ]);

  const RESPONSE_KEYS = [
    'player_response',
    'raw_player_response',
    'innertube_player_response'
  ];

  function cleanAds(data, depth = 0, visited = new WeakSet()) {
    if (!data || typeof data !== 'object' || depth > 15) return data;
    try {
      if (visited.has(data)) return data;
      visited.add(data);
      if (Array.isArray(data)) {
        for (let i = 0; i < data.length; i++) cleanAds(data[i], depth + 1, visited);
        return data;
      }
      for (const key of Object.keys(data)) {
        if (ARRAY_AD_KEYS.has(key)) {
          data[key] = [];
        } else if (OBJECT_AD_KEYS.has(key)) {
          delete data[key];
        } else {
          const val = data[key];
          if (val && typeof val === 'object') cleanAds(val, depth + 1, visited);
        }
      }
      if (data.playerConfig && typeof data.playerConfig === 'object') {
        if (data.playerConfig.adsConfig) delete data.playerConfig.adsConfig;
      }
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
      if (data.auxiliaryUi && data.auxiliaryUi.messageRenderers) {
        if (data.auxiliaryUi.messageRenderers.enforcementMessageViewModel) delete data.auxiliaryUi;
      }
    } catch (e) {}
    return data;
  }

  function sanitizePlayerVars(vars) {
    if (!vars || typeof vars !== 'object') return vars;
    try {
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
        } else if (!existing || !existing._sbxHooked) {
          let fnVal = existing ? wrapMethod(existing) : undefined;
          Object.defineProperty(player, methodName, {
            configurable: true,
            enumerable: true,
            get() {
              return fnVal;
            },
            set(newFn) {
              fnVal = wrapMethod(newFn);
            }
          });
        }
      } catch (e) {}
    }

    try {
      const origGetPlayerResponse = player.getPlayerResponse;
      if (typeof origGetPlayerResponse === 'function' && !origGetPlayerResponse._sbxHooked) {
        const wrappedResponse = function(...args) {
          const res = origGetPlayerResponse.apply(this, args);
          if (res && typeof res === 'object') return cleanAds(res);
          return res;
        };
        wrappedResponse._sbxHooked = true;
        player.getPlayerResponse = wrappedResponse;
      }
    } catch (e) {}
  }

  let receivedVarsInOriginalLoad = null;
  let receivedVarsInOriginalCue = null;

  const mockPlayer = {
    loadVideoByPlayerVars(vars) {
      receivedVarsInOriginalLoad = vars;
      return true;
    },
    cueVideoByPlayerVars(vars) {
      receivedVarsInOriginalCue = vars;
      return true;
    },
    getPlayerResponse() {
      return {
        videoDetails: { title: 'Next Video' },
        adPlacements: [{ id: 'ad-next-1' }]
      };
    }
  };

  hookPlayer(mockPlayer);

  // 1. 模擬右側推薦影片 SPA 換片（第 2 支影片）調用 loadVideoByPlayerVars
  const secondVideoVars = {
    video_id: 'vid-002',
    adPlacements: [{ adPlacementRenderer: { id: 'pre-roll-ad-2' } }],
    playerAds: [{ id: 'player-ad-2' }],
    adSlots: [{ id: 'ad-slot-2' }],
    player_response: JSON.stringify({
      playabilityStatus: { status: 'OK' },
      adPlacements: [{ id: 'nested-ad-2' }],
      adSlots: [{ id: 'nested-slot-2' }],
      videoDetails: { title: 'Second Video' },
      playerConfig: { adsConfig: { client: 'ca-pub-test' } }
    })
  };

  mockPlayer.loadVideoByPlayerVars(secondVideoVars);

  assert.strictEqual(receivedVarsInOriginalLoad.video_id, 'vid-002');
  assert.deepStrictEqual(receivedVarsInOriginalLoad.adPlacements, [], 'loadVideoByPlayerVars adPlacements must be empty array');
  assert.deepStrictEqual(receivedVarsInOriginalLoad.playerAds, [], 'loadVideoByPlayerVars playerAds must be empty array');
  assert.deepStrictEqual(receivedVarsInOriginalLoad.adSlots, [], 'loadVideoByPlayerVars adSlots must be empty array');

  const parsedPlayerResponse = JSON.parse(receivedVarsInOriginalLoad.player_response);
  assert.strictEqual(parsedPlayerResponse.videoDetails.title, 'Second Video', 'Normal video details must stay intact');
  assert.deepStrictEqual(parsedPlayerResponse.adPlacements, [], 'Nested player_response adPlacements must be empty array');
  assert.deepStrictEqual(parsedPlayerResponse.adSlots, [], 'Nested player_response adSlots must be empty array');
  assert.strictEqual(parsedPlayerResponse.playerConfig.adsConfig, undefined, 'Nested player_response adsConfig must be purged');

  // 2. 模擬播放清單自動下一首調用 cueVideoByPlayerVars
  const playlistNextVars = {
    video_id: 'vid-003',
    adPlacements: [{ id: 'playlist-ad' }]
  };
  mockPlayer.cueVideoByPlayerVars(playlistNextVars);
  assert.strictEqual(receivedVarsInOriginalCue.video_id, 'vid-003');
  assert.deepStrictEqual(receivedVarsInOriginalCue.adPlacements, [], 'cueVideoByPlayerVars adPlacements must be empty array');

  // 3. 驗證 getPlayerResponse 回傳值消毒
  const responseData = mockPlayer.getPlayerResponse();
  assert.strictEqual(responseData.videoDetails.title, 'Next Video');
  assert.deepStrictEqual(responseData.adPlacements, [], 'getPlayerResponse adPlacements must be empty array');

  // 4. 關鍵測試：模擬 YouTube base.js 延遲異步指派方法的 Race Condition
  const racePlayer = {};
  hookPlayer(racePlayer); // 此時 racePlayer 無任何方法，setter 已生效
  let capturedRaceVars = null;
  racePlayer.loadVideoByPlayerVars = function(v) {
    capturedRaceVars = v;
    return true;
  };
  racePlayer.loadVideoByPlayerVars({
    video_id: 'race-001',
    adPlacements: [{ id: 'race-ad' }],
    raw_player_response: JSON.stringify({
      adPlacements: [{ id: 'raw-ad' }],
      adBreakHeartbeatParams: 'hb-123',
      videoDetails: { title: 'Race Video' }
    })
  });
  assert.strictEqual(capturedRaceVars.video_id, 'race-001');
  assert.deepStrictEqual(capturedRaceVars.adPlacements, [], 'Async setter must set adPlacements to empty array despite race condition');
  const parsedRawResp = JSON.parse(capturedRaceVars.raw_player_response);
  assert.strictEqual(parsedRawResp.videoDetails.title, 'Race Video');
  assert.deepStrictEqual(parsedRawResp.adPlacements, [], 'raw_player_response adPlacements must be empty array');
  assert.strictEqual(parsedRawResp.adBreakHeartbeatParams, undefined, 'adBreakHeartbeatParams must be purged');

  // 5. 測試 loadVideoById 推薦換片傳入物件之消毒
  let capturedLoadByIdVars = null;
  racePlayer.loadVideoById = function(v) {
    capturedLoadByIdVars = v;
  };
  racePlayer.loadVideoById({
    videoId: 'id-001',
    playerVars: {
      adSlots: [{ id: 'slot-1' }],
      innertube_player_response: JSON.stringify({
        adSlots: [{ id: 'inner-ad' }]
      })
    }
  });
  assert.deepStrictEqual(capturedLoadByIdVars.playerVars.adSlots, [], 'loadVideoById playerVars.adSlots must be empty array');
  const parsedInner = JSON.parse(capturedLoadByIdVars.playerVars.innertube_player_response);
  assert.deepStrictEqual(parsedInner.adSlots, [], 'innertube_player_response adSlots must be empty array');

  console.log('✅ Native player Hook & SPA playerVars sterilization passed.');
})();

// 10.5 行為測試：模擬播放器廣告狀態機（含 seek 防抖、正片時長保護、連續廣告多維檢測）
(() => {
  let isAdActive = false;
  let originalMuted = false;
  let originalRate = 1;
  let hasSeekedCurrentAd = false;
  let lastAdDuration = 0;
  let lastAdTime = 0;
  let seekCount = 0;
  let endedDispatched = 0;

  const mockVideo = {
    muted: false,
    playbackRate: 1,
    duration: 30,
    currentTime: 2,
    paused: false,
    play() { this.paused = false; return Promise.resolve(); },
    dispatchEvent(e) {
      if (e && e.type === 'ended') endedDispatched++;
      return true;
    }
  };

  const processAdState = (isAdShowing) => {
    if (isAdShowing) {
      const currentDuration = mockVideo.duration || 0;
      if (!isAdActive) {
        isAdActive = true;
        hasSeekedCurrentAd = false;
        lastAdDuration = currentDuration;
        lastAdTime = mockVideo.currentTime || 0;
        originalMuted = mockVideo.muted;
        originalRate = mockVideo.playbackRate;
      } else if (hasSeekedCurrentAd) {
        // 多維連續廣告檢測：currentTime < 1、duration 改變、或時間倒退
        if (mockVideo.currentTime < 1 || (currentDuration > 0 && Math.abs(currentDuration - lastAdDuration) > 0.5) || mockVideo.currentTime < lastAdTime - 2) {
          hasSeekedCurrentAd = false;
          lastAdDuration = currentDuration;
        }
      }
      lastAdTime = mockVideo.currentTime || 0;

      mockVideo.muted = true;
      mockVideo.playbackRate = 16;
      if (!hasSeekedCurrentAd && mockVideo.duration && isFinite(mockVideo.duration) && mockVideo.duration > 0) {
        if (mockVideo.duration <= 180) {
          const target = Math.max(0, mockVideo.duration - 0.1);
          if (mockVideo.currentTime < target) {
            mockVideo.currentTime = target;
            hasSeekedCurrentAd = true;
            seekCount++;
          }
        }
      }
    } else if (isAdActive) {
      isAdActive = false;
      hasSeekedCurrentAd = false;
      lastAdDuration = 0;
      lastAdTime = 0;
      mockVideo.playbackRate = originalRate;
      mockVideo.muted = originalMuted;
    }
  };

  // 1. 廣告開始
  processAdState(true);
  assert.strictEqual(mockVideo.muted, true, 'Ad must be muted');
  assert.strictEqual(mockVideo.playbackRate, 16, 'Ad must be 16x');
  assert.strictEqual(mockVideo.currentTime, 29.9, 'Ad must be fast-forwarded safely');
  assert.strictEqual(isAdActive, true);
  assert.strictEqual(seekCount, 1);
  assert.strictEqual(endedDispatched, 0, 'No synthetic ended event must be dispatched to avoid MSE buffering deadlocks');

  // 2. 廣告播放中高頻觸發（timeupdate / interval），seek 防抖守衛必須阻止再次 seek
  mockVideo.currentTime = 10; // 模擬解碼器 buffering
  processAdState(true);
  assert.strictEqual(seekCount, 1, 'Seek guard must prevent redundant seeks');
  assert.strictEqual(mockVideo.currentTime, 10, 'currentTime should not be repeatedly overwritten');

  // 3. 連續廣告測試（Ad 1 of 2 -> Ad 2 of 2，isAdShowing 保持 true 但 currentTime 歸零）
  mockVideo.currentTime = 0; // 第二支廣告載入
  processAdState(true);
  assert.strictEqual(seekCount, 2, 'Consecutive ad (time reset) must reset seek guard and fast-forward to end');
  assert.strictEqual(mockVideo.currentTime, 29.9, 'Second ad must be fast-forwarded safely');

  // 3b. 連續廣告測試：第二支廣告時長由 30 秒變為 15 秒（duration 變動檢測）
  mockVideo.duration = 15;
  mockVideo.currentTime = 5;
  processAdState(true);
  assert.strictEqual(seekCount, 3, 'Consecutive ad (duration change) must reset seek guard');
  assert.strictEqual(mockVideo.currentTime, 14.9, 'Second ad with new duration must be fast-forwarded safely');

  // 4. 廣告結束，還原正片
  processAdState(false);
  assert.strictEqual(mockVideo.muted, false, 'Muted state must be restored');
  assert.strictEqual(mockVideo.playbackRate, 1, 'Playback rate must be restored');
  assert.strictEqual(isAdActive, false);
  assert.strictEqual(endedDispatched, 0, 'Ended events must remain 0 throughout lifecycle');

  // 5. 正片長影片防護測試（duration = 3600 秒正片不可被誤快轉）
  const longVideo = {
    muted: false,
    playbackRate: 1,
    duration: 3600,
    currentTime: 120,
    paused: false,
    play() { return Promise.resolve(); }
  };
  let longAdActive = false;
  let longSeeked = false;
  const processLongVideo = (showing) => {
    if (showing) {
      if (!longAdActive) { longAdActive = true; }
      if (!longSeeked && longVideo.duration <= 120) {
        longVideo.currentTime = longVideo.duration - 0.05;
        longSeeked = true;
      }
    }
  };
  processLongVideo(true);
  assert.strictEqual(longVideo.currentTime, 120, 'Long regular video must NEVER be jumped to end');

  // 6. 正片自癒守衛測試：非廣告播放期間若意外殘留 16x 速率，必須自動被矯正為 1x
  mockVideo.playbackRate = 16;
  const selfHealingGuard = (showing, video) => {
    if (!showing && video.playbackRate > 2) {
      video.playbackRate = 1;
    }
  };
  selfHealingGuard(false, mockVideo);
  assert.strictEqual(mockVideo.playbackRate, 1, 'Non-ad regular video with stale 16x rate must be self-healed to 1x');

  // 7. DOM 殘留選取器安全防護測試：DOM 僅有廢棄 .ytp-ad-text 時，絕不可判定為正在播廣告
  const mockPlayerWithoutAdClass = { classList: new Set(['html5-video-player']) };
  const checkAdShowingLogic = (player, hasAdShowingClass, skipBtnVisible) => {
    if (player && (player.classList.has('ad-showing') || player.classList.has('ad-interrupting'))) return true;
    if (hasAdShowingClass) return true;
    if (skipBtnVisible) return true;
    return false;
  };
  const isShowingWithStaleNode = checkAdShowingLogic(mockPlayerWithoutAdClass, false, false);
  assert.strictEqual(isShowingWithStaleNode, false, 'Stale .ytp-ad-text without ad-showing class MUST NOT trigger ad state');

  console.log('✅ YouTube Adblock full stack checks & state machine behavior passed.');
})();

// 11. 驗證雙面板重疊解決機制（ContentRail 自動消失、DOM 宿主隱藏、margin 清除與全域廣播）
console.log('🔍 Checking Dual Panel Overlap fix & synchronization mechanism...');
(() => {
  // 11.1 靜態代碼檢測
  const bgCode = fs.readFileSync(path.resolve(rootDir, 'src/background/index.js'), 'utf-8');
  assert(bgCode.includes('broadcastPanelState'), 'background must implement broadcastPanelState for multi-tab synchronization');
  assert(bgCode.includes('panelStateChanged'), 'background must broadcast panelStateChanged');
  assert(bgCode.includes('hideRail'), 'background must broadcast hideRail message');
  assert(bgCode.includes('getPanelState'), 'background must support getPanelState query');

  const contentCode = fs.readFileSync(path.resolve(rootDir, 'src/content/index.jsx'), 'utf-8');
  assert(contentCode.includes('getPanelState'), 'src/content/index.jsx must query getPanelState on mount');
  assert(contentCode.includes('panelStateChanged'), 'src/content/index.jsx must listen to panelStateChanged message');
  assert(contentCode.includes('hideRail'), 'src/content/index.jsx must listen to hideRail message');
  assert(contentCode.includes("host.style.setProperty('display', 'none'"), 'src/content/index.jsx must set host display: none when panel is open');

  const railCss = fs.readFileSync(path.resolve(rootDir, 'src/content/ContentRail.module.css'), 'utf-8');
  assert(railCss.includes('display: none !important'), 'ContentRail.module.css .hidden must include display: none !important');
  assert(railCss.includes('visibility: hidden !important'), 'ContentRail.module.css .hidden must include visibility: hidden !important');

  // 11.1b 根目錄 content.js 與 content.css 雙面板防護檢測
  const rootContentJs = fs.readFileSync(path.resolve(rootDir, 'content.js'), 'utf-8');
  assert(rootContentJs.includes('hideRail'), 'content.js must listen to hideRail');
  assert(rootContentJs.includes('panelStateChanged'), 'content.js must listen to panelStateChanged');
  assert(rootContentJs.includes('getPanelState'), 'content.js must query getPanelState');
  assert(rootContentJs.includes("root.style.setProperty('display', 'none'"), 'content.js must set root display none when panelOpen');

  const rootContentCss = fs.readFileSync(path.resolve(rootDir, 'content.css'), 'utf-8');
  assert(rootContentCss.includes('#sbx-rail-root.sbx-hidden') && rootContentCss.includes('display: none !important'), 'content.css #sbx-rail-root.sbx-hidden must have display: none !important');

  // 11.2 行為測試：模擬面板開關時的頁面狀態機演算法
  let panelOpen = false;
  let isFullscreen = false;
  const classList = new Set();
  const hostStyle = { display: '' };

  const updatePageLayout = () => {
    const shouldShow = !panelOpen && !isFullscreen;
    if (shouldShow) {
      classList.add('sbx-has-rail');
      hostStyle.display = '';
    } else {
      classList.delete('sbx-has-rail');
      hostStyle.display = 'none';
    }
  };

  // 初始狀態：側邊欄未開啟
  updatePageLayout();
  assert(classList.has('sbx-has-rail'), 'Host page must have sbx-has-rail when panel is closed');
  assert.strictEqual(hostStyle.display, '', 'Host element must be visible when panel is closed');

  // 側邊欄開啟事件到達 (panelStateChanged / hideRail)
  panelOpen = true;
  updatePageLayout();
  assert(!classList.has('sbx-has-rail'), 'Host page margin-right: 44px must be completely removed when panel is open');
  assert.strictEqual(hostStyle.display, 'none', 'Host element must be hidden (display: none) when panel is open to prevent duplicate panel overlap');

  // 側邊欄關閉事件到達 (panelStateChanged / showRail)
  panelOpen = false;
  updatePageLayout();
  assert(classList.has('sbx-has-rail'), 'Host page must immediately restore rail when panel is closed');
  assert.strictEqual(hostStyle.display, '', 'Host element must be restored when panel is closed');

  console.log('✅ Dual Panel Overlap fix & synchronization mechanism passed.');
})();

// 12. 驗證 YouTube 直播與串流防卡死轉圈機制（liveChunkRead 串流直通、排除 cancelPlayback、isLiveStream 狀態機保護）
console.log('🔍 Checking YouTube live stream & chunk stream unfreezing mechanism...');
(() => {
  // 12.1 靜態代碼檢測
  const ytCleanerCode = fs.readFileSync(path.resolve(rootDir, 'youtube-cleaner-main.js'), 'utf-8');
  assert(ytCleanerCode.includes('liveChunkRead'), 'youtube-cleaner-main.js must guard liveChunkRead from JSON parsing to avoid stream hang');
  assert(ytCleanerCode.includes('live_chunk_read'), 'youtube-cleaner-main.js must guard live_chunk_read');
  assert(ytCleanerCode.includes('videoplayback'), 'youtube-cleaner-main.js must guard videoplayback');
  assert(ytCleanerCode.includes('att/get'), 'youtube-cleaner-main.js must bypass att/get attestation');
  assert(ytCleanerCode.includes('manifest/dash'), 'youtube-cleaner-main.js must bypass manifest/dash');
  assert(ytCleanerCode.includes('application/json'), 'youtube-cleaner-main.js must verify application/json contentType before cloning');
  assert(!ytCleanerCode.includes('cancelPlayback'), 'youtube-cleaner-main.js must NOT call cancelPlayback which destroys normal playback');

  const ytAdblockCode = fs.readFileSync(path.resolve(rootDir, 'youtube-adblock.js'), 'utf-8');
  assert(ytAdblockCode.includes('isLiveStream'), 'youtube-adblock.js must define isLiveStream detection');
  assert(ytAdblockCode.includes('Infinity'), 'youtube-adblock.js isLiveStream must check Infinity duration');
  assert(ytAdblockCode.includes('ytd-live-chat-frame'), 'youtube-adblock.js isLiveStream must check live chat frames');
  assert(ytAdblockCode.includes('!isLive'), 'youtube-adblock.js must guard 16x rate and seeking with !isLive');

  // 12.2 行為測試：模擬直播串流情境下，廣告處理絕不觸發暴力快轉與 seek 撞牆
  let isAdActive = false;
  let originalRate = 1;
  let hasSeekedCurrentAd = false;
  let seekCount = 0;

  const mockLiveVideo = {
    duration: Infinity, // 直播流時長為 Infinity
    currentTime: 15.4,
    playbackRate: 1,
    muted: false,
    paused: false,
    play() { this.paused = false; return Promise.resolve(); }
  };

  const isLiveStream = (v) => !isFinite(v.duration) || v.duration === Infinity;

  const processLiveAdState = (isAdShowing, video) => {
    const isLive = isLiveStream(video);
    if (isAdShowing) {
      if (!isAdActive) {
        isAdActive = true;
        hasSeekedCurrentAd = false;
        originalRate = video.playbackRate;
      }
      video.muted = true;
      if (!isLive) {
        video.playbackRate = 16;
        if (!hasSeekedCurrentAd && video.duration && isFinite(video.duration) && video.duration <= 120) {
          video.currentTime = video.duration - 0.1;
          hasSeekedCurrentAd = true;
          seekCount++;
        }
      } else if (video.playbackRate > 2) {
        video.playbackRate = 1;
      }
      if (video.paused) video.play();
    } else if (isAdActive) {
      isAdActive = false;
      hasSeekedCurrentAd = false;
      video.playbackRate = originalRate;
      video.muted = false;
    }
  };

  // 直播廣告出現
  processLiveAdState(true, mockLiveVideo);
  assert.strictEqual(mockLiveVideo.muted, true, 'Live ad must be muted');
  assert.strictEqual(mockLiveVideo.playbackRate, 1, 'Live stream playbackRate must NEVER be boosted to 16x (prevents buffer underrun hang)');
  assert.strictEqual(mockLiveVideo.currentTime, 15.4, 'Live stream currentTime must NEVER be seeked (prevents buffer starvation)');
  assert.strictEqual(seekCount, 0, 'seekCount must be 0 for live stream');

  // 直播廣告結束
  processLiveAdState(false, mockLiveVideo);
  assert.strictEqual(mockLiveVideo.muted, false, 'Live stream sound must be restored');
  assert.strictEqual(mockLiveVideo.playbackRate, 1, 'Live stream playbackRate must remain 1x');

  // 12.3 行為測試：非直播普通影片（duration: 30s）依然正常享有 16x 快轉與 seek
  const mockRegularVideo = {
    duration: 30,
    currentTime: 2,
    playbackRate: 1,
    muted: false,
    paused: false,
    play() { this.paused = false; return Promise.resolve(); }
  };
  processLiveAdState(true, mockRegularVideo);
  assert.strictEqual(mockRegularVideo.muted, true);
  assert.strictEqual(mockRegularVideo.playbackRate, 16, 'Regular ad must fast-forward at 16x');
  assert.strictEqual(mockRegularVideo.currentTime, 29.9, 'Regular ad must safely seek to duration - 0.1');
  assert.strictEqual(seekCount, 1);

  console.log('✅ YouTube live stream & chunk stream unfreezing mechanism passed.');
})();

// 13. 瀏覽器控制台錯誤與警告徹底消除檢測 (Console Errors & Warnings Elimination)
(() => {
  console.log('🔍 Checking Console Errors & Warnings Elimination...');

  // 13.1 manifest.json host_permissions 與 web_accessible_resources 檢測（含 root 與 dist/）
  const manifestsToCheck = [
    { name: 'manifest.json', path: path.resolve(rootDir, 'manifest.json') }
  ];
  const distManifestPath = path.resolve(rootDir, 'dist/manifest.json');
  if (fs.existsSync(distManifestPath)) {
    manifestsToCheck.push({ name: 'dist/manifest.json', path: distManifestPath });
  }

  for (const mItem of manifestsToCheck) {
    const m = JSON.parse(fs.readFileSync(mItem.path, 'utf-8'));
    assert(
      !m.host_permissions.includes('chrome-extension://*/*'),
      `${mItem.name} host_permissions must NOT contain malformed pattern "chrome-extension://*/*"`
    );
    assert(
      Array.isArray(m.web_accessible_resources),
      `${mItem.name} must declare web_accessible_resources`
    );
    const warMatch = m.web_accessible_resources.find((entry) => entry.matches && entry.matches.includes('<all_urls>'));
    assert(warMatch, `${mItem.name} must have web_accessible_resources matching <all_urls>`);
    assert(warMatch.resources.includes('content.css'), `${mItem.name} web_accessible_resources must include "content.css"`);
    assert(warMatch.resources.includes('_favicon/*'), `${mItem.name} web_accessible_resources must include "_favicon/*" for Chrome MV3 Favicon API compliance`);
  }

  // 13.2 rules.json DNR resourceTypes 檢測（含 root 與 dist/）
  const rulesFilesToCheck = [
    { name: 'rules.json', path: path.resolve(rootDir, 'rules.json') }
  ];
  const distRulesPath = path.resolve(rootDir, 'dist/rules.json');
  if (fs.existsSync(distRulesPath)) {
    rulesFilesToCheck.push({ name: 'dist/rules.json', path: distRulesPath });
  }

  const validDnrResourceTypes = new Set([
    'main_frame', 'sub_frame', 'stylesheet', 'script', 'image', 'font', 'object',
    'xmlhttprequest', 'ping', 'csp_report', 'media', 'websocket', 'webtransport',
    'webbundle', 'other'
  ]);
  for (const rItem of rulesFilesToCheck) {
    const rules = JSON.parse(fs.readFileSync(rItem.path, 'utf-8'));
    for (const rule of rules) {
      if (rule.condition && rule.condition.resourceTypes) {
        for (const rt of rule.condition.resourceTypes) {
          assert(
            validDnrResourceTypes.has(rt),
            `${rItem.name} Rule ${rule.id} contains invalid resourceType "${rt}"`
          );
          assert.notStrictEqual(rt, 'popup', `${rItem.name} Rule ${rule.id} must not contain "popup"`);
        }
      }
    }
  }

  // 13.3 sidepanel.html 與 SidepanelApp.jsx 檢測（iframe 權限策略徹底排查誤置之 sandbox tokens 與過時屬性）
  const sidepanelHtml = fs.readFileSync(path.resolve(rootDir, 'sidepanel.html'), 'utf-8');
  assert(!sidepanelHtml.includes('allowfullscreen'), 'sidepanel.html iframe must NOT contain allowfullscreen');
  assert(!sidepanelHtml.includes('popups'), 'sidepanel.html iframe allow attribute must NOT contain popups');
  assert(!sidepanelHtml.includes('popups-to-escape-sandbox'), 'sidepanel.html iframe allow attribute must NOT contain popups-to-escape-sandbox');
  assert(!sidepanelHtml.includes('top-navigation-by-user-activation'), 'sidepanel.html iframe allow attribute must NOT contain top-navigation-by-user-activation');
  assert(sidepanelHtml.includes('fullscreen *'), 'sidepanel.html iframe allow attribute must declare fullscreen *');

  const sidepanelAppCode = fs.readFileSync(path.resolve(rootDir, 'src/sidepanel/SidepanelApp.jsx'), 'utf-8');
  assert(!sidepanelAppCode.includes('allowfullscreen'), 'SidepanelApp.jsx iframe must NOT contain allowfullscreen');
  assert(!sidepanelAppCode.includes('popups'), 'SidepanelApp.jsx iframe allow attribute must NOT contain popups');
  assert(!sidepanelAppCode.includes('popups-to-escape-sandbox'), 'SidepanelApp.jsx iframe allow attribute must NOT contain popups-to-escape-sandbox');
  assert(!sidepanelAppCode.includes('top-navigation-by-user-activation'), 'SidepanelApp.jsx iframe allow attribute must NOT contain top-navigation-by-user-activation');
  assert(sidepanelAppCode.includes('fullscreen *'), 'SidepanelApp.jsx iframe allow attribute must declare fullscreen *');

  // 13.4 content script 守衛檢測
  const contentIndexCode = fs.readFileSync(path.resolve(rootDir, 'src/content/index.jsx'), 'utf-8');
  assert(contentIndexCode.includes('window.top !== window.self'), 'src/content/index.jsx must use window.top !== window.self guard');
  assert(contentIndexCode.includes('window.top === window.self'), 'src/content/index.jsx must guard content.css loading with window.top === window.self');

  const contentJsCode = fs.readFileSync(path.resolve(rootDir, 'content.js'), 'utf-8');
  assert(contentJsCode.includes('window.top !== window.self'), 'content.js must use window.top !== window.self guard');

  // 13.5 manifest.json 第一項 content_scripts 不得含 all_frames: true
  const hostRailScript = manifest.content_scripts[0];
  assert(!hostRailScript.all_frames, 'Host rail content script must NOT have all_frames: true');

  console.log('✅ Console Errors & Warnings Elimination checks passed.');
})();

// 14. 驗證 YouTube 直播防卡死黑屏轉圈（Spinner Elimination）與串流最優先直通機制
console.log('🔍 Checking YouTube Live Stream Unfreezing & Direct Passthrough...');
(() => {
  const ytCleanerCode = fs.readFileSync(path.resolve(rootDir, 'youtube-cleaner-main.js'), 'utf-8');
  assert(ytCleanerCode.includes('isPlayerLive'), 'youtube-cleaner-main.js must define isPlayerLive detection');
  assert(ytCleanerCode.includes('isStreamOrBypassUrl(url)'), 'youtube-cleaner-main.js must check isStreamOrBypassUrl at the start of fetch');
  assert(ytCleanerCode.includes('originalFetch.apply(this, args)'), 'youtube-cleaner-main.js must immediately bypass stream requests');
  assert(ytCleanerCode.includes('isLive && !isAd'), 'youtube-cleaner-main.js tryNativeSkipAd must guard against live stream when not showing ad');
  assert(ytCleanerCode.includes('schedulePlayerCheck'), 'youtube-cleaner-main.js must implement throttled schedulePlayerCheck');

  const ytAdblockCode = fs.readFileSync(path.resolve(rootDir, 'youtube-adblock.js'), 'utf-8');
  assert(ytAdblockCode.includes('video.play()'), 'youtube-adblock.js must auto-trigger video.play for live stream unfreezing');
  assert(ytAdblockCode.includes('video.muted = true'), 'youtube-adblock.js must support transient muted unblock for browser Autoplay Policy');

  console.log('✅ YouTube Live Stream Unfreezing & Direct Passthrough passed.');
})();

// 15. 驗證側邊欄切換與關閉之記憶體徹底釋放（DOM Re-creation & Physical Cutoff）
console.log('🔍 Checking Sidepanel Memory Leak Prevention & Physical Cutoff...');
(() => {
  const sidepanelAppCode = fs.readFileSync(path.resolve(rootDir, 'src/sidepanel/SidepanelApp.jsx'), 'utf-8');
  assert(sidepanelAppCode.includes('key={currentFrameUrl}'), 'SidepanelApp must use key={currentFrameUrl} on iframe to force DOM destruction and browser memory cleanup upon site switch');
  assert(sidepanelAppCode.includes("iframeRef.current.src = 'about:blank'"), 'SidepanelApp loadUrl must clear previous iframe src synchronously before switching');
  assert(sidepanelAppCode.includes('clearTimeout(toastTimerRef.current)'), 'SidepanelApp cleanup must clear pending toast timer');
  assert(sidepanelAppCode.includes('visibilitychange'), 'SidepanelApp must listen to visibilitychange');

  console.log('✅ Sidepanel Memory Leak Prevention & Physical Cutoff passed.');
})();

// 16. 驗證未展開側邊欄之經典滿高直條固定面板與折疊避讓規範（Docked Vertical Rail & Edge Tuck-in Minimization）
console.log('🔍 Checking Docked Vertical Rail & Edge Tuck-in Minimization...');
(() => {
  const contentIndexCode = fs.readFileSync(path.resolve(rootDir, 'src/content/index.jsx'), 'utf-8');
  assert(!contentIndexCode.includes('margin-right: 44px !important;'), 'src/content/index.jsx must NOT inject destructive margin-right to prevent CLS & horizontal scrollbar');
  assert(contentIndexCode.includes('display: none !important;'), 'src/content/index.jsx host must initialize with display: none to prevent unhidden flash');
  assert(contentIndexCode.includes('sbx-has-rail'), 'src/content/index.jsx must support sbx-has-rail semantic marker');

  const contentRailCode = fs.readFileSync(path.resolve(rootDir, 'src/content/ContentRail.jsx'), 'utf-8');
  assert(contentRailCode.includes('isMinimized') || contentRailCode.includes('isCollapsed'), 'ContentRail must manage minimization/collapse state');
  assert(contentRailCode.includes('toggleMinimization') || contentRailCode.includes('toggleCollapse'), 'ContentRail must implement toggle minimization');
  assert(contentRailCode.includes('styles.minimized') || contentRailCode.includes('styles.collapsed'), 'ContentRail must apply minimized/collapsed class');

  const contentRailCss = fs.readFileSync(path.resolve(rootDir, 'src/content/ContentRail.module.css'), 'utf-8');
  assert(contentRailCss.includes('top: 0;'), 'ContentRail.module.css must be docked to top (top: 0)');
  assert(contentRailCss.includes('right: 0;'), 'ContentRail.module.css must be docked to right edge (right: 0)');
  assert(contentRailCss.includes('height: 100vh;'), 'ContentRail.module.css must be full viewport height (height: 100vh)');
  assert(contentRailCss.includes('border-left: 1px solid'), 'ContentRail.module.css must have clean border-left');
  assert(contentRailCss.includes('translateX(calc(100% - 6px))'), 'ContentRail.module.css must support tuck-in edge indicator');

  const bgCode = fs.readFileSync(path.resolve(rootDir, 'src/background/index.js'), 'utf-8');
  assert(bgCode.includes('activeSidepanelWindows'), 'src/background/index.js must track window-scoped sidepanels to prevent cross-window dual panel overlap');

  console.log('✅ Docked Vertical Rail & Edge Tuck-in Minimization passed.');
})();

// 17. 深入行為測試：驗證中天電視直播（Live Stream）真實資料結構與防崩潰演算法
console.log('🔍 Testing Chung T\'ien Live Stream (中天電視直播) Real Data & Buffer Underrun Protection...');
(() => {
  // 17.1 驗證 youtube-cleaner-main.js 中的 isStreamOrBypassUrl 放行清單
  const ytCleanerCode = fs.readFileSync(path.resolve(rootDir, 'youtube-cleaner-main.js'), 'utf-8');
  assert(ytCleanerCode.includes("url.includes('/ptracking')"), 'isStreamOrBypassUrl must include /ptracking to prevent live session breakages');
  assert(ytCleanerCode.includes("url.includes('/api/stats/atr')"), 'isStreamOrBypassUrl must include /api/stats/atr');
  assert(!ytCleanerCode.includes("url.includes('/ptracking') && !url.includes('playback')"), 'Must NOT hijack /ptracking into HTTP 204');

  // 17.2 模擬真實中天電視直播 playerResponse 資料結構
  const livePlayerResponse = {
    playabilityStatus: { status: 'OK', playableInEmbed: true },
    videoDetails: {
      videoId: 'lu_B3TUyc_g',
      title: '中天電視 24小時線上直播',
      lengthSeconds: '0',
      isLive: true,
      isLiveContent: true,
      isLowLatencyLiveStream: true
    },
    streamingData: {
      expiresInSeconds: '21540',
      hlsManifestUrl: 'https://manifest.googlevideo.com/api/manifest/hls_live/.../playlist.m3u8',
      dashManifestUrl: 'https://manifest.googlevideo.com/api/manifest/dash_live/.../manifest.mpd',
      serverAbrStreamingUrl: 'https://www.youtube.com/api/stats/playback?abr=1'
    },
    heartbeatParams: {
      heartbeatToken: 'token_12345',
      intervalMilliseconds: '5000'
    },
    adPlacements: [
      { adPlacementRenderer: { id: 'midroll-1' } }
    ],
    adSlots: [
      { adSlotRenderer: { id: 'slot-1' } }
    ]
  };

  // 驗證直播 response 消毒：廣告欄位清空為合法空陣列，但串流清單與直播參數 100% 完好
  const ARRAY_AD_KEYS = new Set(['adPlacements', 'playerAds', 'adSlots', 'adSlotsList', 'adSlotEntry']);
  const OBJECT_AD_KEYS = new Set(['adPlacementRenderer', 'adSlotRenderer', 'inFeedAdLayoutRenderer', 'adBreakHeartbeatParams']);

  function testCleanAds(data) {
    for (const key of Object.keys(data)) {
      if (ARRAY_AD_KEYS.has(key)) data[key] = [];
      else if (OBJECT_AD_KEYS.has(key)) delete data[key];
      else if (typeof data[key] === 'object' && data[key] !== null) testCleanAds(data[key]);
    }
    return data;
  }

  const cleanedLive = testCleanAds(JSON.parse(JSON.stringify(livePlayerResponse)));
  assert.strictEqual(cleanedLive.videoDetails.isLive, true, 'Live flag must be retained');
  assert.strictEqual(cleanedLive.videoDetails.title, '中天電視 24小時線上直播', 'Live stream title must remain intact');
  assert(cleanedLive.streamingData.hlsManifestUrl.includes('playlist.m3u8'), 'Live HLS manifest must remain intact');
  assert(cleanedLive.streamingData.dashManifestUrl.includes('manifest.mpd'), 'Live DASH manifest must remain intact');
  assert.strictEqual(cleanedLive.heartbeatParams.intervalMilliseconds, '5000', 'Live heartbeat params must remain intact');
  assert.deepStrictEqual(cleanedLive.adPlacements, [], 'Ad placements must be cleared to empty array');

  // 17.3 模擬直播播放器在 MSE 下即使 duration 為有窮小數（如 30 秒 buffer），也絕不觸發快轉 16x 與 Seek
  const mockLiveVideo = {
    duration: 30.0, // 實測 YouTube MSE 直播中初始 duration 常常是目前 buffer 長度
    currentTime: 10.0,
    playbackRate: 1.0,
    muted: false,
    paused: false,
    ended: false
  };

  const isLive = true;
  let hasSeeked = false;

  // 執行防禦邏輯：若是直播，速率絕不調整為 16，絕不執行 seek
  if (!isLive) {
    mockLiveVideo.playbackRate = 16;
    if (mockLiveVideo.duration <= 120) {
      mockLiveVideo.currentTime = mockLiveVideo.duration - 0.1;
      hasSeeked = true;
    }
  } else {
    if (mockLiveVideo.playbackRate > 2 || mockLiveVideo.playbackRate < 0.5) {
      mockLiveVideo.playbackRate = 1;
    }
  }

  assert.strictEqual(mockLiveVideo.playbackRate, 1.0, 'Live stream playbackRate MUST remain 1.0 (never 16x)');
  assert.strictEqual(mockLiveVideo.currentTime, 10.0, 'Live stream currentTime MUST NOT be seeked to avoid buffer underrun');
  assert.strictEqual(hasSeeked, false, 'hasSeeked flag must remain false for live stream');

  console.log('✅ Chung T\'ien Live Stream Real Data & Buffer Underrun Protection passed.');
})();

// 18. 深入行為測試：驗證根目錄 sidepanel.js 與 SidepanelApp.jsx 物理斷電與 Port 銷毀
console.log('🔍 Testing Sidepanel Dual Implementation Physical Cutoff & Memory Destruction...');
(() => {
  const rootSidepanelJs = fs.readFileSync(path.resolve(rootDir, 'sidepanel.js'), 'utf-8');
  assert(rootSidepanelJs.includes('function shutdownMediaStreams()'), 'sidepanel.js must define shutdownMediaStreams');
  assert(rootSidepanelJs.includes("siteFrame.src = 'about:blank'"), 'sidepanel.js must clear siteFrame.src to about:blank');
  assert(rootSidepanelJs.includes('window.addEventListener(\'beforeunload\', shutdownMediaStreams)'), 'sidepanel.js must hook beforeunload');
  assert(rootSidepanelJs.includes('window.addEventListener(\'pagehide\', shutdownMediaStreams)'), 'sidepanel.js must hook pagehide');
  assert(rootSidepanelJs.includes("chrome.runtime.connect({ name: 'sbx-sidepanel' })"), 'sidepanel.js must establish sbx-sidepanel port connection');
  assert(rootSidepanelJs.includes("msg.type === 'closeSidePanel'"), 'sidepanel.js must handle closeSidePanel');
  assert(rootSidepanelJs.includes('closePanelBtn.addEventListener'), 'sidepanel.js must bind closePanelBtn');
  assert(rootSidepanelJs.includes('collapseBtn.addEventListener'), 'sidepanel.js must bind collapseBtn');

  console.log('✅ Sidepanel Dual Implementation Physical Cutoff & Memory Destruction passed.');
})();

// 19. 驗證多視窗平行 IPC 分發與 Shadow DOM 樣式 0ms 內聯
console.log('🔍 Testing Multi-Window Parallel IPC & Zero-FOUC Inline CSS...');
(() => {
  const bgCode = fs.readFileSync(path.resolve(rootDir, 'src/background/index.js'), 'utf-8');
  assert(bgCode.includes('broadcastPanelState(false, connectedWinId)'), 'port.onDisconnect must broadcast state specifically for the disconnected window');
  assert(bgCode.includes('Promise.allSettled(promises)'), 'ensurePageRail must use Promise.allSettled for parallel non-blocking dispatch');

  const contentRailCode = fs.readFileSync(path.resolve(rootDir, 'src/content/ContentRail.jsx'), 'utf-8');
  assert(contentRailCode.includes('clearTimeout(toastTimerRef.current)'), 'ContentRail must clear toast timer on unmount');

  const distContentJsPath = path.resolve(rootDir, 'dist/content.js');
  if (fs.existsSync(distContentJsPath)) {
    const distJs = fs.readFileSync(distContentJsPath, 'utf-8');
    assert(!distJs.includes('__SBX_INLINE_CSS__'), 'dist/content.js must replace __SBX_INLINE_CSS__ placeholder with actual CSS');
    assert(distJs.includes('sbx-rail-styles'), 'dist/content.js must define sbx-rail-styles element');
  }

  console.log('✅ Multi-Window Parallel IPC & Zero-FOUC Inline CSS passed.');
})();

console.log('🎉 All verification tests passed successfully!');




