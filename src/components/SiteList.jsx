import { useState, useRef } from 'preact/hooks';
import styles from './SiteList.module.css';
import { DEFAULT_FAVICON } from '../shared/constants.js';
import { resolveFaviconSrc } from '../shared/favicon.js';

export function SiteList({ sites = [], activeSiteId, onSelectSite, onRemoveSite, onReorderSites }) {
  const [dragId, setDragId] = useState(null);
  const [dropTarget, setDropTarget] = useState({ id: null, after: false });
  const failedFaviconMap = useRef(new Set());

  const handleDragStart = (e, siteId) => {
    setDragId(siteId);
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', siteId);
  };

  const handleDragEnd = () => {
    setDragId(null);
    setDropTarget({ id: null, after: false });
  };

  const handleDragOver = (e, siteId) => {
    e.preventDefault();
    if (!dragId || dragId === siteId) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const after = e.clientY > rect.top + rect.height / 2;
    setDropTarget({ id: siteId, after });
  };

  const handleDragLeave = (e, siteId) => {
    if (dropTarget.id === siteId) {
      setDropTarget({ id: null, after: false });
    }
  };

  const handleDrop = (e, targetSiteId) => {
    e.preventDefault();
    if (!dragId || dragId === targetSiteId) {
      handleDragEnd();
      return;
    }

    const rect = e.currentTarget.getBoundingClientRect();
    const after = e.clientY > rect.top + rect.height / 2;

    const list = [...sites];
    const fromIndex = list.findIndex((s) => s.id === dragId);
    if (fromIndex < 0) {
      handleDragEnd();
      return;
    }

    const [item] = list.splice(fromIndex, 1);
    let toIndex = list.findIndex((s) => s.id === targetSiteId);
    if (toIndex < 0) {
      list.push(item);
    } else {
      if (after) toIndex += 1;
      list.splice(toIndex, 0, item);
    }

    handleDragEnd();
    if (onReorderSites) onReorderSites(list);
  };

  const handleContainerDrop = (e) => {
    e.preventDefault();
    if (!dragId || e.target.closest(`.${styles.siteBtn}`)) return;
    const list = [...sites];
    const fromIndex = list.findIndex((s) => s.id === dragId);
    if (fromIndex >= 0) {
      const [item] = list.splice(fromIndex, 1);
      list.push(item);
      if (onReorderSites) onReorderSites(list);
    }
    handleDragEnd();
  };

  return (
    <div
      className={styles.siteList}
      onDragOver={(e) => e.preventDefault()}
      onDrop={handleContainerDrop}
      role="list"
      aria-label="網站側邊欄清單"
    >
      {sites.map((site) => {
        const isDragging = dragId === site.id;
        const isDropBefore = dropTarget.id === site.id && !dropTarget.after;
        const isDropAfter = dropTarget.id === site.id && dropTarget.after;
        const isActive = activeSiteId === site.id;

        const faviconSrc = failedFaviconMap.current.has(site.id)
          ? resolveFaviconSrc(site)
          : (site.favicon || resolveFaviconSrc(site));

        return (
          <button
            key={site.id}
            type="button"
            className={`${styles.siteBtn} ${isActive ? styles.active : ''} ${isDragging ? styles.dragging : ''} ${isDropBefore ? styles.dropBefore : ''} ${isDropAfter ? styles.dropAfter : ''}`}
            title={`${site.name}\n${site.url || ''}\n(右鍵或按 Delete 鍵刪除，拖曳排序)`}
            aria-label={`${site.name}（點擊開啟，右鍵或按 Delete 鍵刪除）`}
            draggable
            onClick={() => onSelectSite && onSelectSite(site)}
            onContextMenu={(e) => {
              e.preventDefault();
              if (onRemoveSite) onRemoveSite(site.id);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Delete' || e.key === 'Backspace') {
                e.preventDefault();
                if (onRemoveSite) onRemoveSite(site.id);
              }
            }}
            onDragStart={(e) => handleDragStart(e, site.id)}
            onDragEnd={handleDragEnd}
            onDragOver={(e) => handleDragOver(e, site.id)}
            onDragLeave={(e) => handleDragLeave(e, site.id)}
            onDrop={(e) => handleDrop(e, site.id)}
            role="listitem"
          >
            <img
              className={styles.favicon}
              src={faviconSrc}
              alt=""
              loading="lazy"
              decoding="async"
              onError={(e) => {
                if (!failedFaviconMap.current.has(site.id)) {
                  failedFaviconMap.current.add(site.id);
                  e.currentTarget.src = resolveFaviconSrc(site);
                } else {
                  e.currentTarget.src = DEFAULT_FAVICON;
                }
              }}
            />
          </button>
        );
      })}
    </div>
  );
}
