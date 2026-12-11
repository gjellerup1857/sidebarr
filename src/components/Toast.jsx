import styles from './Toast.module.css';

export function Toast({ message, visible, action }) {
  if (!message) return null;

  return (
    <div
      className={`${styles.toast} ${visible ? styles.show : ''} ${action ? styles.hasAction : ''}`}
      role="alert"
      aria-live="polite"
    >
      <span className={styles.msgText}>{message}</span>
      {action && (
        <button
          type="button"
          className={styles.actionBtn}
          onClick={(e) => {
            e.stopPropagation();
            if (action.onClick) action.onClick();
          }}
        >
          {action.label || '復原'}
        </button>
      )}
    </div>
  );
}
