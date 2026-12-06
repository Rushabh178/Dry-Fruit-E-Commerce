/**
 * Live updates over Server-Sent Events (no extra dependency).
 *
 * Models announce changes through `realtimePlugin(topic)`; every connected browser
 * that is allowed to know about the change gets a tiny "topic changed" ping and then
 * re-fetches through the normal, permission-checked API. No private data travels on
 * the stream itself.
 */
import jwt from 'jsonwebtoken';
import { Router } from 'express';
import env from '../config/env.js';

const clients = new Set(); // { res, userId, role }
const STAFF_ROLES = ['admin', 'superadmin', 'inventory_manager', 'staff'];

function send(client, payload) {
  try {
    client.res.write(`data: ${JSON.stringify(payload)}\n\n`);
  } catch (_error) {
    clients.delete(client);
  }
}

function canReceive(client, topic, meta) {
  // Staff & admins see every change; delivery people see order/access changes;
  // customers only see catalogue-type topics and their own orders.
  if (STAFF_ROLES.includes(client.role)) return true;
  if (topic === 'access') return false;
  if (topic === 'orders' || topic === 'payments') {
    if (client.role === 'delivery') return topic === 'orders';
    return Boolean(meta?.userId) && String(meta.userId) === String(client.userId);
  }
  if (client.role === 'delivery') return false;
  return ['products', 'coupons', 'site'].includes(topic);
}

const pending = new Map();

/** Announce that something in `topic` changed. Bursts are merged into one ping. */
export function publish(topic, meta = {}) {
  const key = `${topic}:${meta.userId || ''}:${meta.assignedTo || ''}`;
  if (pending.has(key)) return;
  pending.set(
    key,
    setTimeout(() => {
      pending.delete(key);
      const payload = { topic, id: meta.id ? String(meta.id) : undefined, at: Date.now() };
      for (const client of clients) {
        const isAssignee = meta.assignedTo && String(meta.assignedTo) === String(client.userId);
        if (isAssignee || canReceive(client, topic, meta)) send(client, payload);
      }
    }, 120)
  );
}

/** Mongoose plugin: publish on any write to this collection. */
export function realtimePlugin(topic, extractMeta = () => ({})) {
  return (schema) => {
    const fromDoc = (doc) => {
      try {
        return doc ? extractMeta(doc) : {};
      } catch (_error) {
        return {};
      }
    };
    schema.post('save', (doc) => publish(topic, fromDoc(doc)));
    schema.post('deleteOne', { document: true, query: false }, (doc) => publish(topic, fromDoc(doc)));
    schema.post('findOneAndUpdate', (doc) => publish(topic, fromDoc(doc)));
    schema.post('findOneAndDelete', (doc) => publish(topic, fromDoc(doc)));
    schema.post('updateOne', () => publish(topic));
    schema.post('updateMany', () => publish(topic));
    schema.post('insertMany', () => publish(topic));
  };
}

export const realtimeRoutes = Router();

realtimeRoutes.get('/stream', (req, res) => {
  let payload;
  try {
    payload = jwt.verify(String(req.query.token || ''), env.jwtSecret);
  } catch (_error) {
    return res.status(401).end();
  }

  res.writeHead(200, {
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-cache, no-transform',
    Connection: 'keep-alive',
    'X-Accel-Buffering': 'no'
  });
  res.write('retry: 3000\n\n');

  const client = { res, userId: payload.userId, role: payload.role };
  clients.add(client);
  send(client, { topic: 'connected', at: Date.now() });

  const heartbeat = setInterval(() => {
    try {
      res.write(': ping\n\n');
    } catch (_error) {
      clearInterval(heartbeat);
      clients.delete(client);
    }
  }, 25000);

  req.on('close', () => {
    clearInterval(heartbeat);
    clients.delete(client);
  });
  return undefined;
});
