// CR-05 Update 1. Button + anchored dropdown that lets the user pick which
// register columns are visible. Groups match CR-05 §3.1 (Location / Road and
// Plaza / Status). Checkboxes apply immediately; the last ticked box is
// disabled so the table never reaches zero columns.

import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  COLUMN_CATALOGUE, type ColumnDef, type ColumnGroup, type ColumnKey,
} from './columnCatalogue';

type Props = {
  selected: ColumnKey[];
  onToggle: (key: ColumnKey) => void;
  onSelectAll: () => void;
  onReset: () => void;
  totalCatalogueCount: number;
};

const GROUPS: ColumnGroup[] = ['Location', 'Road and Plaza', 'Status'];

function byGroup(group: ColumnGroup): ColumnDef[] {
  return COLUMN_CATALOGUE.filter((c) => c.group === group);
}

export function CustomizeColumnsPanel({
  selected, onToggle, onSelectAll, onReset, totalCatalogueCount,
}: Props) {
  const [open, setOpen] = useState(false);
  const btnRef = useRef<HTMLButtonElement | null>(null);
  const panelRef = useRef<HTMLDivElement | null>(null);

  // Close on outside click, Esc; return focus to the button.
  useEffect(() => {
    if (!open) return;
    function onDown(e: MouseEvent) {
      const t = e.target as Node;
      if (btnRef.current?.contains(t) || panelRef.current?.contains(t)) return;
      setOpen(false);
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        setOpen(false);
        btnRef.current?.focus();
      }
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
        aria-controls="customize-columns-panel"
        className="inline-flex items-center gap-2 border border-bord bg-card hover:bg-page text-ink font-semibold text-sm px-3 py-2 rounded"
      >
        Customize Columns
        <span className="num text-grey">({selected.length}/{totalCatalogueCount})</span>
        <span aria-hidden className="text-grey">▾</span>
      </button>

      <AnimatePresence>
      {open && (
        <motion.div
          ref={panelRef}
          id="customize-columns-panel"
          role="group"
          aria-label="Customize register columns"
          // CR-UI Phase B: scale + fade with a small y-offset so the panel
          // reads as "dropping from the button" rather than appearing.
          initial={{ opacity: 0, scale: 0.98, y: -4 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.98, y: -4 }}
          transition={{ duration: 0.18, ease: 'easeOut' }}
          style={{ transformOrigin: 'top right' }}
          className="absolute right-0 top-full mt-1 w-[min(640px,calc(100vw-32px))] max-h-[70vh] overflow-y-auto bg-card border border-bord rounded-lg shadow-lg z-30"
        >
          <div className="sticky top-0 bg-card border-b border-bord px-4 py-2 flex items-center justify-between gap-3">
            <div className="text-sm text-grey">
              {selected.length} of {totalCatalogueCount} columns shown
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
              At least one column must stay on.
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
