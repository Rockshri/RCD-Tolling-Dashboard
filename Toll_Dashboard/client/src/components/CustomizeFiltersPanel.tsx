// CR-UI follow-up (2026-12-04). Button + anchored dropdown that lets the user
// pick which filter dropdowns are visible in the FilterBar. Same interaction
// pattern as CustomizeColumnsPanel.

import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { SlidersHorizontal } from 'lucide-react';
import {
  FILTER_CATALOGUE, type FilterCatalogueKey, type FilterDef, type FilterGroup,
} from './filterCatalogue';

type Props = {
  selected: FilterCatalogueKey[];
  onToggle: (key: FilterCatalogueKey) => void;
  onSelectAll: () => void;
  onReset: () => void;
};

const GROUPS: FilterGroup[] = ['Area', 'Status', 'Other'];

function byGroup(group: FilterGroup): FilterDef[] {
  return FILTER_CATALOGUE.filter((c) => c.group === group);
}

export function CustomizeFiltersPanel({
  selected, onToggle, onSelectAll, onReset,
}: Props) {
  const [open, setOpen] = useState(false);
  const btnRef = useRef<HTMLButtonElement | null>(null);
  const panelRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    function onDown(e: MouseEvent) {
      const t = e.target as Node;
      if (btnRef.current?.contains(t) || panelRef.current?.contains(t)) return;
      setOpen(false);
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') { setOpen(false); btnRef.current?.focus(); }
    }
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const selectedSet = new Set(selected);
  const lastOne = selected.length <= 1;

  return (
    <div className="relative inline-block">
      <button
        ref={btnRef}
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-controls="customize-filters-panel"
        className="inline-flex items-center gap-2 border border-bord bg-card hover:bg-page text-ink font-semibold text-sm px-3 py-2 rounded-md transition"
      >
        <SlidersHorizontal size={14} aria-hidden />
        Customize Filters
        <span className="num text-grey">({selected.length}/{FILTER_CATALOGUE.length})</span>
      </button>

      <AnimatePresence>
      {open && (
        <motion.div
          ref={panelRef}
          id="customize-filters-panel"
          role="group"
          aria-label="Customize register filters"
          initial={{ opacity: 0, scale: 0.98, y: -4 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.98, y: -4 }}
          transition={{ duration: 0.18, ease: 'easeOut' }}
          style={{ transformOrigin: 'top right' }}
          className="absolute right-0 top-full mt-1 w-[min(560px,calc(100vw-32px))] max-h-[70vh] overflow-y-auto bg-card border border-bord rounded-lg shadow-lg z-30"
        >
          <div className="sticky top-0 bg-card border-b border-bord px-4 py-2 flex items-center justify-between gap-3">
            <div className="text-sm text-grey">
              {selected.length} of {FILTER_CATALOGUE.length} filters shown
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={onReset}
                className="text-xs font-semibold text-accent underline underline-offset-2 hover:opacity-80"
              >
                Reset to default
              </button>
              <button
                type="button"
                onClick={onSelectAll}
                className="text-xs font-semibold text-accent underline underline-offset-2 hover:opacity-80"
              >
                Select all
              </button>
            </div>
          </div>

          {lastOne && (
            <div className="px-4 py-2 text-xs bg-warn/10 text-ink border-b border-bord">
              At least one filter must stay on.
            </div>
          )}

          <div className="p-2">
            {GROUPS.map((g) => (
              <section key={g} className="mb-2">
                <h4 className="font-heading font-semibold text-[11px] uppercase tracking-wide text-grey px-2 py-1">
                  {g}
                </h4>
                <ul className="grid grid-cols-1 sm:grid-cols-2 gap-x-2">
                  {byGroup(g).map((c) => {
                    const isOn = selectedSet.has(c.key);
                    const disabled = isOn && lastOne;
                    return (
                      <li key={c.key}>
                        <label
                          className={`flex items-center gap-2 px-2 py-2 rounded text-sm select-none ${disabled ? 'text-grey' : 'hover:bg-page cursor-pointer text-ink'}`}
                        >
                          <input
                            type="checkbox"
                            className="shrink-0"
                            checked={isOn}
                            disabled={disabled}
                            onChange={() => onToggle(c.key)}
                          />
                          <span className="break-words">{c.label}</span>
                        </label>
                      </li>
                    );
                  })}
                </ul>
              </section>
            ))}
          </div>
        </motion.div>
      )}
      </AnimatePresence>
    </div>
  );
}
