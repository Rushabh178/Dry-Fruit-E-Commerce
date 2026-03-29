function SkeletonCard() {
  return (
    <div
      className="overflow-hidden rounded-[22px] border border-white/70 bg-white/75 p-3 shadow-premium"
      aria-hidden="true"
    >
      <div className="skeleton-shimmer h-44 rounded-2xl" />
      <div className="mt-4 space-y-2.5 px-0.5">
        <div className="skeleton-shimmer h-3.5 w-2/3 rounded-full" />
        <div className="skeleton-shimmer h-3 w-1/3 rounded-full" />
        <div className="skeleton-shimmer h-7 w-1/2 rounded-full" />
        <div className="skeleton-shimmer mt-3 h-11 rounded-xl" />
      </div>
    </div>
  );
}

/** Skeleton placeholder for a single table row */
export function SkeletonRow({ cols = 4 }) {
  return (
    <tr aria-hidden="true">
      {Array.from({ length: cols }).map((_, i) => (
        <td key={i} className="py-3 pr-4">
          <div className={`skeleton-shimmer h-4 rounded-full ${i === 0 ? 'w-3/4' : 'w-1/2'}`} />
        </td>
      ))}
    </tr>
  );
}

export default SkeletonCard;
