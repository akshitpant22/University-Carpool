import React from 'react';

export default function ToastStack({ toasts = [], onDismiss }) {
  if (!toasts.length) return null;

  return (
    <div className="fixed top-20 right-4 z-50 flex flex-col gap-2 max-w-sm w-[calc(100vw-2rem)]">
      {toasts.map((t) => (
        <div
          key={t.id}
          onClick={() => {
            if (t.onClick) {
              t.onClick();
              onDismiss && onDismiss(t.id);
            }
          }}
          className={`bg-surface border border-outline rounded-md p-3.5 shadow-md flex items-start gap-2.5 transition-all duration-surface-enter ease-surface-enter ${
            t.onClick ? 'cursor-pointer hover:border-primary' : ''
          }`}
        >
          <span
            className={`material-symbols-outlined text-[18px] mt-0.5 shrink-0 ${
              t.variant === 'error'
                ? 'text-error'
                : t.variant === 'warning'
                  ? 'text-warning'
                  : 'text-primary'
            }`}
            aria-hidden="true"
          >
            {t.variant === 'error' ? 'error' : t.variant === 'warning' ? 'warning' : 'notifications'}
          </span>
          <div className="flex-1 min-w-0">
            <p className="font-label text-label-md text-on-surface">{t.title}</p>
            {t.body && (
              <p className="font-body text-body-sm text-on-surface-variant mt-0.5 leading-snug">{t.body}</p>
            )}
            {t.onClick && (
              <p className="font-label text-label-sm text-primary mt-1">Click to open →</p>
            )}
          </div>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onDismiss && onDismiss(t.id);
            }}
            aria-label="Dismiss notification"
            className="text-on-surface-muted hover:text-on-surface p-0.5"
          >
            <span className="material-symbols-outlined text-[16px]" aria-hidden="true">close</span>
          </button>
        </div>
      ))}
    </div>
  );
}
