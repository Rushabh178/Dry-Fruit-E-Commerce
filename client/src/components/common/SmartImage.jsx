import { useMemo, useState } from 'react';

const fallbackPalette = [
  'https://images.unsplash.com/photo-1515003197210-e0cd71810b5f?auto=format&fit=crop&w=900&q=80',
  'https://images.unsplash.com/photo-1606904825846-647eb07f5be2?auto=format&fit=crop&w=900&q=80',
  'https://images.unsplash.com/photo-1599599810769-bcde5a160d32?auto=format&fit=crop&w=900&q=80'
];

function SmartImage({ src, alt, className, priority = false, sizes }) {
  const [failed, setFailed] = useState(false);
  const [isLoaded, setIsLoaded] = useState(priority);
  const fallback = useMemo(() => fallbackPalette[Math.floor(Math.random() * fallbackPalette.length)], []);

  return (
    <div className="relative overflow-hidden">
      {!isLoaded ? (
        <div className="absolute inset-0 skeleton-shimmer" />
      ) : null}
      <img
        src={failed ? fallback : src}
        alt={alt || 'Product image'}
        className={`${className} transition duration-500 ${isLoaded ? 'opacity-100' : 'opacity-0'}`}
        loading={priority ? 'eager' : 'lazy'}
        fetchPriority={priority ? 'high' : 'auto'}
        decoding={priority ? 'sync' : 'async'}
        sizes={sizes}
        referrerPolicy="no-referrer"
        onLoad={() => setIsLoaded(true)}
        onError={() => {
          setFailed(true);
          setIsLoaded(true);
        }}
      />
    </div>
  );
}

export default SmartImage;
