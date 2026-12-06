import { useCallback, useEffect, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import useLive from './useLive.js';
import { getStaffSummary } from '../services/staff/staffApi.js';

const POLL_MS = 60000; // safety net; real updates arrive instantly via useLive

/**
 * Polls the server for "things that need attention" (new orders for staff,
 * new delivery tasks for delivery people) and alerts when something new shows up.
 */
export default function useStaffNotifications() {
  const [summary, setSummary] = useState({ count: 0, items: [], label: '' });
  const seenRef = useRef(null); // Set of ids already known; null until first load

  const poll = useCallback(async () => {
    try {
      const data = await getStaffSummary();
      if (!data) return;
      setSummary(data);

      const ids = new Set((data.items || []).map((item) => item.id));
      if (seenRef.current) {
        const fresh = (data.items || []).filter((item) => !seenRef.current.has(item.id));
        if (fresh.length > 0) {
          const message = `${fresh.length} ${data.label?.toLowerCase() || 'new item(s)'}`;
          toast(`🔔 ${message}`, { duration: 6000 });
          if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
            // eslint-disable-next-line no-new
            new Notification('NutriGold', { body: `${message} — ${fresh[0].title}` });
          }
        }
      }
      seenRef.current = ids;
    } catch (_error) {
      // Ignore transient failures; try again on next tick.
    }
  }, []);

  useEffect(() => {
    poll();
    const timer = setInterval(poll, POLL_MS);
    return () => clearInterval(timer);
  }, [poll]);

  useLive(['orders'], poll);

  return { summary, refresh: poll };
}
