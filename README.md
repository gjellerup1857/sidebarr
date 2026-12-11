# Sidebarr — Browser Sidebar Tool

> **Version**: `2026.0.49` · **Manifest V3** · **Preact + Preact Signals + Vite + Shadow DOM + CSS Modules** · **License**: [MIT](LICENSE)

Sidebarr is a Manifest V3 Chromium side panel extension (Brave, Chrome, Edge) built with Preact, Preact Signals, Vite, Shadow DOM, and CSS Modules that docks a classic 44px solid vertical rail along the right edge of every webpage with one-click 6px edge tuck-in and GPU-composited retraction. It uses Declarative Net Request rules to embed websites like Google, ChatGPT, Gemini, Claude, Perplexity, DeepSeek, Grok, and YouTube inside the native Chrome Side Panel—complete with multi-window state isolation, zero-leak `about:blank` close teardown, AI clipboard/OAuth patches, YouTube dual-world ad cleaning with quadruple live-stream protection, and 100% local `chrome.storage.local` privacy.

Sidebarr 是一款專為 Chromium 瀏覽器（Brave / Chrome / Edge）打造的 Manifest V3 側邊欄擴充功能，採用 Preact + Preact Signals + Vite + Shadow DOM + CSS Modules 建構，提供經典 44px 貼右實心常駐面板列、一鍵 6px 貼邊折疊避讓與 GPU 合成層零卡頓收回體驗。透過 Declarative Net Request 靜態／動態規則，可在瀏覽器原生 Side Panel 無縫嵌入 Google、ChatGPT、Gemini、Claude、Perplexity、DeepSeek、Grok 與 YouTube 等網站，並內建多視窗獨立狀態隔離、關閉側邊欄 `about:blank` 物理斷電釋放記憶體、AI 剪貼簿／DeepSeek Google OAuth 修補、YouTube 雙世界無廣告清理與直播四重防卡死守護，且所有設定純本地存放於 `chrome.storage.local` 零資料上傳。

## Screenshots

### Expanded Side Panel（展開側邊欄）

![Expanded Side Panel](screenshots/screenshot-3.png)

### Docked Right-Edge Rail & Drag-to-Reorder（常駐右側停靠面板列與拖曳排序）

![Docked Right-Edge Rail and Drag-to-Reorder](screenshots/screenshot-5.png)

## Features

- **Classic 44px Docked Rail & 6px Edge Tuck-In**：滿高貼右實心直條面板（`width: 44px; height: 100vh`），隨時可點擊折疊避讓按鈕縮為右緣 `6px` 觸發線；搭配 Shadow DOM 0ms 同步內聯樣式（零 FOUC、零 CSP 告警）與 GPU 合成層（`will-change`、`translate3d`、`contain`），實現零卡頓平滑收合。
- **Multi-Window Independent State Isolation**：背景服務以視窗維度追蹤開啟中的側邊欄（`activeSidepanelWindows`）並採 `Promise.allSettled` 並行廣播，徹底杜絕多視窗環境下雙面板重疊或互相干擾。
- **Zero-Leak Close Teardown (`about:blank`)**：透過 `beforeunload` / `pagehide` 生命週期鉤子在側邊欄關閉或切換時將內嵌 iframe 導向 `about:blank` 執行物理斷電，立即銷毀音訊解碼器與背景媒體串流，杜絕記憶體洩漏與背景靜默加載。
- **DNR Site Embedding (Static + Dynamic Rules)**：以 `declarativeNetRequest` 靜態規則（`rules.json`）與動態規則移除 `X-Frame-Options`、`Content-Security-Policy`、`Permissions-Policy` 等限制標頭，原生支援嵌入 Google、ChatGPT、Gemini、Claude、Perplexity、DeepSeek、Grok、YouTube 及任意自訂網站。
- **AI Clipboard, Layout & DeepSeek OAuth Patches**：
  - `clipboard-patch.js` 修復側邊欄 iframe 內 ChatGPT / Gemini / Claude / Perplexity / DeepSeek / Grok 的複製按鈕失效問題。
  - `deepseek-oauth-fix.js` 與 `webNavigation` 攔截機制將 DeepSeek 的 Google OAuth 登入安全導向新分頁完成授權，避免 iframe 404。
  - `iframe-layout-fix` 與 `sidepanel-overflow-fix` 處理窄版側邊欄中的長程式碼區塊與表格溢出。
- **YouTube Dual-World Ad Cleaner & Quadruple Live Guard**：以 `all_frames: true` 運作的雙世界清理架構（`MAIN` world `youtube-cleaner-main.js` + Isolated world `youtube-adblock.js` + DNR `adblock-rules.json`），覆蓋 YouTube 主分頁與側邊欄內嵌播放器；內建四重直播特徵偵測（`isLive` 標記、URL 關鍵字、DOM 聊天室／直播徽章、`duration === Infinity`）與串流切片放行，徹底防止直播黑屏轉圈卡死，同時支援 YouTube 全螢幕自動隱藏面板列。
- **Productivity & Customization**：一鍵 `+` 加入目前分頁、`<` 快速開啟 Google、拖曳排序、右鍵移除（支援 Toast 復原）、自動／淺色／深色／自訂背景與文字顏色主題，以及預設 `Ctrl/Cmd+Shift+S` 與自訂快捷鍵（內建瀏覽器保留組合衝突檢查）。
- **Privacy-First Local Storage**：100% 純本地 `chrome.storage.local`（與暫存的 `chrome.storage.session`）運作，不收集、不追蹤、不上傳任何使用者資料。

## Installation (Developer Mode)

### Option 1: Build from Source (Recommended for Development)

1. Clone this repository and install dependencies:
   ```bash
   git clone https://github.com/gjellerup1857/sidebarr.git
   cd sidebarr
   npm install
   npm run build
   ```
2. Open your browser's extension management page:
   - Brave: `brave://extensions`
   - Chrome: `chrome://extensions`
   - Edge: `edge://extensions`
3. Enable **Developer mode** in the top-right corner.
4. Click **Load unpacked** and select the generated `dist/` folder.

### Option 2: Load Directly Without Building

1. Download this repository (`Code → Download ZIP`) and extract it.
2. Open your browser's extension management page and enable **Developer mode**.
3. Click **Load unpacked** and select the extracted repository root folder.

## Compatibility

| Browser | Status |
|---|---|
| Brave / Chrome / Edge | ✅ Fully supported |
| Opera / Vivaldi / Arc & other Chromium browsers | ✅ Should work |
| Firefox | ❌ Not supported (relies on Chromium Manifest V3 `chrome.sidePanel` API) |

### Side Panel Lifecycle Compatibility

Sidebarr uses a cross-version-compatible lifecycle design built on a persistent `chrome.runtime.connect` Port (`sbx-sidepanel`) paired with asynchronous `window.close()` retraction and parallel tab state synchronization (with optional `chrome.sidePanel.onOpened` / `onClosed` listener support when available). This delivers smooth, non-blocking closing and reliable rail restoration across Chromium versions without depending on version-gated native close APIs.

## Usage

- **When the side panel is closed**: a solid 44px rail stays docked on the right edge of the viewport — click any site icon to open it in the side panel.
- **Collapse / Tuck-in rail**: click the bottom edge-tuck button on the docked rail to shrink it into a 6px right-edge trigger strip for 100% unobstructed page viewing; click again to expand.
- **Retract the side panel**: click `>` on the side panel rail to smoothly close the side panel while keeping the 44px page rail docked.
- **Quick Google search**: click `<` on the docked rail (or press `Ctrl/Cmd+Shift+S`) to open Google in the side panel.
- **Add / Remove / Reorder sites**: click `+` to add the active tab, right-click an icon to remove it (with quick undo toast), or drag icons to reorder.
- **Themes & Shortcuts**: click the gear icon to switch between Auto / Light / Dark / Custom background & text colors, or record a custom toggle shortcut (conflicting browser-reserved shortcuts are blocked automatically).

## Permissions

| Permission | Purpose |
|---|---|
| `sidePanel` | Open and manage websites inside the browser's native Side Panel |
| `declarativeNetRequest` | Apply static (`rules.json`, `adblock-rules.json`) and dynamic rules to strip `X-Frame-Options` / `CSP` / `Permissions-Policy` headers for embedding and block ad domains on supported sites |
| `storage` | Persist site list, order, theme, and custom shortcuts locally in `chrome.storage.local` (plus ephemeral window state in `chrome.storage.session`) |
| `tabs` | Read the active tab's URL/title when adding a site, open OAuth flows in a new tab, and broadcast rail visibility per window |
| `scripting` | Dynamically inject/restore the docked rail on open tabs and assist clipboard fallback execution |
| `clipboardWrite` | Enable reliable copy actions inside embedded AI web apps (ChatGPT, Gemini, Claude, Perplexity, DeepSeek, Grok) |
| `clipboardRead` | Support clipboard interoperability for embedded AI web apps that verify clipboard permission state |
| `cookies` | Preserve login session continuity across embedded sites such as DeepSeek and Google services |
| `webNavigation` | Detect Google OAuth sub-frame navigations (e.g., DeepSeek Google login) and redirect them cleanly to a regular tab |
| `favicon` | Load crisp, cached site favicons locally via Chromium's `_favicon/` endpoint without third-party icon proxies |

This extension **does not collect, track, or upload any user data**. All configuration and site lists stay strictly on your local device via `chrome.storage.local`.

## Development

### Tech Stack

- **UI & State**: Preact 11 + `@preact/signals`
- **Build Tooling**: Vite 8 (`build.js` orchestrates Sidepanel UI, IIFE Content Script with 0ms inline Shadow DOM CSS, and ESM Background Service Worker)
- **Styling & Isolation**: Shadow DOM + CSS Modules (`*.module.css`)

### Scripts

```bash
npm install      # Install build dependencies
npm run build    # Production build → dist/
npm run dev      # Watch mode build → dist/
npm test         # Run automated verification suite (node test-verify.js)
```

### Project Structure

```text
BraveBar/
├── manifest.json                # Extension manifest (MV3, v2026.0.49)
├── package.json                 # Dependencies & build/test scripts
├── build.js                     # Vite multi-target build pipeline (dist/)
├── test-verify.js               # Automated static & bundle verification suite
├── rules.json                   # Static DNR rules (strip X-Frame-Options / CSP / Permissions-Policy)
├── adblock-rules.json           # Static DNR adblock rules for embedded YouTube
├── src/
│   ├── background/
│   │   └── index.js             # Service worker: Port lifecycle, multi-window state, DNR & OAuth handling
│   ├── content/
│   │   ├── index.jsx            # Shadow DOM host bootstrap & 0ms inline CSS mount
│   │   ├── ContentRail.jsx      # 44px docked rail & 6px edge tuck-in component
│   │   └── ContentRail.module.css
│   ├── sidepanel/
│   │   ├── sidepanel.html       # Side panel entry HTML
│   │   ├── index.jsx            # Side panel mount entry
│   │   ├── SidepanelApp.jsx     # Iframe host, about:blank teardown, smooth close & rail controls
│   │   └── SidepanelApp.module.css
│   ├── components/              # Shared Preact UI components (SiteList, SettingsModal, Toast)
│   └── shared/                  # Shared Signals state, storage, theme, favicon & shortcut utilities
├── clipboard-patch.js           # AI web apps clipboard write fallback patch
├── deepseek-oauth-fix.js        # DeepSeek Google OAuth new-tab redirect patch
├── iframe-layout-fix.js/.css    # Narrow iframe overflow fixes for ChatGPT / Claude / Perplexity
├── sidepanel-overflow-fix.js/.css # Narrow side panel layout fixes for YouTube / Gemini / Google
├── youtube-cleaner-main.js      # MAIN-world YouTube ad cleaner & quadruple live-stream guard
├── youtube-adblock.js/.css      # Isolated-world YouTube ad skipper & DOM overlay cleaner
├── background.js                # Root-loadable vanilla service worker (no-build mode)
├── content.js/.css              # Root-loadable vanilla content rail (no-build mode)
├── sidepanel.html/.js/.css      # Root-loadable vanilla side panel UI (no-build mode)
├── icons/                       # Extension icons (16 / 48 / 128)
└── screenshots/                 # Documentation screenshots (screenshot-3.png, screenshot-5.png)
```

After running `npm run build`, click **Reload** on your browser's extension management page and refresh open tabs to see changes.

---

## Support

如果 Sidebarr 有幫你節省時間，歡迎請作者喝一杯咖啡支持持續維護與開源更新！  
If Sidebarr saves you time, consider buying the author a coffee:

| Channel | Network / Type | Address / Account |
| --- | --- | --- |
| **PayPal** | Email | `rebeccajessica1989@gmail.com` |
| **USDT** | TRC20 | `TGmHUpqyizzhMwMpudJQct7hY89KA9uYqg` |
| **BNB** | BEP20 / BSC | `0x2e527bcd84549e3e1eecbfe612273f8fb1a2ef84` |
| **BTC** | Bitcoin | `1DXG7P7SEvHzK38Aa8E3mhjkkq7tDpPNyg` |
| **ETH** | ERC20 | `0x2e527bcd84549e3e1eecbfe612273f8fb1a2ef84` |

> 轉帳加密貨幣前請再次確認網路類型。Please double-check the transfer network before sending crypto.

---

## 作者與授權 Author & License

- **Author**: [gjellerup1857](https://github.com/gjellerup1857)
- **Email**: [gjellerup1857@gmail.com](mailto:gjellerup1857@gmail.com)
- **LinkedIn**: [linkedin.com/in/gjellerup1857](https://www.linkedin.com/in/gjellerup1857)
- **License**: Released under the [MIT License](./LICENSE).

