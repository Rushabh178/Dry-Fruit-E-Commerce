import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import toast from 'react-hot-toast';
import { fadeUp, staggerContainer } from '../components/motion/animations.js';
import {
  getHomepageSettings,
  updateHeroSettings,
  updateSaleSettings,
  updateVisibilitySettings
} from '../services/site/siteApi.js';

function SectionCard({ title, children }) {
  return (
    <motion.section
      variants={fadeUp}
      className="rounded-[24px] border border-white/80 bg-white/90 p-5 shadow-premium"
    >
      <h3 className="mb-4 text-xl font-semibold text-brand-900">{title}</h3>
      {children}
    </motion.section>
  );
}

function ToggleRow({ label, checked, onChange }) {
  return (
    <label className="flex cursor-pointer items-center justify-between rounded-2xl border border-brand-100 bg-brand-50/60 px-4 py-3">
      <span className="text-sm font-medium text-stone-700">{label}</span>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
          checked ? 'bg-brand-700' : 'bg-stone-300'
        }`}
      >
        <span
          className={`inline-block h-4 w-4 rounded-full bg-white shadow transition-transform ${
            checked ? 'translate-x-6' : 'translate-x-1'
          }`}
        />
      </button>
    </label>
  );
}

function AdminHomepagePage() {
  const [settings, setSettings] = useState(null);
  const [isLoading, setIsLoading] = useState(true);

  const [heroForm, setHeroForm] = useState({ title: '', subtitle: '', ctaText: '', secondaryCtaText: '' });
  const [heroImage, setHeroImage] = useState(null);
  const [heroSaving, setHeroSaving] = useState(false);

  const [saleForm, setSaleForm] = useState({ isActive: false, title: '', discount: 0, startDate: '', endDate: '' });
  const [saleSaving, setSaleSaving] = useState(false);

  const [visibility, setVisibility] = useState({ hero: true, featuredProducts: true, offers: true, testimonials: true, categories: true });
  const [visibilitySaving, setVisibilitySaving] = useState(false);

  useEffect(() => {
    let mounted = true;
    setIsLoading(true);
    getHomepageSettings()
      .then((data) => {
        if (!mounted) return;
        setSettings(data);

        if (data?.hero) {
          setHeroForm({
            title: data.hero.title || '',
            subtitle: data.hero.subtitle || '',
            ctaText: data.hero.ctaText || '',
            secondaryCtaText: data.hero.secondaryCtaText || ''
          });
        }

        if (data?.sale) {
          setSaleForm({
            isActive: Boolean(data.sale.isActive),
            title: data.sale.title || '',
            discount: data.sale.discount ?? 0,
            startDate: data.sale.startDate ? data.sale.startDate.slice(0, 10) : '',
            endDate: data.sale.endDate ? data.sale.endDate.slice(0, 10) : ''
          });
        }

        if (data?.visibility) {
          setVisibility({ ...{ hero: true, featuredProducts: true, offers: true, testimonials: true, categories: true }, ...data.visibility });
        }
      })
      .catch(() => toast.error('Could not load site settings.'))
      .finally(() => {
        if (mounted) setIsLoading(false);
      });

    return () => {
      mounted = false;
    };
  }, []);

  const handleHeroSubmit = async (e) => {
    e.preventDefault();
    setHeroSaving(true);
    try {
      const fd = new FormData();
      fd.append('title', heroForm.title);
      fd.append('subtitle', heroForm.subtitle);
      fd.append('ctaText', heroForm.ctaText);
      fd.append('secondaryCtaText', heroForm.secondaryCtaText);
      if (heroImage) fd.append('image', heroImage);
      const updated = await updateHeroSettings(fd);
      setSettings((s) => ({ ...s, hero: updated?.hero }));
      toast.success('Hero settings saved.');
    } catch {
      toast.error('Could not save hero settings.');
    } finally {
      setHeroSaving(false);
    }
  };

  const handleSaleSubmit = async (e) => {
    e.preventDefault();
    setSaleSaving(true);
    try {
      const updated = await updateSaleSettings(saleForm);
      setSettings((s) => ({ ...s, sale: updated?.sale }));
      toast.success('Sale settings saved.');
    } catch {
      toast.error('Could not save sale settings.');
    } finally {
      setSaleSaving(false);
    }
  };

  const handleVisibilityChange = async (field, value) => {
    const previous = visibility;
    const next = { ...visibility, [field]: value };
    setVisibility(next);
    setVisibilitySaving(true);
    try {
      await updateVisibilitySettings(next);
      toast.success(`${field} visibility updated.`);
    } catch {
      setVisibility(previous);
      toast.error('Could not update visibility.');
    } finally {
      setVisibilitySaving(false);
    }
  };

  if (isLoading) {
    return (
      <div className="space-y-4 py-6">
        {Array.from({ length: 3 }).map((_, i) => (
          <div key={i} className="skeleton-shimmer h-32 rounded-[24px]" />
        ))}
      </div>
    );
  }

  return (
    <motion.div className="space-y-6 pb-20" variants={staggerContainer} initial="hidden" animate="show">
      <motion.h2 variants={fadeUp} className="text-3xl font-semibold text-brand-900">
        Homepage CMS
      </motion.h2>

      <SectionCard title="Hero Section">
        <form onSubmit={handleHeroSubmit} className="space-y-3">
          {[
            { field: 'title', label: 'Hero Title' },
            { field: 'subtitle', label: 'Subtitle' },
            { field: 'ctaText', label: 'CTA Button Text' },
            { field: 'secondaryCtaText', label: 'Secondary CTA Text' }
          ].map(({ field, label }) => (
            <label key={field} className="block space-y-1 text-sm font-medium text-stone-700">
              <span>{label}</span>
              <input
                type="text"
                value={heroForm[field]}
                onChange={(e) => setHeroForm((f) => ({ ...f, [field]: e.target.value }))}
                className="h-11 w-full rounded-2xl border border-brand-200 bg-brand-50/70 px-3 text-sm text-brand-900 outline-none"
              />
            </label>
          ))}
          <label className="block space-y-1 text-sm font-medium text-stone-700">
            <span>Hero Image</span>
            <input
              type="file"
              accept="image/*"
              onChange={(e) => setHeroImage(e.target.files?.[0] || null)}
              className="block w-full text-sm"
            />
            {settings?.hero?.image && !heroImage && (
              <img src={settings.hero.image} alt="Current hero" className="mt-2 h-24 w-40 rounded-xl border border-brand-100 object-cover" />
            )}
          </label>
          <button
            type="submit"
            disabled={heroSaving}
            className="rounded-full bg-brand-800 px-5 py-2 text-sm font-semibold text-white disabled:opacity-60"
          >
            {heroSaving ? 'Saving...' : 'Save Hero'}
          </button>
        </form>
      </SectionCard>

      <SectionCard title="Sale Control">
        <form onSubmit={handleSaleSubmit} className="space-y-3">
          <ToggleRow
            label="Sale Active"
            checked={saleForm.isActive}
            onChange={(v) => setSaleForm((f) => ({ ...f, isActive: v }))}
          />
          <label className="block space-y-1 text-sm font-medium text-stone-700">
            <span>Sale Title</span>
            <input
              type="text"
              value={saleForm.title}
              onChange={(e) => setSaleForm((f) => ({ ...f, title: e.target.value }))}
              className="h-11 w-full rounded-2xl border border-brand-200 bg-brand-50/70 px-3 text-sm text-brand-900 outline-none"
              placeholder="e.g. Ramzan Healthy Dry Fruit Combo"
            />
          </label>
          <label className="block space-y-1 text-sm font-medium text-stone-700">
            <span>Discount (%)</span>
            <input
              type="number"
              min={0}
              max={100}
              value={saleForm.discount}
              onChange={(e) => setSaleForm((f) => ({ ...f, discount: e.target.value }))}
              className="h-11 w-full rounded-2xl border border-brand-200 bg-brand-50/70 px-3 text-sm text-brand-900 outline-none"
            />
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className="block space-y-1 text-sm font-medium text-stone-700">
              <span>Start Date</span>
              <input
                type="date"
                value={saleForm.startDate}
                onChange={(e) => setSaleForm((f) => ({ ...f, startDate: e.target.value }))}
                className="h-11 w-full rounded-2xl border border-brand-200 bg-brand-50/70 px-3 text-sm text-brand-900 outline-none"
              />
            </label>
            <label className="block space-y-1 text-sm font-medium text-stone-700">
              <span>End Date</span>
              <input
                type="date"
                value={saleForm.endDate}
                onChange={(e) => setSaleForm((f) => ({ ...f, endDate: e.target.value }))}
                className="h-11 w-full rounded-2xl border border-brand-200 bg-brand-50/70 px-3 text-sm text-brand-900 outline-none"
              />
            </label>
          </div>
          <button
            type="submit"
            disabled={saleSaving}
            className="rounded-full bg-brand-800 px-5 py-2 text-sm font-semibold text-white disabled:opacity-60"
          >
            {saleSaving ? 'Saving...' : 'Save Sale Settings'}
          </button>
        </form>
      </SectionCard>

      <SectionCard title="Feature Visibility">
        {visibilitySaving && <p className="mb-2 text-xs text-brand-700">Saving...</p>}
        <div className="space-y-2">
          {[
            { key: 'hero', label: 'Hero Banner' },
            { key: 'featuredProducts', label: 'Featured Products' },
            { key: 'offers', label: 'Offer Cards' },
            { key: 'testimonials', label: 'Customer Testimonials' },
            { key: 'categories', label: 'Luxury Categories' }
          ].map(({ key, label }) => (
            <ToggleRow
              key={key}
              label={label}
              checked={visibility[key]}
              onChange={(v) => handleVisibilityChange(key, v)}
            />
          ))}
        </div>
      </SectionCard>
    </motion.div>
  );
}

export default AdminHomepagePage;
