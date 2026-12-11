export function parseColor(color) {
  if (!color) return [242, 243, 245];
  const str = String(color).trim();
  if (str.startsWith('#')) {
    let hex = str.slice(1);
    if (hex.length === 3) {
      hex = hex.split('').map((c) => c + c).join('');
    }
    if (hex.length >= 6) {
      const num = parseInt(hex.slice(0, 6), 16);
      return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
    }
  }
  const match = str.match(/\d+/g);
  if (match && match.length >= 3) {
    return match.slice(0, 3).map(Number);
  }
  return [242, 243, 245];
}

export function luminance(color) {
  const [r, g, b] = parseColor(color);
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255;
}

export function mix(bg, other, amount) {
  return `color-mix(in srgb, ${bg} ${Math.round((1 - amount) * 100)}%, ${other})`;
}

export async function getBrowserThemeColor() {
  try {
    if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.sendMessage) {
      const res = await chrome.runtime.sendMessage({ type: 'getThemeColor' });
      if (res && typeof res === 'string') return res;
    }
  } catch (e) {}
  return null;
}

export function computeThemeVarsSync({ theme = 'auto', customColor = '#f2f3f5', customTextColor = '', browserColor = null }) {
  let bg = '#f2f3f5';
  if (theme === 'light') {
    bg = '#f2f3f5';
  } else if (theme === 'dark') {
    bg = '#202124';
  } else if (theme === 'custom') {
    bg = customColor || '#f2f3f5';
  } else {
    if (browserColor) {
      bg = browserColor;
    } else {
      const isDark = typeof window !== 'undefined' && window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
      bg = isDark ? '#202124' : '#f2f3f5';
    }
  }

  const isDarkBg = luminance(bg) < 0.5;
  const autoText = isDarkBg ? '#ffffff' : '#5f6368';
  const isValidTextHex = customTextColor && /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(customTextColor);
  const text = isValidTextHex ? customTextColor : autoText;

  return {
    bg,
    text,
    isDarkBg,
    styleVars: {
      '--sb-bg': bg,
      '--sb-text': text,
      '--sb-icon': text,
      '--sb-accent': text,
      '--sb-hover': mix(bg, isDarkBg ? '#ffffff' : '#000000', isDarkBg ? 0.10 : 0.08),
      '--sb-border': mix(bg, isDarkBg ? '#ffffff' : '#000000', 0.28)
    }
  };
}

export async function computeThemeVars({ theme = 'auto', customColor = '#f2f3f5', customTextColor = '' }) {
  let browserColor = null;
  if (theme === 'auto') {
    browserColor = await getBrowserThemeColor();
  }
  return computeThemeVarsSync({ theme, customColor, customTextColor, browserColor });
}
