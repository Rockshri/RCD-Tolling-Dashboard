// CR-09: SI detail popup — opens from the SI Dashboard row.
//
// Shows plaza identity on top plus every activity in a vertical list
// (label + text or textarea). One Save per batch (PATCH the changed
// cells, unchanged ones are omitted). Native <dialog> gives us Esc + a
// focus trap for free; we add the role/aria-modal + a visible focus
// return.

import { useEffect, useMemo, useRef, useState } from 'react';
import { ExternalLink } from 'lucide-react';
import type { SiActivity, SiWorkRow } from '../lib/api';
import { errorMessage } from '../lib/api';
import { useUpdateSiWorkMutation } from '../store/api';

type Props = {
  row: SiWorkRow;
  activities: SiActivity[];
  canEdit: boolean;
  onClose: () => void;
  // Opens the existing PlazaDetailModal in the SiDashboard parent.
  onOpenFullRecord?: (plazaId: number) => void;
};

const CELL_MAX = 500;

export function SiDetailModal({ row, activities, canEdit, onClose, onOpenFullRecord }: Props) {
  const dlgRef = useRef<HTMLDialogElement | null>(null);
  const [update, { isLoading: saving }] = useUpdateSiWorkMutation();
  const [error, setError] = useState<string | null>(null);

  // Local draft keyed by activity key. Starts as the server-known value
  // (empty string if the cell has no row today).
  const [drafts, setDrafts] = useState<Record<string, string>>(() =>
    Object.fromEntries(activities.map((a) => [a.key, row.values[a.key] ?? ''])),
  );

  // If the parent swaps `row` without unmounting the modal (e.g. after
  // a cache refetch), re-seed drafts so edits don't leak across plazas.
  useEffect(() => {
    setDrafts(Object.fromEntries(activities.map((a) => [a.key, row.values[a.key] ?? ''])));
    setError(null);
  }, [row.id, row.values, activities]);

  // Open the native <dialog>; close+unmount from the parent.
  useEffect(() => {
    const dlg = dlgRef.current;
    if (!dlg || dlg.open) return;
    dlg.showModal();
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = ''; };
  }, []);

  function onBackdropClick(e: React.MouseEvent<HTMLDialogElement>) {
    // Clicking outside the content area closes.
    if (e.target === dlgRef.current) onClose();
  }

  // Collect only the fields whose draft differs from the server-known
  // value. Empty string serialises to null so the row is deleted.
  const dirty = useMemo(() => {
    const out: Record<string, string | null> = {};
    for (const a of activities) {
      const d = drafts[a.key] ?? '';
      const current = row.values[a.key] ?? '';
      if (d.trim() === current.trim()) continue;
      out[a.key] = d.trim() === '' ? null : d.trim();
    }
    return out;
  }, [drafts, row.values, activities]);
  const hasChanges = Object.keys(dirty).length > 0;

  async function onSave(e: React.FormEvent) {
    e.preventDefault();
    if (!canEdit || !hasChanges) return;
    setError(null);
    // Oversize guard mirrors the server zod bound.
    for (const [k, v] of Object.entries(dirty)) {
      if (v && v.length > CELL_MAX) {
        const label = activities.find((a) => a.key === k)?.label ?? k;
        setError(`"${label}" exceeds ${CELL_MAX} characters`);
        return;
      }
    }
    try {
      await update({ plazaId: row.id, values: dirty }).unwrap();
      onClose();
    } catch (err) {
      setError(errorMessage(err, 'Could not save'));
    }
  }

  const title = row.plazaName?.trim() || row.roadName;

  return (
    <dialog
      ref={dlgRef}
      role="dialog"
      aria-modal="true"
      aria-labelledby="si-modal-title"
      className="plaza-modal p-0 rounded-lg w-[min(760px,calc(100vw-32px))] max-h-[90vh] max-w-none bg-card text-ink border border-bord backdrop:bg-black/50"
      onClose={onClose}
      onClick={onBackdropClick}
    >
      <form onSubmit={onSave} className="flex flex-col max-h-[90vh]">
        {/* Burgundy gradient header matches the rest of the app. */}
        <div
          className="sticky top-0 text-white px-5 py-4 flex items-start justify-between gap-3"
          style={{ background: 'var(--header-gradient)' }}
        >
          <div className="min-w-0">
            <div className="text-[11px] text-white/85 uppercase tracking-wide font-semibold">
              System Integrator works
            </div>
            <h2
              id="si-modal-title"
              className="font-heading font-semibold text-base sm:text-lg leading-tight break-words"
            >
              {title}
            </h2>
            <div className="text-xs text-white/85 mt-0.5 flex flex-wrap gap-x-3 gap-y-0.5">
              {row.plazaCode && <span className="num">{row.plazaCode}</span>}
              {row.division && <span>{row.division}</span>}
              {row.circle && <span>{row.circle}</span>}
              {row.agency && <span className="num">{row.agency}</span>}
              {row.siStatusLabel && <span>SI status: {row.siStatusLabel}</span>}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="shrink-0 text-white/85 hover:text-white text-xl leading-none"
          >
            ✕
          </button>
        </div>

        {/* Scrollable body: one row per activity. */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {activities.map((a) => {
            const serverValue = row.values[a.key] ?? '';
            const draft = drafts[a.key] ?? '';
            const changed = draft.trim() !== serverValue.trim();
            return (
              <div key={a.key}>
                <div className="flex items-end justify-between gap-2 mb-1">
                  {/* Bold activity label per user preference 2026-12-29. */}
                  <label
                    htmlFor={`si-${a.key}`}
                    className="font-extrabold text-sm text-ink"
                  >
                    {a.label}
                  </label>
                  {canEdit && changed && (
                    <span className="text-[10px] font-semibold text-accent uppercase tracking-wide">
                      Changed
                    </span>
                  )}
                </div>
                {canEdit ? (
                  <>
                    <textarea
                      id={`si-${a.key}`}
                      value={draft}
                      maxLength={CELL_MAX}
                      onChange={(e) =>
                        setDrafts((d) => ({ ...d, [a.key]: e.target.value.slice(0, CELL_MAX) }))
                      }
                      rows={2}
                      placeholder="Add text, or clear to empty"
                      className="w-full resize-y rounded-md border border-bord bg-card text-ink text-sm px-2 py-1.5 focus:outline-none focus:ring-2 focus:ring-accent/40"
                    />
                    <div className="text-[10px] text-grey mt-0.5 text-right num">
                      {draft.length}/{CELL_MAX}
                    </div>
                  </>
                ) : (
                  <div className="text-sm text-ink whitespace-pre-wrap break-words border border-bord rounded-md bg-page/40 px-2 py-1.5 min-h-[2rem] font-bold">
                    {serverValue.trim() ? serverValue : <span className="text-grey font-normal">—</span>}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Sticky actions: inline error, View full record, Cancel, Save. */}
        <div className="sticky bottom-0 bg-card border-t border-bord px-5 py-3 flex flex-wrap items-center gap-2">
          {error && (
            <div
              className="text-sm text-bad bg-bad/10 border border-bad/30 rounded px-2 py-1 mr-auto"
              role="alert"
            >
              {error}
            </div>
          )}
          {onOpenFullRecord && (
            <button
              type="button"
              onClick={() => onOpenFullRecord(row.id)}
              className="inline-flex items-center gap-1 text-sm font-semibold text-accent hover:underline mr-auto"
            >
              View full plaza record <ExternalLink size={14} aria-hidden />
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="glass-soft text-ink px-4 py-2 rounded-lg hover:brightness-110 font-semibold transition"
          >
            {canEdit ? 'Cancel' : 'Close'}
          </button>
          {canEdit && (
            <button
              type="submit"
              disabled={!hasChanges || saving}
              className="bg-accent text-white px-5 py-2 rounded-lg font-bold shadow-sm hover:brightness-110 disabled:opacity-50 disabled:cursor-not-allowed transition"
            >
              {saving ? 'Saving…' : hasChanges ? `Save ${Object.keys(dirty).length} change${Object.keys(dirty).length === 1 ? '' : 's'}` : 'Save'}
            </button>
          )}
        </div>
      </form>
    </dialog>
  );
}
