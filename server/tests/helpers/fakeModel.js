// A tiny in-memory stand-in for a Mongoose model, so service logic can be tested without a database.
// Documents are built with the REAL schema (defaults + validation), only storage and querying are faked.
import mongoose from 'mongoose';

const sameId = (a, b) => String(a) === String(b);
const isObj = (v) => v && typeof v === 'object' && !Array.isArray(v) && !(v instanceof Date) && !(v instanceof mongoose.Types.ObjectId);

function get(doc, path) {
  return path.split('.').reduce((cur, key) => (Array.isArray(cur) ? cur.map((x) => x?.[key]) : cur?.[key]), doc);
}

function eq(actual, expected) {
  if (expected instanceof RegExp) return expected.test(String(actual ?? ''));
  if (expected === null) return actual === null || actual === undefined;
  if (actual instanceof Date || expected instanceof Date) return new Date(actual).getTime() === new Date(expected).getTime();
  return sameId(actual, expected);
}

function matchValue(actual, cond) {
  const values = Array.isArray(actual) ? actual : [actual];
  if (isObj(cond) && Object.keys(cond).some((k) => k.startsWith('$'))) {
    return Object.entries(cond).every(([op, arg]) => {
      switch (op) {
        case '$in': return values.some((v) => arg.some((a) => eq(v, a)));
        case '$ne': return values.every((v) => !eq(v, arg));
        case '$gte': return values.some((v) => new Date(v) >= new Date(arg) || Number(v) >= Number(arg));
        case '$lte': return values.some((v) => new Date(v) <= new Date(arg) || Number(v) <= Number(arg));
        case '$gt': return values.some((v) => Number(v) > Number(arg));
        case '$lt': return values.some((v) => Number(v) < Number(arg));
        case '$type': return true;
        default: throw new Error(`fake model: unsupported operator ${op}`);
      }
    });
  }
  return values.some((v) => eq(v, cond));
}

export function matches(doc, filter = {}) {
  return Object.entries(filter).every(([key, cond]) => {
    if (key === '$or') return cond.some((f) => matches(doc, f));
    return matchValue(get(doc, key), cond);
  });
}

function applyUpdate(doc, update, filter) {
  for (const [path, value] of Object.entries(update.$set || {})) {
    if (path.includes('.$.')) {
      const [arrPath, rest] = path.split('.$.');
      const arr = doc[arrPath] || [];
      const idKey = Object.keys(filter).find((k) => k.startsWith(`${arrPath}.`));
      const idVal = idKey ? filter[idKey] : null;
      const el = arr.find((x) => idVal === null || sameId(x[idKey.split('.')[1]], idVal));
      if (el) el[rest] = value;
    } else {
      doc[path] = value;
    }
  }
  for (const path of Object.keys(update.$unset || {})) delete doc[path];
  for (const [path, value] of Object.entries(update.$inc || {})) doc[path] = Number(doc[path] || 0) + value;
  for (const [path, value] of Object.entries(update.$push || {})) doc[path] = [...(doc[path] || []), value];
  for (const [path, cond] of Object.entries(update.$pull || {})) {
    doc[path] = (doc[path] || []).filter((x) => !Object.entries(cond).every(([k, v]) => sameId(x[k], v)));
  }
}

// Deep copy that keeps ObjectIds and Dates intact (structuredClone would turn them into plain objects).
function clone(value) {
  if (value === null || typeof value !== 'object') return value;
  if (value instanceof mongoose.Types.ObjectId) return value;
  if (value instanceof Date) return new Date(value.getTime());
  if (Array.isArray(value)) return value.map(clone);
  return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, typeof v === 'function' ? v : clone(v)]));
}

export function installFake(Model, { unique = [] } = {}) {
  const store = [];
  const originals = {};
  const patch = (name, fn) => {
    originals[name] = Model[name];
    Model[name] = fn;
  };

  const query = (rows) => {
    let result = rows.map(clone);
    const q = {
      sort(spec = {}) {
        const keys = Object.entries(spec);
        result.sort((a, b) => {
          for (const [k, dir] of keys) {
            const av = get(a, k);
            const bv = get(b, k);
            if (av < bv) return -dir;
            if (av > bv) return dir;
          }
          return 0;
        });
        return q;
      },
      limit(n) { result = result.slice(0, n); return q; },
      populate() { return q; },
      select() { return q; },
      lean: async () => result,
      then: (resolve, reject) => Promise.resolve(result).then(resolve, reject)
    };
    return q;
  };

  const checkUnique = (doc, ignoreId) => {
    for (const field of unique) {
      const value = doc[field];
      if (value === undefined || value === null) continue;
      if (store.some((d) => !sameId(d._id, ignoreId) && d[field] !== undefined && sameId(d[field], value))) {
        throw Object.assign(new Error(`E11000 duplicate key: ${field}`), { code: 11000 });
      }
    }
  };

  const wrap = (raw) => ({
    ...clone(raw),
    toObject: () => clone(store.find((d) => sameId(d._id, raw._id)) || raw),
    save: async function save() {
      const { toObject: _t, save: _s, ...plain } = this;
      const index = store.findIndex((d) => sameId(d._id, raw._id));
      checkUnique(plain, raw._id);
      store[index] = clone(plain);
      return this;
    }
  });

  patch('create', async (data) => {
    const doc = new Model(data);
    await doc.validate();
    const plain = doc.toObject();
    checkUnique(plain, plain._id);
    store.push(clone(plain));
    return wrap(plain);
  });
  patch('find', (filter) => query(store.filter((d) => matches(d, filter))));
  patch('findOne', (filter) => {
    const q = query(store.filter((d) => matches(d, filter)).slice(0, 1));
    const lean = q.lean;
    q.lean = async () => (await lean())[0] || null;
    q.then = (resolve, reject) => Promise.resolve(store.find((d) => matches(d, filter)) ? wrap(store.find((d) => matches(d, filter))) : null).then(resolve, reject);
    return q;
  });
  patch('findById', (id) => Model.findOne({ _id: id }));
  patch('findOneAndUpdate', (filter, update, options = {}) => {
    const run = async () => {
      let doc = store.find((d) => matches(d, filter));
      if (!doc && options.upsert) {
        const base = {};
        for (const [k, v] of Object.entries(filter)) if (!isObj(v)) base[k] = v;
        doc = clone(new Model({ ...base, ...(update.$setOnInsert || {}) }).toObject());
        store.push(doc);
      }
      if (!doc) return null;
      const before = clone(doc);
      applyUpdate(doc, update, filter);
      checkUnique(doc, doc._id);
      return clone(options.new ? doc : before);
    };
    const q = { lean: run, then: (resolve, reject) => run().then((d) => (d ? wrap(d) : d)).then(resolve, reject) };
    return q;
  });
  patch('findByIdAndUpdate', (id, update, options) => Model.findOneAndUpdate({ _id: id }, update, options));
  patch('updateOne', async (filter, update, options = {}) => {
    const doc = store.find((d) => matches(d, filter));
    if (!doc && options.upsert) {
      const base = {};
      for (const [k, v] of Object.entries(filter)) if (!isObj(v)) base[k] = v;
      const created = clone(new Model({ ...base, ...(update.$setOnInsert || {}) }).toObject());
      store.push(created);
      applyUpdate(created, update, filter); // a real upsert also applies $set
      return { matchedCount: 0, upsertedCount: 1 };
    }
    if (!doc) return { matchedCount: 0 };
    applyUpdate(doc, update, filter);
    return { matchedCount: 1 };
  });
  patch('deleteOne', async (filter) => {
    const index = store.findIndex((d) => matches(d, filter));
    if (index >= 0) store.splice(index, 1);
    return { deletedCount: index >= 0 ? 1 : 0 };
  });

  return {
    store,
    seed(data) {
      const plain = new Model(data).toObject();
      store.push(clone(plain));
      return plain;
    },
    reset() { store.length = 0; },
    restore() { for (const [name, fn] of Object.entries(originals)) Model[name] = fn; }
  };
}
