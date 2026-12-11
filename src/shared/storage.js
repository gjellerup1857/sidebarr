export const toSites = (v) =>
  Array.isArray(v) ? v.filter((s) => s && typeof s === 'object' && s.id) : [];

export async function getSettings() {
  const defaults = {
    sites: [],
    activeSiteId: null,
    theme: 'auto',
    customColor: '#f2f3f5',
    customTextColor: '',
    shortcut: '',
    panelOpen: false
  };

  if (typeof chrome === 'undefined' || !chrome.storage || !chrome.storage.local) {
    return defaults;
  }

  try {
    const res = await chrome.storage.local.get([
      'sites',
      'activeSiteId',
      'theme',
      'customColor',
      'customTextColor',
      'shortcut',
      'panelOpen'
    ]);
    return {
      sites: toSites(res.sites),
      activeSiteId: res.activeSiteId || null,
      theme: res.theme || 'auto',
      customColor: res.customColor || '#f2f3f5',
      customTextColor: res.customTextColor || '',
      shortcut: res.shortcut || '',
      panelOpen: !!res.panelOpen
    };
  } catch (e) {
    console.error('[Sidebarr] getSettings error:', e);
    return defaults;
  }
}

export async function setSettings(partial) {
  if (typeof chrome === 'undefined' || !chrome.storage || !chrome.storage.local) return;
  try {
    await chrome.storage.local.set(partial);
  } catch (e) {
    console.error('[Sidebarr] setSettings error:', e);
  }
}

export function subscribeStorage(callback) {
  if (typeof chrome === 'undefined' || !chrome.storage || !chrome.storage.onChanged) {
    return () => {};
  }

  const listener = (changes, area) => {
    if (area !== 'local') return;
    const diff = {};
    for (const [key, value] of Object.entries(changes)) {
      diff[key] = value.newValue;
    }
    callback(diff);
  };

  chrome.storage.onChanged.addListener(listener);
  return () => chrome.storage.onChanged.removeListener(listener);
}
