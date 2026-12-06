import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';

function formatTime(value) {
  return value ? new Date(value).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' }) : '';
}

export default function NotificationBell({ summary, linkTo }) {
  const [open, setOpen] = useState(false);
  const [permission, setPermission] = useState(
    typeof Notification !== 'undefined' ? Notification.permission : 'unsupported'
  );
  const ref = useRef(null);

  useEffect(() => {
    const onClick = (event) => {
      if (ref.current && !ref.current.contains(event.target)) setOpen(false);
    };
    document.addEventListener('mousedown', onClick);
    return () => document.removeEventListener('mousedown', onClick);
  }, []);

  const enableDesktopAlerts = async () => {
    if (typeof Notification === 'undefined') return;
    setPermission(await Notification.requestPermission());
  };

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label={`Notifications (${summary.count})`}
        className="relative rounded-xl border border-brand-200 bg-white px-3 py-2 text-sm font-semibold text-brand-700 transition hover:bg-brand-50"
      >
        🔔
        {summary.count > 0 ? (
          <span className="absolute -right-1.5 -top-1.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-rose-600 px-1 text-[11px] font-bold text-white">
            {summary.count}
          </span>
        ) : null}
      </button>

      {open ? (
        <div className="absolute right-0 z-50 mt-2 w-72 rounded-2xl border border-brand-100 bg-white p-3 shadow-premium">
          <p className="text-xs font-semibold uppercase tracking-wide text-brand-600">
            {summary.label || 'Notifications'}
          </p>
          {summary.items?.length ? (
            <ul className="mt-2 space-y-2">
              {summary.items.map((item) => (
                <li key={item.id} className="rounded-xl bg-brand-50/70 p-2 text-sm text-brand-900">
                  <p className="font-semibold">#{item.shortId}</p>
                  <p className="text-xs text-stone-600">{item.title}</p>
                  <p className="text-[11px] text-stone-400">{formatTime(item.at)}</p>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-2 text-sm text-stone-500">Nothing new right now.</p>
          )}
          {linkTo ? (
            <Link to={linkTo} onClick={() => setOpen(false)} className="mt-3 block text-sm font-semibold text-brand-700 hover:underline">
              View all →
            </Link>
          ) : null}
          {permission === 'default' ? (
            <button type="button" onClick={enableDesktopAlerts} className="mt-3 text-xs font-semibold text-brand-600 underline">
              Enable desktop alerts
            </button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
