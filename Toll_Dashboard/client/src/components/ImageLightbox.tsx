import { useEffect, useMemo, useState } from 'react';
import type { PlazaFile } from '../lib/api';

// CR-UI (2026-12-10): In-page preview for geo_image attachments.
//
// The server serves /api/plazas/:id/files/:fileId with Content-Disposition:
// inline by default, so the browser renders the image instead of auto-
// downloading. The "Download" button opts back in with ?download=1.
//
// When the file has been replaced (plazaFiles.supersededAt is set elsewhere),
// the caller can pass `history` to let the user jump between versions
// without leaving the lightbox.

type Props = {
  plazaId: number;
  file: PlazaFile;
  history?: PlazaFile[];
  onClose: () => void;
};

export function ImageLightbox({ plazaId, file, history = [], onClose }: Props) {
  const [active, setActive] = useState<PlazaFile>(file);

  useEffect(() => { setActive(file); }, [file]);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose();
    }
    document.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
    };
  }, [onClose]);

  const versions = useMemo(() => {
    const items = [file, ...history.filter((h) => h.id !== file.id)];
    return items.sort((a, b) => dateValue(b.capturedAt) - dateValue(a.capturedAt));
  }, [file, history]);

  const src = `/api/plazas/${plazaId}/files/${active.id}`;
  const downloadHref = `${src}?download=1`;
  const hasExif = active.exifLat && active.exifLong;
  const mapsHref = hasExif
    ? `https://www.google.com/maps?q=${encodeURIComponent(`${active.exifLat},${active.exifLong}`)}`
    : null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Preview of ${active.originalName}`}
      className="fixed inset-0 z-[60] bg-black/80 backdrop-blur-sm flex items-stretch justify-center p-2 sm:p-6"
      onClick={onClose}
    >
      <div
        className="relative flex flex-col max-w-5xl w-full max-h-full glass-strong rounded-2xl overflow-hidden border border-bord"
        onClick={(e) => e.stopPropagation()}
      >
        <header className="flex items-start gap-3 px-4 py-3 border-b border-bord bg-card/90">
          <div className="min-w-0 flex-1">
            <div className="truncate font-semibold text-ink text-sm sm:text-base">
              {active.originalName}
            </div>
            <div className="text-[11px] sm:text-xs text-grey mt-0.5 flex flex-wrap gap-x-4 gap-y-0.5">
              <span>Captured: <span className="font-medium text-ink">{formatDate(active.capturedAt)}</span></span>
              <span>Uploaded: <span className="font-medium text-ink">{formatDate(active.uploadedAt)}</span></span>
            </div>
            {/* CR (2026-12-16): per-photo description read-only. Lives in the
                header (not the footer) so the user sees it before scrolling
                to the Maps/Download actions. Hidden when empty. */}
            {active.description && (
              <div className="mt-2 pt-2 border-t border-bord/60">
                <div className="text-[10px] sm:text-[11px] uppercase tracking-wide text-grey font-semibold mb-0.5">
                  Description
                </div>
                <p className="text-xs sm:text-sm text-ink whitespace-pre-wrap break-words">
                  {active.description}
                </p>
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cancel preview"
            className="shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-bord bg-card hover:bg-page text-ink text-sm font-semibold"
          >
            <span aria-hidden>✕</span> Cancel
          </button>
        </header>

        <div className="flex-1 min-h-0 flex items-center justify-center bg-black/30 p-2 sm:p-4">
          <img
            src={src}
            alt={active.originalName}
            className="max-h-full max-w-full object-contain select-none"
            draggable={false}
          />
        </div>

        <footer className="px-4 py-3 border-t border-bord bg-card/90 space-y-2">
          <div className="flex flex-wrap items-center gap-2 text-xs sm:text-sm">
            {hasExif ? (
              <>
                <span className="text-grey">EXIF:</span>
                <span className="num font-medium text-ink">{active.exifLat}, {active.exifLong}</span>
                {mapsHref && (
                  <a
                    href={mapsHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-accent font-semibold hover:underline"
                  >
                    Open in Maps ↗
                  </a>
                )}
              </>
            ) : (
              <span className="text-grey">No GPS in EXIF</span>
            )}
            <a
              href={downloadHref}
              download={active.originalName}
              className="ml-auto border border-bord text-ink font-semibold px-3 py-1.5 rounded hover:bg-page"
            >
              ⬇ Download
            </a>
          </div>

          {versions.length > 1 && (
            <div className="pt-2 border-t border-bord/60">
              <div className="text-[10px] uppercase tracking-wide text-grey font-semibold mb-1.5">
                Previous versions ({versions.length - 1})
              </div>
              <div className="flex flex-wrap gap-1.5">
                {versions.map((v, idx) => {
                  const selected = v.id === active.id;
                  return (
                    <button
                      key={v.id}
                      type="button"
                      onClick={() => setActive(v)}
                      className={
                        'text-xs px-2.5 py-1 rounded-full border transition ' +
                        (selected
                          ? 'bg-accent text-white border-accent'
                          : 'glass-soft border-bord text-ink hover:bg-page')
                      }
                    >
                      {idx === 0 ? 'Current' : `v${versions.length - idx}`} ·
                      {' '}captured {formatDate(v.capturedAt)}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </footer>
      </div>
    </div>
  );
}

function dateValue(s: string | null): number {
  if (!s) return 0;
  const n = new Date(s).getTime();
  return Number.isFinite(n) ? n : 0;
}

function formatDate(s: string | null): string {
  if (!s) return '—';
  const d = new Date(s);
  if (!Number.isFinite(d.getTime())) return '—';
  return d.toLocaleString(undefined, {
    year: 'numeric', month: 'short', day: '2-digit',
    hour: '2-digit', minute: '2-digit',
  });
}
