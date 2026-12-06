/**
 * Read-only wrapper for pages that do not gate their own buttons.
 * Looking around (tabs, filters, search, expanding rows, links) keeps working; anything that could change data
 * is blocked unless it is marked `data-ro-ok` (or is a search box).
 */
const CONTROL = 'button, input, select, textarea, [role="button"]';

function isSafe(target) {
  const el = target?.closest?.(CONTROL);
  if (!el) return true; // plain text / links / table rows
  if (el.matches('input[type="search"]')) return true;
  return Boolean(el.closest('[data-ro-ok]'));
}

export default function ReadOnlyGuard({ children }) {
  const block = (event) => {
    if (isSafe(event.target)) return;
    event.preventDefault();
    event.stopPropagation();
  };
  const blockEnter = (event) => {
    if (event.key === 'Enter' && !isSafe(event.target)) block(event);
  };
  return (
    <div
      className="read-only-page"
      onClickCapture={block}
      onChangeCapture={block}
      onInputCapture={block}
      onSubmitCapture={block}
      onKeyDownCapture={blockEnter}
    >
      {children}
    </div>
  );
}
