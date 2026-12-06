import { useEffect, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import toast from 'react-hot-toast';
import { useLiveVersion } from '../components/live/Live.jsx';
import { fadeUp, staggerContainer } from '../components/motion/animations.js';
import { addBanner, deleteBanner, listBanners, updateBanner } from '../services/site/siteApi.js';

const INITIAL_FORM = {
  title: '',
  subtitle: '',
  ctaText: 'Shop Now',
  ctaLink: '/shop',
  isActive: true,
  startDate: '',
  endDate: ''
};

function Toggle({ checked, onToggle }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={onToggle}
      className={`relative inline-flex h-6 w-11 items-center rounded-full transition ${
        checked ? 'bg-brand-700' : 'bg-stone-300'
      }`}
    >
      <span
        className={`inline-block h-4 w-4 rounded-full bg-white transition-transform ${
          checked ? 'translate-x-6' : 'translate-x-1'
        }`}
      />
    </button>
  );
}

function resolveStatus(banner) {
  const now = new Date();
  if (!banner.isActive) return { label: 'Hidden', cls: 'bg-stone-100 text-stone-700' };
  if (banner.startDate && now < new Date(banner.startDate)) {
    return { label: 'Scheduled', cls: 'bg-amber-100 text-amber-700' };
  }
  if (banner.endDate && now > new Date(banner.endDate)) {
    return { label: 'Expired', cls: 'bg-rose-100 text-rose-700' };
  }
  return { label: 'Live (Auto)', cls: 'bg-green-100 text-green-700' };
}

function AdminBannersPage() {
  const [banners, setBanners] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState(INITIAL_FORM);
  const [image, setImage] = useState(null);

  async function loadBanners() {
    try {
      const data = await listBanners();
      setBanners(Array.isArray(data) ? data : []);
    } catch {
      toast.error('Could not load banners.');
    } finally {
      setLoading(false);
    }
  }

  const liveVersion = useLiveVersion();
  useEffect(() => {
    loadBanners();
  }, [liveVersion]);

  const liveCount = useMemo(
    () => banners.filter((banner) => resolveStatus(banner).label === 'Live (Auto)').length,
    [banners]
  );

  async function handleCreateBanner(event) {
    event.preventDefault();
    if (!image) {
      toast.error('Banner image is required.');
      return;
    }

    setSaving(true);
    try {
      const body = new FormData();
      body.append('title', form.title);
      body.append('subtitle', form.subtitle);
      body.append('ctaText', form.ctaText);
      body.append('ctaLink', form.ctaLink);
      body.append('isActive', String(form.isActive));
      if (form.startDate) body.append('startDate', form.startDate);
      if (form.endDate) body.append('endDate', form.endDate);
      body.append('image', image);

      const updated = await addBanner(body);
      setBanners(updated?.banners || banners);
      setForm(INITIAL_FORM);
      setImage(null);
      toast.success('Banner scheduled successfully.');
    } catch {
      toast.error('Could not create banner.');
    } finally {
      setSaving(false);
    }
  }

  async function handleToggleBanner(banner) {
    try {
      const updated = await updateBanner(String(banner._id), { isActive: !banner.isActive });
      setBanners(updated?.banners || banners);
      toast.success('Banner status updated.');
    } catch {
      toast.error('Could not update banner status.');
    }
  }

  async function handleDeleteBanner(bannerId) {
    try {
      await deleteBanner(bannerId);
      setBanners((current) => current.filter((banner) => String(banner._id) !== String(bannerId)));
      toast.success('Banner deleted.');
    } catch {
      toast.error('Could not delete banner.');
    }
  }

  return (
    <motion.div className="space-y-6 pb-20" variants={staggerContainer} initial="hidden" animate="show">
      <motion.div variants={fadeUp} className="flex items-center justify-between gap-3">
        <h2 className="text-3xl font-semibold text-brand-900">Banners</h2>
        <p className="text-sm text-stone-600">{liveCount} banner(s) live now</p>
      </motion.div>

      <motion.section variants={fadeUp} className="rounded-[24px] border border-white/80 bg-white/90 p-5 shadow-premium">
        <h3 className="mb-4 text-xl font-semibold text-brand-900">Schedule New Banner</h3>
        <form onSubmit={handleCreateBanner} className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="space-y-1 text-sm font-medium text-stone-700">
              <span>Title</span>
              <input
                type="text"
                value={form.title}
                onChange={(event) => setForm((current) => ({ ...current, title: event.target.value }))}
                className="h-10 w-full rounded-xl border border-brand-200 bg-brand-50/80 px-3 text-sm"
              />
            </label>
            <label className="space-y-1 text-sm font-medium text-stone-700">
              <span>Subtitle</span>
              <input
                type="text"
                value={form.subtitle}
                onChange={(event) => setForm((current) => ({ ...current, subtitle: event.target.value }))}
                className="h-10 w-full rounded-xl border border-brand-200 bg-brand-50/80 px-3 text-sm"
              />
            </label>
            <label className="space-y-1 text-sm font-medium text-stone-700">
              <span>Start Date</span>
              <input
                type="date"
                value={form.startDate}
                onChange={(event) => setForm((current) => ({ ...current, startDate: event.target.value }))}
                className="h-10 w-full rounded-xl border border-brand-200 bg-brand-50/80 px-3 text-sm"
              />
            </label>
            <label className="space-y-1 text-sm font-medium text-stone-700">
              <span>End Date</span>
              <input
                type="date"
                value={form.endDate}
                onChange={(event) => setForm((current) => ({ ...current, endDate: event.target.value }))}
                className="h-10 w-full rounded-xl border border-brand-200 bg-brand-50/80 px-3 text-sm"
              />
            </label>
            <label className="space-y-1 text-sm font-medium text-stone-700">
              <span>CTA Text</span>
              <input
                type="text"
                value={form.ctaText}
                onChange={(event) => setForm((current) => ({ ...current, ctaText: event.target.value }))}
                className="h-10 w-full rounded-xl border border-brand-200 bg-brand-50/80 px-3 text-sm"
              />
            </label>
            <label className="space-y-1 text-sm font-medium text-stone-700">
              <span>CTA Link</span>
              <input
                type="text"
                value={form.ctaLink}
                onChange={(event) => setForm((current) => ({ ...current, ctaLink: event.target.value }))}
                className="h-10 w-full rounded-xl border border-brand-200 bg-brand-50/80 px-3 text-sm"
              />
            </label>
          </div>

          <label className="space-y-1 text-sm font-medium text-stone-700">
            <span>Banner Image</span>
            <input
              type="file"
              accept="image/*"
              onChange={(event) => setImage(event.target.files?.[0] || null)}
              className="block w-full text-sm"
            />
          </label>

          <div className="flex items-center justify-between rounded-xl border border-brand-100 bg-brand-50/60 px-3 py-2">
            <span className="text-sm font-medium text-stone-700">Auto activation enabled</span>
            <Toggle
              checked={form.isActive}
              onToggle={() => setForm((current) => ({ ...current, isActive: !current.isActive }))}
            />
          </div>

          <button
            type="submit"
            disabled={saving}
            className="rounded-full bg-brand-800 px-5 py-2 text-sm font-semibold text-white disabled:opacity-60"
          >
            {saving ? 'Saving...' : 'Create Scheduled Banner'}
          </button>
        </form>
      </motion.section>

      <motion.section variants={fadeUp} className="rounded-[24px] border border-white/80 bg-white/90 p-5 shadow-premium">
        <h3 className="mb-4 text-xl font-semibold text-brand-900">Existing Banners</h3>
        {loading ? (
          <div className="space-y-2">
            <div className="skeleton-shimmer h-12 rounded-xl" />
            <div className="skeleton-shimmer h-12 rounded-xl" />
            <div className="skeleton-shimmer h-12 rounded-xl" />
          </div>
        ) : banners.length === 0 ? (
          <p className="text-sm text-stone-600">No banners created yet.</p>
        ) : (
          <div className="space-y-2">
            {banners.map((banner) => {
              const status = resolveStatus(banner);
              return (
                <article
                  key={String(banner._id)}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-brand-100 bg-brand-50/60 px-4 py-3"
                >
                  <div className="min-w-[220px] flex-1">
                    <p className="text-sm font-semibold text-brand-900">{banner.title || 'Untitled Banner'}</p>
                    <p className="text-xs text-stone-600">
                      {banner.startDate ? new Date(banner.startDate).toLocaleDateString() : 'No start'} - {banner.endDate ? new Date(banner.endDate).toLocaleDateString() : 'No end'}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${status.cls}`}>
                      {status.label}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleToggleBanner(banner)}
                      className="rounded-full border border-brand-200 px-2.5 py-1 text-xs font-semibold text-brand-700"
                    >
                      {banner.isActive ? 'Disable' : 'Enable'}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteBanner(String(banner._id))}
                      className="rounded-full border border-rose-200 px-2.5 py-1 text-xs font-semibold text-rose-700"
                    >
                      Delete
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </motion.section>
    </motion.div>
  );
}

export default AdminBannersPage;