import { useEffect, useMemo, useReducer, useRef, useState } from 'react';
import RefundPolicyNote from '../components/policy/RefundPolicyNote.jsx';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import toast from 'react-hot-toast';
import { fadeUp, staggerContainer } from '../components/motion/animations.js';
import {
  createAddress,
  deleteAddress,
  getAddressBook,
  updateAddress
} from '../services/address/addressApi.js';
import { validateCoupon } from '../services/coupons/couponApi.js';
import {
  getTaxPreview,
  createRazorpayOrder,
  getPaymentFeeRules,
  loadRazorpayScript,
  reportRazorpayFailure,
  verifyRazorpayPayment
} from '../services/payments/razorpay.js';
import { useCart } from '../contexts/CartContext.jsx';
import GstNote from '../components/common/GstNote.jsx';
import { checkPincode, getServiceArea } from '../services/serviceArea/serviceAreaApi.js';

const MONGO_OBJECT_ID_REGEX = /^[a-f\d]{24}$/i;

// ── Address form ─────────────────────────────────────────────────────────────

const INITIAL_FORM = {
  fullName: '',
  phone: '',
  city: '',
  state: '',
  pincode: '',
  street: '',
  landmark: '',
  type: 'home',
  isDefault: false
};

function formReducer(state, action) {
  return { ...state, [action.field]: action.value };
}

// The checkout form is remembered in this browser so it is pre-filled next time
// (also survives the login redirect and accidental refreshes).
const CHECKOUT_DRAFT_KEY = 'ng_checkout_draft';

function loadCheckoutDraft() {
  try {
    const raw = localStorage.getItem(CHECKOUT_DRAFT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return null;
    const form = { ...INITIAL_FORM };
    for (const key of Object.keys(INITIAL_FORM)) {
      if (parsed.form && parsed.form[key] !== undefined) form[key] = parsed.form[key];
    }
    const hasData = ['fullName', 'phone', 'city', 'state', 'pincode', 'street'].some((k) =>
      String(form[k] || '').trim()
    );
    return hasData ? { form, deliverySlot: Number(parsed.deliverySlot) || 0 } : null;
  } catch (_error) {
    return null;
  }
}

function validateForm(form) {
  const required = ['fullName', 'phone', 'city', 'state', 'pincode', 'street'];
  for (const key of required) {
    if (!form[key]?.trim()) {
      return `Please fill in: ${key.replace(/([A-Z])/g, ' $1').toLowerCase()}`;
    }
  }
  if (!/^\d{10}$/.test(form.phone.replace(/\s/g, ''))) {
    return 'Enter a valid 10-digit phone number.';
  }
  if (!/^\d{6}$/.test(form.pincode.trim())) {
    return 'Enter a valid 6-digit PIN code.';
  }
  return null;
}

const DEFAULT_DELIVERY_FEE = 99;
const DEFAULT_FREE_DELIVERY_THRESHOLD = 1000;

const deliverySlots = [
  'Tomorrow 8AM – 11AM',
  'Tomorrow 12PM – 3PM',
  'Tomorrow 4PM – 7PM'
];

function formatAddressType(type) {
  if (type === 'office' || type === 'work') return 'Office';
  if (type === 'other') return 'Other';
  return 'Home';
}

// ── Component ─────────────────────────────────────────────────────────────────

function CheckoutPage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { items: cartItems, clearCart, buyNowItem, clearBuyNow } = useCart();
  const autoAppliedCouponRef = useRef('');

  // "Buy Now" checks out only that product; normal checkout uses the whole cart.
  const isBuyNow = searchParams.get('mode') === 'buy-now' && Boolean(buyNowItem);
  const items = useMemo(() => (isBuyNow ? [buyNowItem] : cartItems), [isBuyNow, buyNowItem, cartItems]);
  const subtotal = useMemo(
    () => items.reduce((total, item) => total + item.price * item.quantity, 0),
    [items]
  );

  const draftRef = useRef(null);
  if (draftRef.current === null) draftRef.current = loadCheckoutDraft() || false;

  const [form, dispatchForm] = useReducer(
    formReducer,
    INITIAL_FORM,
    (initial) => (draftRef.current ? draftRef.current.form : initial)
  );
  const [savedAddresses, setSavedAddresses] = useState([]);
  const [selectedAddressId, setSelectedAddressId] = useState('');
  const [editingAddressId, setEditingAddressId] = useState('');
  const [addressBookLoading, setAddressBookLoading] = useState(true);
  const [addressSaving, setAddressSaving] = useState(false);
  const [deliverySlot, setDeliverySlot] = useState(draftRef.current ? draftRef.current.deliverySlot : 0);
  const [couponCodeInput, setCouponCodeInput] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState(null);
  const [couponApplying, setCouponApplying] = useState(false);
  const [couponError, setCouponError] = useState('');
  const [isPaying, setIsPaying] = useState(false);
  const [formError, setFormError] = useState('');
  const [deliveryFeeRules, setDeliveryFeeRules] = useState({
    deliveryFee: DEFAULT_DELIVERY_FEE,
    freeDeliveryThreshold: DEFAULT_FREE_DELIVERY_THRESHOLD
  });

  const couponDiscount = appliedCoupon?.discount || 0;

  const deliveryFee = subtotal >= Number(deliveryFeeRules.freeDeliveryThreshold || 0)
    ? 0
    : Number(deliveryFeeRules.deliveryFee || 0);
  const totalAmount = useMemo(
    () => Math.max(0, subtotal + deliveryFee - couponDiscount),
    [subtotal, deliveryFee, couponDiscount]
  );

  // The GST already inside the total (after discounts and coupon). Shown only when the store is GST-registered.
  const [tax, setTax] = useState(null);
  const buyerState = form.state.trim();
  useEffect(() => {
    let active = true;
    const timer = setTimeout(() => {
      getTaxPreview({
        items: items.map((i) => ({ productId: i.backendProductId || i.id, quantity: i.quantity, unitPrice: i.price })),
        deliveryFee,
        discount: couponDiscount,
        state: buyerState
      })
        .then((data) => active && setTax(data))
        .catch(() => active && setTax(null));
    }, 400);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [items, deliveryFee, couponDiscount, buyerState]);

  function setField(field) {
    return (e) => {
      dispatchForm({ field, value: e.target.value });
      if (formError) setFormError('');
    };
  }

  const selectedAddress = useMemo(
    () => savedAddresses.find((address) => String(address._id) === String(selectedAddressId)) || null,
    [savedAddresses, selectedAddressId]
  );

  const hydrateFormFromAddress = (address) => {
    dispatchForm({ field: 'fullName', value: address.fullName || '' });
    dispatchForm({ field: 'phone', value: address.phone || '' });
    dispatchForm({ field: 'city', value: address.city || '' });
    dispatchForm({ field: 'state', value: address.state || '' });
    dispatchForm({ field: 'pincode', value: address.pincode || '' });
    dispatchForm({ field: 'street', value: address.street || '' });
    dispatchForm({ field: 'landmark', value: address.landmark || '' });
    dispatchForm({ field: 'type', value: address.type || 'home' });
    dispatchForm({ field: 'isDefault', value: Boolean(address.isDefault) });
  };

  const fetchAddressBook = async () => {
    try {
      const data = await getAddressBook();
      const addresses = data.addresses || [];
      setSavedAddresses(addresses);

      if (addresses.length === 0) {
        setSelectedAddressId('');
        return;
      }

      if (draftRef.current) {
        // Keep what the user typed last time; just link it to a saved address if it matches one.
        const draft = draftRef.current.form;
        const match = addresses.find(
          (address) =>
            String(address.street || '').trim() === draft.street.trim() &&
            String(address.pincode || '').trim() === draft.pincode.trim() &&
            String(address.phone || '').trim() === draft.phone.trim()
        );
        if (match) setSelectedAddressId(String(match._id));
        return;
      }

      const defaultAddress = addresses.find((address) => address.isDefault) || addresses[0];
      setSelectedAddressId(String(defaultAddress._id));
      hydrateFormFromAddress(defaultAddress);
    } catch (_error) {
      setSavedAddresses([]);
    } finally {
      setAddressBookLoading(false);
    }
  };

  useEffect(() => {
    fetchAddressBook();
  }, []);

  // Where we deliver (only when the store has limited delivery to some PIN codes).
  const [areaInfo, setAreaInfo] = useState(null);
  const [pinCheck, setPinCheck] = useState(null);
  useEffect(() => {
    getServiceArea().then(setAreaInfo).catch(() => setAreaInfo(null));
  }, []);
  useEffect(() => {
    const pin = form.pincode.trim();
    if (!areaInfo?.enabled || !/^\d{6}$/.test(pin)) {
      setPinCheck(null);
      return undefined;
    }
    let active = true;
    const timer = setTimeout(() => {
      checkPincode(pin)
        .then((result) => active && setPinCheck({ ...result, pin }))
        .catch(() => active && setPinCheck(null));
    }, 350);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [form.pincode, areaInfo]);

  // Persist the checkout form locally whenever it changes.
  useEffect(() => {
    try {
      localStorage.setItem(CHECKOUT_DRAFT_KEY, JSON.stringify({ form, deliverySlot }));
    } catch (_error) {
      // storage full / unavailable — ignore
    }
  }, [form, deliverySlot]);

  useEffect(() => {
    let mounted = true;

    getPaymentFeeRules()
      .then((rules) => {
        if (!mounted || !rules) return;
        setDeliveryFeeRules({
          deliveryFee: Number(rules.deliveryFee ?? DEFAULT_DELIVERY_FEE),
          freeDeliveryThreshold: Number(rules.freeDeliveryThreshold ?? DEFAULT_FREE_DELIVERY_THRESHOLD)
        });
      })
      .catch(() => {
        if (!mounted) return;
        setDeliveryFeeRules({
          deliveryFee: DEFAULT_DELIVERY_FEE,
          freeDeliveryThreshold: DEFAULT_FREE_DELIVERY_THRESHOLD
        });
      });

    return () => {
      mounted = false;
    };
  }, []);

  const handleSelectAddress = (address) => {
    setSelectedAddressId(String(address._id));
    setEditingAddressId('');
    hydrateFormFromAddress(address);
    setFormError('');
  };

  const handleEditAddress = (address) => {
    setEditingAddressId(String(address._id));
    setSelectedAddressId(String(address._id));
    hydrateFormFromAddress(address);
    setFormError('');
  };

  const startNewAddress = () => {
    setEditingAddressId('');
    setSelectedAddressId('');
    Object.entries(INITIAL_FORM).forEach(([field, value]) => {
      dispatchForm({ field, value });
    });
    setFormError('');
  };

  const handleDeleteAddress = async (addressId) => {
    try {
      const data = await deleteAddress(addressId);
      const addresses = data.addresses || [];
      setSavedAddresses(addresses);

      if (addresses.length === 0) {
        setSelectedAddressId('');
        setEditingAddressId('');
      } else {
        const defaultAddress = addresses.find((address) => address.isDefault) || addresses[0];
        setSelectedAddressId(String(defaultAddress._id));
        hydrateFormFromAddress(defaultAddress);
      }

      toast.success('Address deleted.');
    } catch (error) {
      toast.error(error?.response?.data?.message || 'Unable to delete address.');
    }
  };

  const saveAddress = async () => {
    const payload = {
      fullName: form.fullName.trim(),
      phone: form.phone.trim(),
      pincode: form.pincode.trim(),
      city: form.city.trim(),
      state: form.state.trim(),
      street: form.street.trim(),
      landmark: form.landmark.trim(),
      type: form.type,
      isDefault: Boolean(form.isDefault)
    };

    const data = editingAddressId
      ? await updateAddress(editingAddressId, payload)
      : await createAddress(payload);

    const addresses = data.addresses || [];
    setSavedAddresses(addresses);

    const selected =
      addresses.find((address) => String(address._id) === String(editingAddressId || selectedAddressId)) ||
      addresses.find((address) => address.isDefault) ||
      addresses[addresses.length - 1];

    if (selected) {
      setSelectedAddressId(String(selected._id));
      setEditingAddressId('');
      hydrateFormFromAddress(selected);
    }

    return selected || null;
  };

  const saveAddressAfterOrder = async () => {
    setAddressSaving(true);
    try {
      const shouldPersist = !selectedAddress || editingAddressId;
      if (shouldPersist) {
        await saveAddress();
      }
    } catch (error) {
      toast.error(error?.response?.data?.message || 'Could not save address to address book.');
    } finally {
      setAddressSaving(false);
    }
  };

  const checkoutAddressPayload = {
    fullName: form.fullName.trim(),
    phone: form.phone.trim(),
    pincode: form.pincode.trim(),
    city: form.city.trim(),
    state: form.state.trim(),
    street: form.street.trim(),
    landmark: form.landmark.trim(),
    type: form.type
  };

  const applyCoupon = async (codeOverride) => {
    const nextCode =
      typeof codeOverride === 'string'
        ? codeOverride.trim()
        : String(couponCodeInput || '').trim();
    if (!nextCode || appliedCoupon) return;
    setCouponApplying(true);
    setCouponError('');
    try {
      const data = await validateCoupon(nextCode, subtotal + deliveryFee);
      setAppliedCoupon({
        code: data.code,
        discount: data.discount || 0,
        finalTotal: data.finalTotal
      });
      setCouponCodeInput(data.code);
      toast.success(`${data.code} applied — saved ₹${data.discount}`);
    } catch (error) {
      setAppliedCoupon(null);
      const message = error?.response?.data?.message || 'Invalid coupon code';
      setCouponError(message);
      toast.error(message);
    } finally {
      setCouponApplying(false);
    }
  };

  const removeCoupon = () => {
    setAppliedCoupon(null);
    setCouponError('');
    setCouponCodeInput('');
    autoAppliedCouponRef.current = '';
    if (searchParams.get('coupon')) {
      const nextParams = new URLSearchParams(searchParams);
      nextParams.delete('coupon');
      setSearchParams(nextParams, { replace: true });
    }
  };

  useEffect(() => {
    const couponFromQuery = String(searchParams.get('coupon') || '').trim().toUpperCase();
    if (!couponFromQuery || couponApplying || appliedCoupon || autoAppliedCouponRef.current === couponFromQuery) {
      return;
    }

    autoAppliedCouponRef.current = couponFromQuery;
    setCouponCodeInput(couponFromQuery);
    applyCoupon(couponFromQuery);
  }, [searchParams, couponApplying, appliedCoupon, subtotal, deliveryFee]);

  const handlePayment = async () => {
    // Validate form first
    const validationError = validateForm(form);
    if (validationError) {
      setFormError(validationError);
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    if (pinCheck && pinCheck.pin === form.pincode.trim() && !pinCheck.serviceable) {
      setFormError(pinCheck.message || 'We do not deliver to this PIN code yet.');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    if (items.length === 0) {
      toast.error('Your cart is empty.');
      return;
    }

    if (isPaying) return;
    setIsPaying(true);
    setFormError('');

    try {
      const scriptLoaded = await loadRazorpayScript();
      if (!scriptLoaded) {
        throw new Error('Could not load Razorpay checkout. Check your connection and try again.');
      }

      const normalizedItems = items.map((item) => {
        const backendId = String(item.backendProductId || '').trim();
        const fallbackId = String(item.id || '').trim();
        const productId = MONGO_OBJECT_ID_REGEX.test(backendId)
          ? backendId
          : MONGO_OBJECT_ID_REGEX.test(fallbackId)
          ? fallbackId
          : '';

        return {
          ...item,
          resolvedProductId: productId
        };
      });

      const invalidCartItem = normalizedItems.find((item) => !item.resolvedProductId);
      if (invalidCartItem) {
        throw new Error('One or more cart items are outdated. Please remove and add them again before payment.');
      }

      const order = await createRazorpayOrder({
        amount: totalAmount,
        currency: 'INR',
        couponCode: String(appliedCoupon?.code || '').trim() || undefined,
        deliveryFee,
        address: checkoutAddressPayload,
        items: normalizedItems.map((item) => ({
          productId: item.resolvedProductId,
          quantity: item.quantity,
          variantId: String(item?.selectedVariant?.id || '').trim() || undefined,
          variantWeight: String(item?.selectedVariant?.weight || '').trim() || undefined
        }))
      });

      const razorpayKey = import.meta.env.VITE_RAZORPAY_KEY_ID || order.keyId;
      if (!razorpayKey) {
        throw new Error('Razorpay key not configured. Contact support.');
      }

      let lastFailure = null;
      let paid = false;

      const rzp = new window.Razorpay({
        key: razorpayKey,
        amount: order.amount,
        currency: order.currency,
        order_id: order.orderId,
        name: 'NutriGold Dry Fruits',
        description: `${items.length} item${items.length !== 1 ? 's' : ''} — Premium dry fruits`,
        prefill: {
          name: form.fullName,
          contact: form.phone
        },
        notes: {
          address: `${form.street}, ${form.city}, ${form.state} – ${form.pincode}`,
          deliverySlot: deliverySlots[deliverySlot]
        },
        handler: async (response) => {
          paid = true;
          try {
            const verified = await verifyRazorpayPayment({
              ...response,
              couponCode: appliedCoupon?.code || undefined
            });
            await saveAddressAfterOrder();
            if (isBuyNow) clearBuyNow();
            else clearCart();
            navigate('/payment/success', {
              replace: true,
              state: {
                razorpayOrderId: response.razorpay_order_id,
                razorpayPaymentId: response.razorpay_payment_id,
                amount: totalAmount,
                  itemCount: items.length,
                recordId: verified?.recordId
              }
            });
          } catch (_verifyError) {
            toast.error('Payment received but verification failed. Please contact support with your payment ID.');
            setIsPaying(false);
          }
        },
        modal: {
          ondismiss: async () => {
            setIsPaying(false);
            if (paid) return;
            if (!lastFailure) {
              toast('Payment cancelled — your items are still here.', { icon: 'ℹ️' });
              return;
            }
            try {
              await reportRazorpayFailure({
                reason: lastFailure.reason || 'payment_failed',
                razorpayOrderId: lastFailure.metadata?.order_id || order.orderId,
                metadata: lastFailure
              });
            } catch (_) { /* non-critical */ }
            navigate('/payment/failure', {
              state: {
                reason: lastFailure.description,
                code: lastFailure.code,
                razorpayOrderId: order.orderId,
                // Retry the SAME purchase (buy-now item or cart), not whatever is in the cart.
                retryPath: isBuyNow ? '/checkout?mode=buy-now' : '/checkout'
              }
            });
          }
        },
        theme: { color: '#6f4724' }
      });

      // A failed attempt does NOT end checkout: Razorpay keeps its popup open so the
      // customer can retry with another method (same order). We only remember the
      // failure here and act on it if they close the popup without paying.
      rzp.on('payment.failed', (response) => {
        lastFailure = response?.error || { description: 'Payment failed. Please retry.' };
        toast.error(`${lastFailure.description || 'Payment failed.'} You can retry in the payment window.`);
      });

      rzp.open();
    } catch (error) {
      setIsPaying(false);
      const serverMessage = error?.response?.data?.message;
      const serverDetails = Array.isArray(error?.response?.data?.details)
        ? error.response.data.details.join(' ')
        : '';
      const fallbackMessage = error?.message || 'Unable to start payment.';
      const finalMessage = [serverMessage, serverDetails].filter(Boolean).join(' ') || fallbackMessage;

      toast.error(finalMessage);
      setFormError(finalMessage);
    }
  };

  // ── Empty cart guard ──
  if (items.length === 0) {
    return (
      <motion.section
        className="flex min-h-[50vh] flex-col items-center justify-center gap-5 pb-24 text-center"
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4 }}
      >
        <p className="text-5xl">🛒</p>
        <h1 className="text-2xl font-semibold text-brand-900">
          {searchParams.get('mode') === 'buy-now' ? 'Nothing to buy' : 'Your cart is empty'}
        </h1>
        <p className="text-sm text-stone-500">Add some items before checking out.</p>
        <motion.button
          whileHover={{ scale: 1.03 }}
          whileTap={{ scale: 0.97 }}
          onClick={() => navigate('/products')}
          className="rounded-full bg-brand-800 px-6 py-2.5 text-sm font-semibold text-white hover:bg-brand-900"
        >
          Browse Products
        </motion.button>
      </motion.section>
    );
  }

  return (
    <motion.section
      className="space-y-6 pb-28"
      variants={staggerContainer}
      initial="hidden"
      animate="show"
    >
      <motion.div variants={fadeUp} className="space-y-1">
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-brand-700">Secure Checkout</p>
        <h1 className="text-3xl font-semibold text-brand-900 sm:text-4xl">Complete Your Order</h1>
        {isBuyNow ? (
          <p className="text-sm text-stone-600">
            Buying <strong>{buyNowItem.name}</strong> only — your cart is unchanged.{' '}
            <Link to="/checkout" className="font-semibold text-brand-700 underline" onClick={clearBuyNow}>
              Checkout my cart instead
            </Link>
          </p>
        ) : null}
      </motion.div>

      {formError && (
        <motion.p
          initial={{ opacity: 0, y: -8 }}
          animate={{ opacity: 1, y: 0 }}
          className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700"
          role="alert"
        >
          {formError}
        </motion.p>
      )}

      <div className="grid gap-5 lg:grid-cols-[1.1fr_0.9fr]">
        {/* ── Left column: address + delivery ── */}
        <div className="space-y-4">
          {/* Address */}
          <motion.article
            variants={fadeUp}
            className="rounded-[24px] border border-white/80 bg-white/85 p-4 shadow-premium sm:p-6"
          >
            <h2 className="text-xl font-semibold text-brand-900 sm:text-2xl">Delivery Address</h2>

            {addressBookLoading ? (
              <div className="mt-3 h-20 animate-pulse rounded-2xl bg-brand-50" />
            ) : savedAddresses.length > 0 ? (
              <div className="mt-4 space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <p className="text-xs font-semibold uppercase tracking-[0.12em] text-brand-700">Saved Addresses</p>
                  <button
                    type="button"
                    onClick={startNewAddress}
                    className="rounded-full border border-brand-200 bg-white px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.12em] text-brand-700"
                  >
                    Add New Address
                  </button>
                </div>
                <div className="grid gap-2">
                  {savedAddresses.map((address) => (
                    <article
                      key={address._id}
                      className={`rounded-2xl border p-3 transition ${
                        String(selectedAddressId) === String(address._id)
                          ? 'border-brand-300 bg-brand-50'
                          : 'border-brand-100 bg-white'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => handleSelectAddress(address)}
                          className="flex-1 text-left"
                        >
                          <p className="text-sm font-semibold text-brand-900">
                            {address.fullName} · {formatAddressType(address.type)}
                            {address.isDefault ? ' (Default)' : ''}
                          </p>
                          <p className="mt-1 text-xs text-stone-600">
                            {address.street}, {address.landmark ? `${address.landmark}, ` : ''}{address.city}, {address.state} - {address.pincode}
                          </p>
                          <p className="mt-1 text-xs text-stone-600">Phone: {address.phone}</p>
                        </button>

                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => handleEditAddress(address)}
                            className="rounded-full border border-brand-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-brand-700"
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteAddress(address._id)}
                            className="rounded-full border border-rose-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-rose-700"
                          >
                            Delete
                          </button>
                        </div>
                      </div>
                    </article>
                  ))}
                </div>
              </div>
            ) : null}

            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              {[
                { label: 'Full Name',  field: 'fullName',  type: 'text' },
                { label: 'Phone',      field: 'phone',     type: 'tel'  },
                { label: 'City',       field: 'city',      type: 'text' },
                { label: 'State',      field: 'state',     type: 'text' },
                { label: 'PIN Code',   field: 'pincode',   type: 'text' }
              ].map(({ label, field, type }) => (
                <label key={field} className="space-y-1 text-sm font-medium text-stone-700">
                  <span>{label} <span className="text-rose-500">*</span></span>
                  <input
                    type={type}
                    value={form[field]}
                    onChange={setField(field)}
                    placeholder={label}
                    autoComplete={field === 'phone' ? 'tel' : 'off'}
                    className="h-11 w-full rounded-2xl border border-brand-200 bg-brand-50/50 px-3 text-sm text-brand-900 outline-none transition focus:border-brand-500 focus:ring-2 focus:ring-brand-200"
                  />
                </label>
              ))}
            </div>

            {areaInfo?.enabled ? (
              <div
                role="status"
                className={`mt-3 rounded-2xl border px-3 py-2 text-sm ${
                  pinCheck && pinCheck.pin === form.pincode.trim()
                    ? pinCheck.serviceable
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                      : 'border-rose-200 bg-rose-50 text-rose-800'
                    : 'border-brand-200 bg-brand-50 text-brand-800'
                }`}
              >
                {pinCheck && pinCheck.pin === form.pincode.trim()
                  ? pinCheck.message
                  : `We currently deliver in ${areaInfo.areas.map((a) => a.name).join(', ')}. Enter your PIN code to check.`}
              </div>
            ) : null}

            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <label className="space-y-1 text-sm font-medium text-stone-700">
                <span>Landmark</span>
                <input
                  type="text"
                  value={form.landmark}
                  onChange={setField('landmark')}
                  placeholder="Near park, mall, etc"
                  className="h-11 w-full rounded-2xl border border-brand-200 bg-brand-50/50 px-3 text-sm text-brand-900 outline-none transition focus:border-brand-500 focus:ring-2 focus:ring-brand-200"
                />
              </label>
              <label className="space-y-1 text-sm font-medium text-stone-700">
                <span>Address Type</span>
                <select
                  value={form.type}
                  onChange={setField('type')}
                  className="h-11 w-full rounded-2xl border border-brand-200 bg-brand-50/50 px-3 text-sm text-brand-900 outline-none transition focus:border-brand-500 focus:ring-2 focus:ring-brand-200"
                >
                  <option value="home">Home</option>
                  <option value="office">Office</option>
                  <option value="other">Other</option>
                </select>
              </label>
            </div>

            <label className="mt-3 block space-y-1 text-sm font-medium text-stone-700">
              <span>Street Address <span className="text-rose-500">*</span></span>
              <textarea
                rows={3}
                value={form.street}
                onChange={setField('street')}
                placeholder="Flat / building, street, landmark"
                className="w-full rounded-2xl border border-brand-200 bg-brand-50/50 px-3 py-2.5 text-sm text-brand-900 outline-none transition focus:border-brand-500 focus:ring-2 focus:ring-brand-200"
              />
            </label>

            <label className="mt-3 inline-flex items-center gap-2 text-sm font-medium text-stone-700">
              <input
                type="checkbox"
                checked={Boolean(form.isDefault)}
                onChange={(event) => dispatchForm({ field: 'isDefault', value: event.target.checked })}
                className="h-4 w-4 accent-brand-700"
              />
              Save as default address
            </label>

            <div className="mt-3">
              <button
                type="button"
                onClick={async () => {
                  try {
                    const validationError = validateForm(form);
                    if (validationError) {
                      setFormError(validationError);
                      return;
                    }

                    await saveAddress();
                    toast.success(editingAddressId ? 'Address updated.' : 'Address saved.');
                  } catch (error) {
                    toast.error(error?.response?.data?.message || 'Unable to save address.');
                  }
                }}
                disabled={addressSaving}
                className="min-h-11 rounded-full border border-brand-200 bg-white px-4 py-2 text-sm font-semibold text-brand-800 transition hover:bg-brand-50 disabled:opacity-60"
              >
                {editingAddressId ? 'Update Address' : 'Save Address'}
              </button>
            </div>
          </motion.article>

          {/* Delivery slot */}
          <motion.article
            variants={fadeUp}
            className="rounded-[24px] border border-white/80 bg-white/85 p-4 shadow-premium sm:p-6"
          >
            <h2 className="text-xl font-semibold text-brand-900 sm:text-2xl">Delivery Slot</h2>
            <div className="mt-4 grid gap-2">
              {deliverySlots.map((slot, idx) => (
                <label
                  key={slot}
                  className={`flex min-h-12 cursor-pointer items-center justify-between rounded-2xl border px-4 transition ${
                    deliverySlot === idx
                      ? 'border-brand-400 bg-brand-50 ring-1 ring-brand-300'
                      : 'border-brand-200 bg-brand-50/60'
                  }`}
                >
                  <span className="text-sm font-medium text-brand-900">{slot}</span>
                  <input
                    type="radio"
                    name="delivery-slot"
                    checked={deliverySlot === idx}
                    onChange={() => setDeliverySlot(idx)}
                    className="h-4 w-4 accent-brand-700"
                  />
                </label>
              ))}
            </div>
          </motion.article>
        </div>

        {/* ── Right column: order summary ── */}
        <motion.aside
          variants={fadeUp}
          className="h-fit space-y-4 rounded-[24px] border border-white/80 bg-white/90 p-4 shadow-premium sm:p-6 lg:sticky lg:top-24"
        >
          <h2 className="text-xl font-semibold text-brand-900 sm:text-2xl">Order Summary</h2>

          {/* Cart items */}
          <ul className="space-y-2.5">
            {items.map((item) => (
              <li key={item.id} className="flex items-center justify-between gap-2 text-sm">
                <div className="flex min-w-0 items-center gap-2">
                  {item.image && (
                    <img
                      src={item.image}
                      alt={item.name}
                      className="h-9 w-9 flex-shrink-0 rounded-xl object-cover"
                    />
                  )}
                  <span className="truncate text-stone-700">
                    {item.name} <span className="text-stone-400">×{item.quantity}</span>
                  </span>
                </div>
                <span className="shrink-0 font-semibold text-stone-800">
                  ₹{((item.price ?? 0) * item.quantity).toLocaleString('en-IN')}
                </span>
              </li>
            ))}
          </ul>

          <div className="h-px bg-brand-100" />

          {/* Totals */}
          <div className="space-y-2 text-sm">
            <div className="flex justify-between text-stone-600">
              <span>Subtotal</span>
              <span>₹{subtotal.toLocaleString('en-IN')}</span>
            </div>
            <div className="flex justify-between text-stone-600">
              <span>Delivery</span>
              <span>
                {deliveryFee === 0
                  ? <span className="font-semibold text-emerald-600">FREE</span>
                  : `₹${deliveryFee}`}
              </span>
            </div>
            {couponDiscount > 0 && (
              <div className="flex justify-between font-medium text-emerald-700">
                <span>Coupon ({appliedCoupon?.code})</span>
                <span>−₹{couponDiscount.toLocaleString('en-IN')}</span>
              </div>
            )}
            <div className="h-px bg-brand-100" />
            <div className="flex justify-between text-base font-bold text-brand-900">
              <span>Total</span>
              <span>₹{totalAmount.toLocaleString('en-IN')}</span>
            </div>
            <GstNote tax={tax} />
          </div>

          {/* Coupon */}
          <div className="flex gap-2">
            <input
              type="text"
              value={appliedCoupon?.code || couponCodeInput}
              onChange={(e) => setCouponCodeInput(e.target.value.toUpperCase())}
              onKeyDown={(e) => e.key === 'Enter' && applyCoupon()}
              placeholder="Coupon code"
              disabled={Boolean(appliedCoupon)}
              className="h-11 flex-1 rounded-full border border-brand-200 bg-brand-50/60 px-4 text-sm uppercase tracking-wider outline-none transition focus:border-brand-400 focus:ring-1 focus:ring-brand-200"
            />
            <button
              type="button"
              onClick={appliedCoupon ? removeCoupon : () => applyCoupon()}
              disabled={couponApplying || (!appliedCoupon && !couponCodeInput.trim())}
              className="h-11 rounded-full border border-brand-200 bg-white px-4 text-sm font-semibold text-brand-800 transition hover:bg-brand-50 disabled:opacity-60"
            >
              {couponApplying ? '…' : appliedCoupon ? 'Remove' : 'Apply'}
            </button>
          </div>

          {couponError && !appliedCoupon && (
            <p className="text-xs font-medium text-rose-600" role="alert">
              {couponError}
            </p>
          )}

          {subtotal < Number(deliveryFeeRules.freeDeliveryThreshold || 0) && (
            <p className="text-center text-xs text-stone-400">
              Add ₹{(Number(deliveryFeeRules.freeDeliveryThreshold || 0) - subtotal).toLocaleString('en-IN')} more for free delivery
            </p>
          )}

          <RefundPolicyNote />

          {/* Pay button */}
          <motion.button
            type="button"
            onClick={handlePayment}
            disabled={isPaying}
            whileHover={!isPaying ? { scale: 1.02 } : {}}
            whileTap={!isPaying ? { scale: 0.97 } : {}}
            className="flex min-h-[52px] w-full items-center justify-center gap-2.5 rounded-full bg-brand-800 px-5 text-sm font-semibold text-white transition hover:bg-brand-900 disabled:cursor-not-allowed disabled:opacity-70"
          >
            {isPaying ? (
              <>
                <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/30 border-t-white" />
                Processing…
              </>
            ) : (
              <>
                <RazorpayLogo />
                Pay ₹{totalAmount.toLocaleString('en-IN')} securely
              </>
            )}
          </motion.button>

          <p className="text-center text-xs text-stone-400">
            🔒 Secured by Razorpay · PCI-DSS compliant
          </p>
        </motion.aside>
      </div>
    </motion.section>
  );
}

function RazorpayLogo() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M4 17L8.5 3h3L8 13h4.5l-1.5 4H4z" fill="currentColor" opacity="0.7" />
      <path d="M10 17l4.5-6H11l4-8h5L15 13h3.5L14 21h-5l1-4z" fill="currentColor" />
    </svg>
  );
}

export default CheckoutPage;
