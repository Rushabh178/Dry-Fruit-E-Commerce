import { createContext, useContext, useEffect, useRef, useState } from 'react';
import { subscribe } from '../../services/realtime/realtime.js';

const LiveVersionContext = createContext(0);

/**
 * Re-fetch trigger for a page. Returns a number that goes up whenever the page's topics change anywhere
 * (another user, the delivery person, the admin…). Put it in a data-loading effect's dependency list:
 *   const liveVersion = useLiveVersion();
 *   useEffect(() => { load(); }, [liveVersion]);
 * The page itself is NOT remounted, so open panels, tabs, search text and scroll position stay as they are.
 */
export function useLiveVersion() {
  return useContext(LiveVersionContext);
}

function isTyping(container) {
  const el = document.activeElement;
  return Boolean(
    el && container?.contains(el) && ['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName)
  );
}

export default function Live({ topics, children, remount = false }) {
  const [version, setVersion] = useState(0);
  const boxRef = useRef(null);
  const timer = useRef(null);
  const key = topics.join(',');

  useEffect(() => {
    const wanted = key.split(',');
    const bump = () => {
      clearTimeout(timer.current);
      if (isTyping(boxRef.current)) {
        timer.current = setTimeout(bump, 2000);
        return;
      }
      setVersion((v) => v + 1);
    };
    const off = subscribe((event) => {
      if (wanted.includes(event.topic)) {
        clearTimeout(timer.current);
        timer.current = setTimeout(bump, 250);
      }
    });
    return () => {
      off();
      clearTimeout(timer.current);
    };
  }, [key]);

  return (
    <div ref={boxRef} style={{ display: 'contents' }}>
      <LiveVersionContext.Provider value={version}>
        {/* remount: legacy behaviour for pages that don't use useLiveVersion() yet */}
        <Remount key={remount ? version : 0}>{children}</Remount>
      </LiveVersionContext.Provider>
    </div>
  );
}

function Remount({ children }) {
  return children;
}
