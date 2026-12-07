// Where we deliver. The store can be limited to a list of PIN codes (grouped into areas such as Pune or
// Chhatrapati Sambhajinagar). While the restriction is off, every PIN code is accepted, as before.
import mongoose from 'mongoose';
import { DeliveryArea, ServiceAreaSettings } from './service-area.model.js';

const httpError = (message, statusCode = 400) => Object.assign(new Error(message), { statusCode });
const validId = (v) => Boolean(v) && mongoose.Types.ObjectId.isValid(String(v));

const PIN = /^[1-9]\d{5}$/;
const MAX_RANGE = 2000;
const MAX_PER_AREA = 6000;

/**
 * Reads PIN codes typed or pasted by a person: separated by commas, spaces or new lines, with ranges such as
 * "411001-411062". Returns a sorted, de-duplicated list; anything that is not a PIN code is an error.
 */
export function parsePincodes(input) {
  const raw = Array.isArray(input) ? input.join(',') : String(input ?? '');
  const tokens = raw.replace(/\s*[-–—]\s*/g, '-').split(/[\s,;]+/).filter(Boolean);
  const out = new Set();
  const bad = [];
  for (const token of tokens) {
    const range = /^(\d{6})-(\d{6})$/.exec(token);
    if (range) {
      const [from, to] = [Number(range[1]), Number(range[2])];
      if (!PIN.test(range[1]) || !PIN.test(range[2]) || to < from) bad.push(token);
      else if (to - from + 1 > MAX_RANGE) throw httpError(`The range ${token} is too large (${MAX_RANGE} PIN codes at most). Split it up.`);
      else for (let p = from; p <= to; p += 1) out.add(String(p));
    } else if (PIN.test(token)) out.add(token);
    else bad.push(token);
  }
  if (bad.length) throw httpError(`These are not valid 6-digit PIN codes: ${bad.slice(0, 6).join(', ')}${bad.length > 6 ? '…' : ''}.`);
  if (out.size > MAX_PER_AREA) throw httpError(`An area can hold ${MAX_PER_AREA} PIN codes at most.`);
  return [...out].sort();
}

async function settings() {
  return (await ServiceAreaSettings.findOne({ key: 'main' }).lean()) || { enabled: false, message: '' };
}

const names = (areas) => areas.map((a) => a.name).join(', ');

function declineMessage(config, areas) {
  if (config.message) return config.message;
  return areas.length ? `Sorry, we do not deliver to this PIN code yet. We currently deliver in ${names(areas)}.` : 'Sorry, we do not deliver to this PIN code yet.';
}

/** What the storefront needs: is delivery limited, to where, and what to say otherwise. */
export async function publicConfig() {
  const [config, areas] = await Promise.all([settings(), DeliveryArea.find({ isActive: true }).sort({ name: 1 }).lean()]);
  return {
    enabled: Boolean(config.enabled),
    areas: areas.map((a) => ({ name: a.name, state: a.state })),
    message: config.enabled ? declineMessage(config, areas) : ''
  };
}

export async function check(pincode) {
  const pin = String(pincode || '').trim();
  const config = await settings();
  if (!config.enabled) return { pincode: pin, serviceable: true, restricted: false, area: null, message: '' };
  if (!PIN.test(pin)) return { pincode: pin, serviceable: false, restricted: true, area: null, message: 'Enter a valid 6-digit PIN code.' };
  const area = await DeliveryArea.findOne({ isActive: true, pincodes: pin }).lean();
  if (area) return { pincode: pin, serviceable: true, restricted: true, area: area.name, message: `We deliver to ${pin} (${area.name}).` };
  const areas = await DeliveryArea.find({ isActive: true }).sort({ name: 1 }).lean();
  return { pincode: pin, serviceable: false, restricted: true, area: null, message: declineMessage(config, areas) };
}

/** Called when an order or payment is started. Throws a 400 the customer can read. */
export async function assertDeliverable(pincode) {
  const result = await check(pincode);
  if (!result.serviceable) throw httpError(result.message || 'We do not deliver to this PIN code yet.', 400);
  return result;
}

// ── admin ────────────────────────────────────────────────────────────────────
const present = (a) => ({ _id: String(a._id), name: a.name, state: a.state, isActive: a.isActive, count: a.pincodes.length, pincodes: a.pincodes });

export async function adminOverview() {
  const [config, areas] = await Promise.all([settings(), DeliveryArea.find({}).sort({ name: 1 }).lean()]);
  return { enabled: Boolean(config.enabled), message: config.message || '', areas: areas.map(present) };
}

export async function saveArea(id, payload = {}) {
  const name = String(payload.name ?? '').trim();
  if (!name) throw httpError('Enter a name for the area, for example Pune.');
  const pincodes = parsePincodes(payload.pincodes);
  if (!pincodes.length) throw httpError('Add at least one PIN code.');
  const data = { name: name.slice(0, 80), state: String(payload.state ?? 'Maharashtra').trim().slice(0, 60), pincodes, isActive: payload.isActive !== false };
  if (!id) return present((await DeliveryArea.create(data)).toObject());
  if (!validId(id)) throw httpError('Invalid area id.');
  const updated = await DeliveryArea.findByIdAndUpdate(id, { $set: data }, { new: true }).lean();
  if (!updated) throw httpError('Area not found.', 404);
  await keepRestrictionUsable();
  return present(updated);
}

export async function deleteArea(id) {
  if (!validId(id)) throw httpError('Invalid area id.');
  const gone = await DeliveryArea.findOne({ _id: id }).lean();
  if (!gone) throw httpError('Area not found.', 404);
  await DeliveryArea.deleteOne({ _id: id });
  await keepRestrictionUsable();
  return { deleted: true };
}

/** The restriction cannot stay on with nothing to deliver to: that would stop every order. */
async function keepRestrictionUsable() {
  const config = await settings();
  if (config.enabled && !(await DeliveryArea.findOne({ isActive: true }).lean())) {
    await ServiceAreaSettings.updateOne({ key: 'main' }, { $set: { enabled: false } });
  }
}

export async function saveSettings({ enabled, message } = {}) {
  const patch = {};
  if (message !== undefined) patch.message = String(message ?? '').trim().slice(0, 240);
  if (enabled !== undefined) {
    patch.enabled = Boolean(enabled);
    if (patch.enabled && !(await DeliveryArea.findOne({ isActive: true }).lean())) {
      throw httpError('Add at least one active delivery area before switching the restriction on, otherwise no order could be placed.', 409);
    }
  }
  await ServiceAreaSettings.updateOne({ key: 'main' }, { $set: patch, $setOnInsert: { key: 'main' } }, { upsert: true });
  return adminOverview();
}

export default { parsePincodes, publicConfig, check, assertDeliverable, adminOverview, saveArea, deleteArea, saveSettings };
