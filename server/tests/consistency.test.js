// Static checks: every permission key used in code exists in the catalog, and every catalog key is enforced
// on the server AND used by the client.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { ALL_PERMISSIONS } from '../src/modules/access/permissions.catalog.js';

const walk = (dir) =>
  readdirSync(dir).flatMap((name) => {
    if (name === 'node_modules' || name === 'dist') return [];
    const full = join(dir, name);
    return statSync(full).isDirectory() ? walk(full) : [full];
  });
const read = (files) => files.map((f) => readFileSync(f, 'utf8')).join('\n');

const serverSrc = read(walk('src').filter((f) => f.endsWith('.js') && !f.endsWith('permissions.catalog.js')));
const clientFiles = walk('../client/src').filter((f) => /\.(jsx?|js)$/.test(f));
const clientSrc = read(clientFiles);

// Things like 'orders.view' inside requirePermission(...) / can(...) / view: [...] / write: [...]
const KEY = /['"]([a-z_]+\.[a-z_]+)['"]/g;
const keysIn = (text, anchors) => {
  const found = new Set();
  for (const anchor of anchors) {
    let from = 0;
    while ((from = text.indexOf(anchor, from)) !== -1) {
      const chunk = text.slice(from, from + 260).split(/\)\s*[,;]|\]\s*[,}]/)[0];
      for (const m of chunk.matchAll(KEY)) found.add(m[1]);
      from += anchor.length;
    }
  }
  return found;
};

describe('permission usage', () => {
  const serverUsed = keysIn(serverSrc, ['requirePermission(', 'check(req,']);
  const clientUsed = keysIn(clientSrc, ['can(', 'view:', 'write:', 'hasAccess(']);

  it('server only enforces keys that exist', () => {
    for (const k of serverUsed) assert.ok(ALL_PERMISSIONS.includes(k), `server uses unknown permission ${k}`);
  });
  it('client only checks keys that exist', () => {
    for (const k of clientUsed) assert.ok(ALL_PERMISSIONS.includes(k), `client uses unknown permission ${k}`);
  });
  // products.view: the product list is public storefront data, so the permission only controls the admin menu/page.
  const UI_ONLY = new Set(['products.view']);
  // payments.refund: enforced on the server; the console has no refund button yet.
  const SERVER_ONLY = new Set(['payments.refund']);

  it('every catalog permission is enforced by the server', () => {
    const missing = ALL_PERMISSIONS.filter((k) => !serverUsed.has(k) && !UI_ONLY.has(k));
    assert.deepEqual(missing, [], `not enforced on the server: ${missing.join(', ')}`);
  });
  it('every catalog permission is used by the client', () => {
    const missing = ALL_PERMISSIONS.filter((k) => !clientUsed.has(k) && !SERVER_ONLY.has(k));
    assert.deepEqual(missing, [], `not used in the client: ${missing.join(', ')}`);
  });
});
