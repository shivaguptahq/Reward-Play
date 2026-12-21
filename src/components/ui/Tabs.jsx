import './ui.css';

export function Tabs({ items, value, onChange, segmented = false, ariaLabel = 'Filter tabs' }) {
  return (
    <div
      className={`rp-tabs ${segmented ? 'rp-tabs--segmented' : ''}`.trim()}
      role="tablist"
      aria-label={ariaLabel}
    >
      {items.map((item) => {
        const active = item.id === value;
        return (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={active}
            className={`rp-tab-btn ${active ? 'rp-tab-btn--active' : ''}`.trim()}
            onClick={() => onChange(item.id)}
          >
            {item.label}
          </button>
        );
      })}
    </div>
  );
}
