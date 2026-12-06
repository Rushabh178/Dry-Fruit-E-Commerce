import { useCallback, useEffect, useState } from 'react';
import { getMyAccess } from '../services/access/accessApi.js';
import useLive from './useLive.js';

/** What the signed-in staff member may see/do. Refreshes live when an admin changes their group. */
export default function usePermissions() {
  const [access, setAccess] = useState({ loading: true, unrestricted: false, permissions: [], group: null });

  const load = useCallback(() => {
    getMyAccess()
      .then((d) => setAccess({ loading: false, unrestricted: Boolean(d?.unrestricted), permissions: d?.permissions || [], group: d?.group || null }))
      .catch(() => setAccess((cur) => ({ ...cur, loading: false })));
  }, []);

  useEffect(load, [load]);
  useLive(['access'], load);

  const can = useCallback(
    (...perms) => access.unrestricted || perms.flat().some((p) => access.permissions.includes(p)),
    [access]
  );
  return { ...access, can };
}
