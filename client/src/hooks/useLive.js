import { useEffect, useRef } from 'react';
import { subscribe } from '../services/realtime/realtime.js';

/** Call `callback` whenever one of `topics` changes anywhere on the site. */
export default function useLive(topics, callback) {
  const cb = useRef(callback);
  cb.current = callback;
  const key = topics.join(',');

  useEffect(() => {
    const wanted = key.split(',');
    return subscribe((event) => {
      if (wanted.includes(event.topic)) cb.current(event);
    });
  }, [key]);
}
