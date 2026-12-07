// Delivery areas: PIN code parsing, the on/off restriction and the checks used at checkout.
import assert from 'node:assert/strict';
import { after, before, beforeEach, describe, it } from 'node:test';
import { installFake } from './helpers/fakeModel.js';

process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret';
process.env.NODE_ENV = 'test';

const models = await import('../src/modules/service-area/service-area.model.js');
const { default: svc, parsePincodes } = await import('../src/modules/service-area/service-area.service.js');

const fakes = {};
before(() => {
  fakes.area = installFake(models.DeliveryArea);
  fakes.settings = installFake(models.ServiceAreaSettings, { unique: ['key'] });
});
after(() => Object.values(fakes).forEach((f) => f.restore()));
beforeEach(() => Object.values(fakes).forEach((f) => f.reset()));

const pune = { name: 'Pune', pincodes: '411001-411005, 411014\n411045' };
const aurangabad = { name: 'Chhatrapati Sambhajinagar (Aurangabad)', pincodes: '431001 431002' };

describe('reading PIN codes', () => {
  it('accepts lists and ranges, separated by commas, spaces or lines', () => {
    assert.deepEqual(parsePincodes('411001-411003, 411014\n411045 411001'), ['411001', '411002', '411003', '411014', '411045']);
    assert.deepEqual(parsePincodes('411001 - 411002'), ['411001', '411002']);
    assert.deepEqual(parsePincodes(['431001', '431002']), ['431001', '431002']);
  });
  it('rejects anything that is not a 6-digit PIN code, naming the culprits', () => {
    assert.throws(() => parsePincodes('411001, 4110, abc'), /4110, abc/);
    assert.throws(() => parsePincodes('011001'), /not valid/);
    assert.throws(() => parsePincodes('411010-411001'), /not valid/);
  });
  it('refuses a range that is far too large', () => {
    assert.throws(() => parsePincodes('100000-199999'), /too large/);
  });
});

describe('delivery restriction', () => {
  it('is off by default: every PIN code is accepted', async () => {
    assert.equal((await svc.check('999999')).serviceable, true);
    await svc.assertDeliverable('560001');
  });

  it('cannot be switched on before an area exists', async () => {
    await assert.rejects(svc.saveSettings({ enabled: true }), /at least one active delivery area/);
    await svc.saveArea(null, { ...pune, isActive: false });
    await assert.rejects(svc.saveSettings({ enabled: true }), /active delivery area/);
  });

  it('once on, only PIN codes in an active area can be ordered to', async () => {
    await svc.saveArea(null, pune);
    await svc.saveArea(null, aurangabad);
    await svc.saveSettings({ enabled: true });
    const inPune = await svc.check('411003');
    assert.deepEqual([inPune.serviceable, inPune.area], [true, 'Pune']);
    assert.equal((await svc.check('431002')).area, 'Chhatrapati Sambhajinagar (Aurangabad)');
    const outside = await svc.check('400001');
    assert.equal(outside.serviceable, false);
    assert.match(outside.message, /Chhatrapati Sambhajinagar \(Aurangabad\), Pune/);
    await assert.rejects(svc.assertDeliverable('400001'), (e) => e.statusCode === 400 && /do not deliver/.test(e.message));
    await assert.rejects(svc.assertDeliverable('12'), /valid 6-digit/);
  });

  it('uses the custom message when one is set', async () => {
    await svc.saveArea(null, pune);
    await svc.saveSettings({ enabled: true, message: 'Only Pune for now!' });
    assert.equal((await svc.check('400001')).message, 'Only Pune for now!');
    assert.equal((await svc.publicConfig()).message, 'Only Pune for now!');
  });

  it('switching an area off takes its PIN codes out of service', async () => {
    const a = await svc.saveArea(null, pune);
    await svc.saveArea(null, aurangabad);
    await svc.saveSettings({ enabled: true });
    await svc.saveArea(a._id, { ...pune, isActive: false });
    assert.equal((await svc.check('411001')).serviceable, false);
    assert.equal((await svc.check('431001')).serviceable, true);
  });

  it('removing the last active area turns the restriction off instead of blocking every order', async () => {
    const a = await svc.saveArea(null, pune);
    await svc.saveSettings({ enabled: true });
    await svc.deleteArea(a._id);
    assert.equal((await svc.adminOverview()).enabled, false);
    assert.equal((await svc.check('999999')).serviceable, true);
  });

  it('the storefront config lists active areas only, without the PIN codes', async () => {
    await svc.saveArea(null, pune);
    await svc.saveArea(null, { ...aurangabad, isActive: false });
    await svc.saveSettings({ enabled: true });
    const cfg = await svc.publicConfig();
    assert.deepEqual(cfg.areas.map((a) => a.name), ['Pune']);
    assert.equal(JSON.stringify(cfg).includes('411001'), false);
  });

  it('validates area names and PIN codes when saving', async () => {
    await assert.rejects(svc.saveArea(null, { name: ' ', pincodes: '411001' }), /name/);
    await assert.rejects(svc.saveArea(null, { name: 'X', pincodes: '' }), /at least one PIN/);
    const saved = await svc.saveArea(null, pune);
    assert.equal(saved.count, 7);
    assert.equal(saved.state, 'Maharashtra');
  });
});
