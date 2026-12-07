import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import toast from 'react-hot-toast';
import { fadeUp, staggerContainer } from '../components/motion/animations.js';
import CategoriesEditor from '../components/admin/homepage/CategoriesEditor.jsx';
import FeaturedEditor from '../components/admin/homepage/FeaturedEditor.jsx';
import HeroEditor from '../components/admin/homepage/HeroEditor.jsx';
import OffersEditor from '../components/admin/homepage/OffersEditor.jsx';
import { OrderButtons, SectionCard, errText, move } from '../components/admin/homepage/shared.jsx';
import { listProducts } from '../services/products/productsApi.js';
import {
  getHomepageSettings,
  updateHomepageLayout,
  updateSaleSettings,
  updateVisibilitySettings
} from '../services/site/siteApi.js';

const SECTIONS = {
  hero: 'Hero Banner',
  categories: 'Luxury Categories',
  featuredProducts: 'Featured Products',
  offers: 'Offer Cards',
  testimonials: 'Customer Testimonials'
};
const ALL_VISIBLE = { hero: true, featuredProducts: true, offers: true, testimonials: true, categories: true };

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
  const [products, setProducts] = useState([]);
  const [isLoading, setIsLoading] = useState(true);

  const [saleForm, setSaleForm] = useState({ isActive: false, title: '', discount: 0, startDate: '', endDate: '' });
  const [saleSaving, setSaleSaving] = useState(false);

  const [visibility, setVisibility] = useState(ALL_VISIBLE);
  const [order, setOrder] = useState(Object.keys(SECTIONS));
  const [arranging, setArranging] = useState(false);

  useEffect(() => {
    let mounted = true;
    setIsLoading(true);
    Promise.all([getHomepageSettings(), listProducts().catch(() => [])])
      .then(([data, productList]) => {
        if (!mounted) return;
        setSettings(data);
        setProducts(Array.isArray(productList) ? productList : []);
        if (data?.sale) {
          setSaleForm({
            isActive: Boolean(data.sale.isActive),
            title: data.sale.title || '',
            discount: data.sale.discount ?? 0,
            startDate: data.sale.startDate ? data.sale.startDate.slice(0, 10) : '',
            endDate: data.sale.endDate ? data.sale.endDate.slice(0, 10) : ''
          });
        }
        if (data?.visibility) setVisibility({ ...ALL_VISIBLE, ...data.visibility });
        if (data?.sectionOrder?.length) setOrder(data.sectionOrder.filter((k) => SECTIONS[k]));
      })
      .catch(() => toast.error('Could not load site settings.'))
      .finally(() => {
        if (mounted) setIsLoading(false);
      });

    return () => {
      mounted = false;
    };
  }, []);

  const handleSaleSubmit = async (e) => {
    e.preventDefault();
    setSaleSaving(true);
    try {
      await updateSaleSettings(saleForm);
      toast.success('Sale settings saved.');
    } catch (error) {
      toast.error(errText(error, 'Could not save sale settings.'));
    } finally {
      setSaleSaving(false);
    }
  };

  const handleVisibilityChange = async (field, value) => {
    const previous = visibility;
    const next = { ...visibility, [field]: value };
    setVisibility(next);
    setArranging(true);
    try {
      await updateVisibilitySettings(next);
      toast.success(`${SECTIONS[field]} ${value ? 'shown' : 'hidden'}.`);
    } catch (error) {
      setVisibility(previous);
      toast.error(errText(error, 'Could not update visibility.'));
    } finally {
      setArranging(false);
    }
  };

  const handleMove = async (index, step) => {
    const previous = order;
    const next = move(order, index, step);
    setOrder(next);
    setArranging(true);
    try {
      await updateHomepageLayout({ sectionOrder: next });
    } catch (error) {
      setOrder(previous);
      toast.error(errText(error, 'Could not change the order.'));
    } finally {
      setArranging(false);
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

  // Never show empty editors after a failed load: saving them would wipe the homepage.
  if (!settings) return <p className="py-10 text-center text-sm text-stone-500">Could not load the homepage settings. Refresh to try again.</p>;

  return (
    <motion.div className="space-y-6 pb-20" variants={staggerContainer} initial="hidden" animate="show">
      <motion.h2 variants={fadeUp} className="text-3xl font-semibold text-brand-900">
        Homepage CMS
      </motion.h2>

      <SectionCard title="Page order and visibility" hint="The sections appear on the homepage from top to bottom in this order. Changes here are saved straight away.">
        {order.map((key, index) => (
          <div key={key} className="flex items-center gap-3">
            <span className="w-5 text-center text-sm font-bold text-brand-800">{index + 1}</span>
            <div className="flex-1">
              <ToggleRow label={SECTIONS[key]} checked={visibility[key]} onChange={(v) => handleVisibilityChange(key, v)} />
            </div>
            <OrderButtons index={index} count={order.length} name={SECTIONS[key]} onMove={(step) => handleMove(index, step)} />
          </div>
        ))}
        {arranging ? <p className="text-xs text-brand-700">Saving…</p> : null}
      </SectionCard>

      <HeroEditor settings={settings} />
      <CategoriesEditor settings={settings} products={products} />
      <FeaturedEditor settings={settings} products={products} />
      <OffersEditor settings={settings} />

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

    </motion.div>
  );
}

export default AdminHomepagePage;
