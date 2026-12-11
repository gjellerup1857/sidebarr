import { DEFAULT_FAVICON } from './constants.js';

const faviconCache = new Map();

export function resolveFaviconSrc(site) {
  if (!site || !site.url) return DEFAULT_FAVICON;
  if (faviconCache.has(site.url)) {
    return faviconCache.get(site.url);
  }

  let src = DEFAULT_FAVICON;
  try {
    if (site.favicon && typeof site.favicon === 'string' && site.favicon.trim()) {
      src = site.favicon;
    } else if (site.url) {
      const u = new URL(site.url);
      if (u.protocol === 'http:' || u.protocol === 'https:') {
        const extId = (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.id) ? chrome.runtime.id : '';
        if (extId) {
          src = `chrome-extension://${extId}/_favicon/?pageUrl=${encodeURIComponent(site.url)}&size=32`;
        } else {
          src = `https://www.google.com/s2/favicons?domain=${encodeURIComponent(u.hostname)}&sz=32`;
        }
      }
    }
  } catch (e) {
    src = DEFAULT_FAVICON;
  }

  faviconCache.set(site.url, src);
  return src;
}
