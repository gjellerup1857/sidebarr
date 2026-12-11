import { signal, computed, batch } from '@preact/signals';
import { getSettings, setSettings, subscribeStorage, toSites } from './storage.js';
import { getBrowserThemeColor, computeThemeVarsSync } from './theme.js';

export const sitesSignal = signal([]);
export const activeSiteIdSignal = signal(null);
export const themeSignal = signal('auto');
export const customColorSignal = signal('#f2f3f5');
export const customTextColorSignal = signal('');
export const shortcutSignal = signal('');
export const panelOpenSignal = signal(false);
export const browserThemeColorSignal = signal(null);

export const themeVarsComputed = computed(() => {
  return computeThemeVarsSync({
    theme: themeSignal.value,
    customColor: customColorSignal.value,
    customTextColor: customTextColorSignal.value,
    browserColor: browserThemeColorSignal.value
  });
});

export const themeStylesComputed = computed(() => themeVarsComputed.value.styleVars);

let isInitialized = false;

export function initSharedState() {
  if (isInitialized) return;
  isInitialized = true;

  getSettings().then((s) => {
    batch(() => {
      sitesSignal.value = s.sites;
      activeSiteIdSignal.value = s.activeSiteId;
      themeSignal.value = s.theme;
      customColorSignal.value = s.customColor;
      customTextColorSignal.value = s.customTextColor;
      shortcutSignal.value = s.shortcut;
      panelOpenSignal.value = s.panelOpen;
    });
  });

  getBrowserThemeColor().then((color) => {
    if (color) {
      browserThemeColorSignal.value = color;
    }
  });

  subscribeStorage((diff) => {
    batch(() => {
      if (diff.sites !== undefined) sitesSignal.value = toSites(diff.sites);
      if (diff.activeSiteId !== undefined) activeSiteIdSignal.value = diff.activeSiteId;
      if (diff.theme !== undefined) themeSignal.value = diff.theme;
      if (diff.customColor !== undefined) customColorSignal.value = diff.customColor;
      if (diff.customTextColor !== undefined) customTextColorSignal.value = diff.customTextColor;
      if (diff.shortcut !== undefined) shortcutSignal.value = diff.shortcut;
      if (diff.panelOpen !== undefined) panelOpenSignal.value = !!diff.panelOpen;
    });
  });
}

export async function saveSites(newSites) {
  sitesSignal.value = newSites;
  await setSettings({ sites: newSites });
}

export async function saveActiveSiteId(siteId) {
  activeSiteIdSignal.value = siteId;
  await setSettings({ activeSiteId: siteId });
}

export async function saveTheme(theme) {
  themeSignal.value = theme;
  await setSettings({ theme });
}

export async function saveCustomColor(color) {
  batch(() => {
    customColorSignal.value = color;
    themeSignal.value = 'custom';
  });
  await setSettings({ customColor: color, theme: 'custom' });
}

export async function saveCustomTextColor(textColor) {
  customTextColorSignal.value = textColor;
  await setSettings({ customTextColor: textColor });
}

export async function saveShortcut(shortcut) {
  shortcutSignal.value = shortcut;
  await setSettings({ shortcut });
}

export async function savePanelOpen(panelOpen) {
  panelOpenSignal.value = panelOpen;
  await setSettings({ panelOpen });
}
