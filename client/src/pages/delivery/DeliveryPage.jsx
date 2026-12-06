import { useCallback, useEffect, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import { useNavigate } from 'react-router-dom';
import NotificationBell from '../../components/staff/NotificationBell.jsx';
import useLive from '../../hooks/useLive.js';
import usePermissions from '../../hooks/usePermissions.js';
import useStaffNotifications from '../../hooks/useStaffNotifications.js';
import { clearAdminSession } from '../../services/admin/adminSession.js';
import { acceptDeliveryOffer, cancelDelivery, completeDelivery, listMyDeliveryTasks, listOpenDeliveryOffers, startDelivery } from '../../services/staff/staffApi.js';

function mapsUrl(address) {
  const query = [address?.street, address?.landmark, address?.city, address?.state, address?.pincode]
    .filter(Boolean)
    .join(', ');
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
}

function formatDate(value) {
  return value ? new Date(value).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' }) : '—';
}

function CompleteDeliveryModal({ task, onClose, onDone }) {
  const [otp, setOtp] = useState('');
  const [photo, setPhoto] = useState(null);
  const [preview, setPreview] = useState('');
  const [saving, setSaving] = useState(false);
  const fileRef = useRef(null);

  useEffect(() => {
    if (!photo) {
      setPreview('');
      return undefined;
    }
    const url = URL.createObjectURL(photo);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [photo]);

  const submit = async (event) => {
    event.preventDefault();
    if (!/^\d{6}$/.test(otp)) {
      toast.error('Enter the 6-digit code the customer gave you.');
      return;
    }
    if (!photo) {
      toast.error('Take a photo of the delivered order first.');
      return;
    }

    setSaving(true);
    try {
      await completeDelivery(task._id, { otp, photo });
      toast.success('Order marked as delivered ✔');
      onDone();
    } catch (error) {
      toast.error(error?.response?.data?.message || 'Could not complete delivery.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 sm:items-center sm:p-4" role="dialog" aria-modal="true">
      <form onSubmit={submit} className="max-h-[92dvh] w-full max-w-md space-y-4 overflow-y-auto rounded-t-[24px] bg-white p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] shadow-premium sm:rounded-[24px] sm:p-5">
        <div>
          <h3 className="text-xl font-semibold text-brand-900">Complete delivery</h3>
          <p className="text-sm text-stone-600">
            #{String(task._id).slice(-8).toUpperCase()} · {task.shippingAddress?.fullName}
          </p>
        </div>

        <label className="block space-y-1 text-sm font-medium text-stone-700">
          <span>Customer's 6-digit delivery code</span>
          <input
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
            value={otp}
            onChange={(e) => setOtp(e.target.value.replace(/\D/g, ''))}
            placeholder="······"
            className="h-14 w-full rounded-2xl border border-brand-200 bg-brand-50/60 px-3 text-center text-2xl font-semibold tracking-[0.4em] text-brand-900 outline-none focus:border-brand-500"
          />
        </label>

        <div className="space-y-2">
          <p className="text-sm font-medium text-stone-700">Photo of the delivered order</p>
          {/* capture="environment" opens the rear camera on phones */}
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            capture="environment"
            className="hidden"
            onChange={(e) => setPhoto(e.target.files?.[0] || null)}
          />
          {preview ? (
            <img src={preview} alt="Delivery proof preview" className="h-44 w-full rounded-2xl object-cover" />
          ) : null}
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="min-h-12 w-full rounded-full border border-brand-300 bg-white px-4 py-2.5 text-sm font-semibold text-brand-800 hover:bg-brand-50"
          >
            {photo ? '📷 Retake photo' : '📷 Take photo'}
          </button>
        </div>

        <div className="flex gap-3">
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            className="min-h-12 flex-1 rounded-full border border-stone-200 px-4 py-2.5 text-sm font-semibold text-stone-600 hover:bg-stone-50"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={saving}
            className="min-h-12 flex-1 rounded-full bg-emerald-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-800 disabled:opacity-60"
          >
            {saving ? 'Submitting…' : 'Mark delivered'}
          </button>
        </div>
      </form>
    </div>
  );
}

const NOT_DELIVERED_REASONS = [
  { value: 'customer_unavailable', label: 'Customer not available at the address' },
  { value: 'wrong_address', label: 'Wrong or incomplete address' },
  { value: 'customer_refused', label: 'Customer refused to accept the order' },
  { value: 'unreachable', label: 'Customer not reachable by phone' },
  { value: 'other', label: 'Other (describe below)' }
];

function CancelDeliveryModal({ task, onClose, onDone }) {
  const [reason, setReason] = useState('customer_unavailable');
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);

  const submit = async (event) => {
    event.preventDefault();
    if (reason === 'other' && !note.trim()) {
      toast.error('Please describe the reason.');
      return;
    }
    setSaving(true);
    try {
      await cancelDelivery(task._id, { reason, note: note.trim() });
      toast.success('Marked as not delivered. The store will review it.');
      onDone();
    } catch (error) {
      toast.error(error?.response?.data?.message || 'Could not cancel this delivery.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 sm:items-center sm:p-4" role="dialog" aria-modal="true">
      <form onSubmit={submit} className="max-h-[92dvh] w-full max-w-md space-y-4 overflow-y-auto rounded-t-[24px] bg-white p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] shadow-premium sm:rounded-[24px] sm:p-5">
        <div>
          <h3 className="text-xl font-semibold text-rose-800">Could not deliver</h3>
          <p className="text-sm text-stone-600">
            #{String(task._id).slice(-8).toUpperCase()} · {task.shippingAddress?.fullName}
          </p>
        </div>
        <label className="block space-y-1 text-sm font-medium text-stone-700">
          <span>Reason</span>
          <select
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            className="h-12 w-full rounded-2xl border border-brand-200 bg-white px-3 text-sm"
          >
            {NOT_DELIVERED_REASONS.map((r) => (
              <option key={r.value} value={r.value}>{r.label}</option>
            ))}
          </select>
        </label>
        <label className="block space-y-1 text-sm font-medium text-stone-700">
          <span>Details {reason === 'other' ? '(required)' : '(optional)'}</span>
          <textarea
            value={note}
            onChange={(e) => setNote(e.target.value)}
            maxLength={300}
            rows={3}
            placeholder="e.g. Called 3 times, gate was locked"
            className="w-full rounded-2xl border border-brand-200 px-3 py-2 text-sm"
          />
        </label>
        <p className="rounded-2xl bg-amber-50 px-3 py-2 text-xs text-amber-900">
          This cancels the order. Bring the items back — they go back into stock. The store decides about the customer's refund.
        </p>
        <div className="flex gap-3">
          <button type="button" onClick={onClose} disabled={saving} className="min-h-12 flex-1 rounded-full border border-stone-200 px-4 py-2.5 text-sm font-semibold text-stone-600">
            Back
          </button>
          <button type="submit" disabled={saving} className="min-h-12 flex-1 rounded-full bg-rose-600 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-60">
            {saving ? 'Saving…' : 'Cancel delivery'}
          </button>
        </div>
      </form>
    </div>
  );
}

function OfferCard({ offer, onAccept, busy, now }) {
  const address = offer.shippingAddress || {};
  const left = new Date(offer.dispatchExpiresAt).getTime() - now;
  const mins = Math.max(0, Math.floor(left / 60000));
  const secs = Math.max(0, Math.floor(left / 1000) % 60);
  return (
    <article className="rounded-[20px] border-2 border-amber-300 bg-amber-50/70 p-3.5 shadow-premium sm:p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <p className="font-mono text-sm font-bold tracking-wider text-brand-800">#{String(offer._id).slice(-8).toUpperCase()}</p>
        <span className="rounded-full bg-amber-200 px-2.5 py-1 text-xs font-semibold text-amber-900">
          ⏳ {mins}:{String(secs).padStart(2, '0')} left
        </span>
      </div>
      <p className="mt-2 text-sm font-semibold text-brand-900">{address.fullName}</p>
      <p className="text-sm text-brand-900">{address.city}, {address.state} – {address.pincode}</p>
      <ul className="mt-3 space-y-1 border-t border-amber-200 pt-3 text-sm text-stone-700">
        {offer.items.map((item, index) => (
          <li key={index} className="flex justify-between gap-2">
            <span>{item.name}{item.variantWeight ? ` (${item.variantWeight})` : ''}</span>
            <span className="font-semibold">× {item.quantity}</span>
          </li>
        ))}
      </ul>
      <button
        type="button"
        disabled={busy || left <= 0}
        onClick={() => onAccept(offer)}
        className="mt-4 min-h-12 w-full rounded-full bg-emerald-700 px-4 py-3 text-sm font-semibold text-white hover:bg-emerald-800 disabled:opacity-60"
      >
        {busy ? 'Accepting…' : 'Accept this delivery'}
      </button>
    </article>
  );
}

function TaskCard({ task, onStart, onComplete, onCancel, busy }) {
  const address = task.shippingAddress || {};
  const isOut = task.orderStatus === 'Out for Delivery';
  const isDone = task.orderStatus === 'Delivered';
  const isCancelled = task.orderStatus === 'Cancelled';

  return (
    <article className="rounded-[20px] border border-brand-100 bg-white p-3.5 shadow-premium sm:p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="font-mono text-sm font-bold tracking-wider text-brand-800">
            #{String(task._id).slice(-8).toUpperCase()}
          </p>
          <p className="text-xs text-stone-500">Assigned {formatDate(task.assignedAt)}</p>
        </div>
        <span
          className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
            isCancelled ? 'bg-rose-100 text-rose-700' : isDone ? 'bg-green-100 text-green-700' : isOut ? 'bg-orange-100 text-orange-700' : 'bg-amber-100 text-amber-700'
          }`}
        >
          {isCancelled ? 'Not delivered' : isDone ? 'Delivered' : isOut ? 'Out for delivery' : 'Ready to pick up'}
        </span>
      </div>

      <div className="mt-3 min-w-0 space-y-0.5 break-words text-sm text-brand-900">
        <p className="font-semibold">{address.fullName}</p>
        <p>{address.street}{address.landmark ? `, ${address.landmark}` : ''}</p>
        <p>{address.city}, {address.state} – {address.pincode}</p>
        <div className="grid grid-cols-2 gap-2 pt-2 text-sm font-semibold">
          <a href={`tel:${address.phone}`} className="flex min-h-11 items-center justify-center rounded-full border border-brand-200 bg-brand-50 px-2 text-brand-800 active:bg-brand-100">📞 Call</a>
          <a href={mapsUrl(address)} target="_blank" rel="noreferrer" className="flex min-h-11 items-center justify-center rounded-full border border-brand-200 bg-brand-50 px-2 text-brand-800 active:bg-brand-100">📍 Maps</a>
        </div>
      </div>

      <ul className="mt-3 space-y-1 border-t border-brand-100 pt-3 text-sm text-stone-700">
        {task.items.map((item, index) => (
          <li key={index} className="flex justify-between gap-2">
            <span>{item.name}{item.variantWeight ? ` (${item.variantWeight})` : ''}</span>
            <span className="font-semibold">× {item.quantity}</span>
          </li>
        ))}
      </ul>

      {isCancelled ? (
        <p className="mt-3 rounded-2xl bg-rose-50 px-3 py-2 text-xs text-rose-800">
          {task.cancellation?.reason || 'Cancelled'}
          {task.cancellation?.note ? ` — ${task.cancellation.note}` : ''}
        </p>
      ) : null}

      {!isDone && !isCancelled ? (
        <div className="mt-4 space-y-2">
          {isOut ? (
            <button
              type="button"
              onClick={() => onComplete(task)}
              className="min-h-12 w-full rounded-full bg-emerald-700 px-4 py-3 text-sm font-semibold text-white hover:bg-emerald-800"
            >
              Complete delivery (code + photo)
            </button>
          ) : (
            <button
              type="button"
              disabled={busy}
              onClick={() => onStart(task)}
              className="min-h-12 w-full rounded-full bg-brand-800 px-4 py-3 text-sm font-semibold text-white hover:bg-brand-900 disabled:opacity-60"
            >
              {busy ? 'Starting…' : 'Picked up — start delivery'}
            </button>
          )}
          <button
            type="button"
            onClick={() => onCancel(task)}
            className="min-h-11 w-full rounded-full border border-rose-200 bg-white px-4 py-2.5 text-sm font-semibold text-rose-700 hover:bg-rose-50"
          >
            Can't deliver — cancel with reason
          </button>
        </div>
      ) : null}
    </article>
  );
}

export default function DeliveryPage() {
  const { can, loading: permLoading } = usePermissions();
  const canView = can('delivery.view');
  const canAccept = can('delivery.accept');
  const canComplete = can('delivery.complete');
  const navigate = useNavigate();
  const { summary, refresh } = useStaffNotifications();
  const [tasks, setTasks] = useState({ active: [], completed: [] });
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState('active');
  const [busyId, setBusyId] = useState('');
  const [completing, setCompleting] = useState(null);
  const [cancelling, setCancelling] = useState(null);
  const [offers, setOffers] = useState([]);
  const [now, setNow] = useState(Date.now());

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  const load = useCallback(async () => {
    if (permLoading) return;
    if (!canView) {
      setLoading(false);
      return;
    }
    try {
      const [mine, open] = await Promise.all([listMyDeliveryTasks(), listOpenDeliveryOffers().catch(() => [])]);
      setTasks(mine);
      setOffers(open);
    } catch (_error) {
      toast.error('Could not load your deliveries.');
    } finally {
      setLoading(false);
    }
  }, [permLoading, canView]);

  useEffect(() => {
    load();
  }, [load]);

  // Reload the task list whenever the notification poll reports a different count.
  useEffect(() => {
    load();
  }, [summary.count, load]);

  // Instant refresh when an order is assigned/changed (no page reload needed).
  useLive(['orders'], load);

  const handleStart = async (task) => {
    if (!canComplete) {
      toast.error('Your group is not allowed to start deliveries.');
      return;
    }
    setBusyId(task._id);
    try {
      await startDelivery(task._id);
      toast.success('Delivery started — the customer has been sent their code.');
      await load();
      refresh();
    } catch (error) {
      toast.error(error?.response?.data?.message || 'Could not start delivery.');
    } finally {
      setBusyId('');
    }
  };

  const handleAccept = async (offer) => {
    if (!canAccept) {
      toast.error('Your group is not allowed to accept deliveries.');
      return;
    }
    setBusyId(offer._id);
    try {
      await acceptDeliveryOffer(offer._id);
      toast.success('Delivery accepted — it is now in your list.');
      setTab('active');
      await load();
      refresh();
    } catch (error) {
      toast.error(error?.response?.data?.message || 'Could not accept this delivery.');
      await load();
    } finally {
      setBusyId('');
    }
  };

  const handleLogout = () => {
    clearAdminSession();
    navigate('/secure-admin-login', { replace: true });
  };

  const liveOffers = !canAccept ? [] : offers.filter((o) => new Date(o.dispatchExpiresAt).getTime() > now);
  const list = tab === 'active' ? tasks.active : tasks.completed;

  if (!permLoading && !canView) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-brand-50 p-6 text-center text-brand-900">
        <h1 className="text-xl font-semibold">No delivery access</h1>
        <p className="max-w-sm text-sm text-brand-700">Your permission group cannot see deliveries. Ask an admin to update your group.</p>
        <button type="button" onClick={handleLogout} className="rounded-xl border border-brand-200 bg-white px-4 py-2 text-sm font-semibold">
          Logout
        </button>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[radial-gradient(circle_at_top,_#fffdf8_0%,_#f2e4cb_45%,_#e7cfab_100%)] text-brand-900">
      <header className="sticky top-0 z-30 border-b border-brand-200/70 bg-white pt-[env(safe-area-inset-top)]">
        <div className="mx-auto flex w-full max-w-3xl items-center justify-between gap-2 px-3 py-3 sm:px-4 sm:py-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-brand-700">Delivery</p>
            <h1 className="text-xl font-semibold text-brand-900 sm:text-2xl">My Deliveries</h1>
          </div>
          <div className="flex items-center gap-2">
            <NotificationBell summary={summary} />
            <button
              type="button"
              onClick={handleLogout}
              className="min-h-10 rounded-xl border border-brand-200 bg-white px-3 py-2 text-sm font-semibold text-brand-700 hover:bg-brand-50"
            >
              Logout
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-3xl space-y-3 px-3 pb-[calc(2rem+env(safe-area-inset-bottom))] pt-4 sm:space-y-4 sm:px-4 sm:py-6">
        <div className={`grid gap-1.5 sm:gap-2 ${canAccept ? 'grid-cols-3' : 'grid-cols-2'}`}>
          {[
            ...(canAccept ? [{ key: 'available', label: `Available (${liveOffers.length})` }] : []),
            { key: 'active', label: `To deliver (${tasks.active.length})` },
            { key: 'completed', label: `Completed (${tasks.completed.length})` }
          ].map(({ key, label }) => (
            <button
              key={key}
              type="button"
              onClick={() => setTab(key)}
              className={`min-h-11 rounded-full px-1 py-2 text-[13px] font-semibold leading-tight transition sm:text-sm ${
                tab === key ? 'bg-brand-800 text-white' : 'border border-brand-200 bg-white text-brand-700 hover:bg-brand-50'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {loading ? (
          <div className="h-40 animate-pulse rounded-[22px] bg-white/70" />
        ) : tab === 'available' ? (
          liveOffers.length === 0 ? (
            <p className="rounded-[22px] bg-white/80 p-8 text-center text-sm text-stone-500">
              No orders are waiting for a delivery person right now.
            </p>
          ) : (
            liveOffers.map((offer) => (
              <OfferCard key={offer._id} offer={offer} busy={busyId === offer._id} now={now} onAccept={handleAccept} />
            ))
          )
        ) : list.length === 0 ? (
          <p className="rounded-[22px] bg-white/80 p-8 text-center text-sm text-stone-500">
            {tab === 'active' ? 'No deliveries assigned to you right now.' : 'No completed deliveries yet.'}
          </p>
        ) : (
          list.map((task) => (
            <TaskCard
              key={task._id}
              task={task}
              busy={busyId === task._id}
              onStart={handleStart}
              onComplete={(t) => (canComplete ? setCompleting(t) : toast.error('Your group is not allowed to complete deliveries.'))}
              onCancel={(t) => (canComplete ? setCancelling(t) : toast.error('Your group is not allowed to cancel deliveries.'))}
            />
          ))
        )}
      </main>

      {cancelling ? (
        <CancelDeliveryModal
          task={cancelling}
          onClose={() => setCancelling(null)}
          onDone={() => {
            setCancelling(null);
            load();
            refresh();
          }}
        />
      ) : null}

      {completing ? (
        <CompleteDeliveryModal
          task={completing}
          onClose={() => setCompleting(null)}
          onDone={() => {
            setCompleting(null);
            load();
            refresh();
          }}
        />
      ) : null}
    </div>
  );
}
