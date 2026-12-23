// CR-UI (2026-12-05). Dedicated viewer for a plaza's geo-tagged images.
// Lightweight alternative to opening the full PlazaDetailModal for the single
// task of "see the photo". Fetches the plaza detail (which already carries the
// files array), filters to kind === 'geo_image', and renders each image using
// the authenticated download endpoint /api/plazas/:id/files/:fileId.
//
// Reuses the existing `.plaza-modal` dialog styling (fade + scale + backdrop
// blur), the native focus trap and the Esc-to-close behaviour.

import { useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { Clock, Download, ImageOff, MapPin } from 'lucide-react';
import { api, type PlazaDetail, type PlazaFile } from '../lib/api';
import { ImageLightbox } from './ImageLightbox';

type Props = {
  plazaId: number | null;
  onClose: () => void;
};

type GeoImage = PlazaFile;

export function GeoPhotoViewerModal({ plazaId, onClose }: Props) {
  const dlgRef = useRef<HTMLDialogElement | null>(null);
  const [data, setData] = useState<PlazaDetail | null>(null);
  const [loading, setLoading] = useState(false);
  const [lightbox, setLightbox] = useState<GeoImage | null>(null);
  // CR-UI (2026-12-10): user-controlled sort. Default = capture date, newest.
  const [sortKey, setSortKey] = useState<'capturedAt' | 'uploadedAt'>('capturedAt');
  const [sortDir, setSortDir] = useState<'desc' | 'asc'>('desc');

  // Open/close the native <dialog>.
  useEffect(() => {
    const dlg = dlgRef.current;
    if (!dlg) return;
    if (plazaId != null && !dlg.open) {
      dlg.showModal();
      document.body.style.overflow = 'hidden';
    } else if (plazaId == null && dlg.open) {
      dlg.close();
      document.body.style.overflow = '';
    }
    return () => { document.body.style.overflow = ''; };
  }, [plazaId]);

  // Fetch the plaza detail (we only need the files array).
  useEffect(() => {
    if (plazaId == null) { setData(null); return; }
    setLoading(true);
    api<PlazaDetail>(`/plazas/${plazaId}`).then(setData).finally(() => setLoading(false));
  }, [plazaId]);

  function onDialogClose() { onClose(); }
  function onBackdropClick(e: React.MouseEvent<HTMLDialogElement>) {
    if (e.target === dlgRef.current) onClose();
  }

  // CR-UI (2026-12-10): user-controlled sort by capture date or upload date.
  // Entries missing the chosen date (null) always fall to the bottom so a
  // photo without EXIF is still visible but deprioritised.
  const photos: GeoImage[] = useMemo(() => {
    const imgs = (data?.files ?? []).filter((f) => f.kind === 'geo_image');
    const toTime = (s: string | null) => (s ? new Date(s).getTime() : NaN);
    return [...imgs].sort((a, b) => {
      const av = toTime(a[sortKey]);
      const bv = toTime(b[sortKey]);
      const aMiss = !Number.isFinite(av);
      const bMiss = !Number.isFinite(bv);
      if (aMiss && bMiss) return 0;
      if (aMiss) return 1;
      if (bMiss) return -1;
      return sortDir === 'desc' ? bv - av : av - bv;
    });
  }, [data, sortKey, sortDir]);

  const historyForActive = useMemo(
    () => (lightbox && data
      ? data.fileHistory.filter((h) => h.kind === 'geo_image' && h.supersededById === lightbox.id)
      : []),
    [lightbox, data],
  );

  // "en-IN" so field surveyors see the format they're used to (DD/MM/YYYY
  // style for date, 12-hour clock with am/pm for time).
  const dateFmt = new Intl.DateTimeFormat('en-IN', {
    day: '2-digit', month: 'short', year: 'numeric',
  });
  const timeFmt = new Intl.DateTimeFormat('en-IN', {
    hour: '2-digit', minute: '2-digit', hour12: true,
  });
  function fmt(iso: string | null | undefined): { date: string; time: string } {
    if (!iso) return { date: '—', time: '—' };
    const d = new Date(iso);
    if (!Number.isFinite(d.getTime())) return { date: '—', time: '—' };
    return { date: dateFmt.format(d), time: timeFmt.format(d) };
  }
  const title = data
    ? (data.plazaCode?.trim() ? data.plazaCode : data.roadName)
    : (loading ? 'Loading…' : '');

  return (
    <dialog
      ref={dlgRef}
      aria-labelledby="geo-photo-modal-title"
      className="plaza-modal p-0 rounded-lg w-[min(960px,calc(100vw-32px))] max-h-[90vh] max-w-none bg-card text-ink border border-bord backdrop:bg-black/50"
      onClose={onDialogClose}
      onClick={onBackdropClick}
    >
      <div className="flex flex-col max-h-[90vh]">
        <div
          className="sticky top-0 text-white px-5 py-4 flex items-start justify-between gap-3"
          style={{ background: 'var(--header-gradient)' }}
        >
          <div className="min-w-0">
            <div className="text-[11px] text-white/80 uppercase tracking-wide">Geolocation photos</div>
            <h2
              id="geo-photo-modal-title"
              className="font-heading font-semibold text-base leading-tight break-words"
            >
              {title}
            </h2>
          </div>
          <button
            onClick={onClose}
            aria-label="Close"
            className="text-white/80 hover:text-white text-xl leading-none shrink-0"
          >
            ✕
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5">
          {loading && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {Array.from({ length: 2 }).map((_, i) => (
                <div key={i} className="aspect-[4/3] rounded skeleton" />
              ))}
            </div>
          )}

          {!loading && photos.length === 0 && (
            <div className="flex flex-col items-center justify-center text-grey py-10 text-center">
              <ImageOff size={32} aria-hidden className="mb-2 opacity-70" />
              <div className="font-semibold text-ink">No geolocation photos uploaded</div>
              <div className="text-xs mt-1 max-w-xs">
                Photos with embedded GPS tags attached to this plaza will appear here.
              </div>
            </div>
          )}

          {!loading && photos.length > 0 && data && (
            <>
              {/* CR-UI (2026-12-10): sort controls. Capture date (EXIF
                  DateTimeOriginal) is the default so field photos line up
                  in the order they were taken, not the order they happened
                  to be uploaded. */}
              <div className="flex flex-wrap items-center gap-2 text-xs mb-3">
                <span className="text-grey font-semibold uppercase tracking-wide">
                  Photos ({photos.length})
                </span>
                <span className="ml-auto flex items-center gap-1.5">
                  <label className="text-grey">Sort by</label>
                  <select
                    value={sortKey}
                    onChange={(e) => setSortKey(e.target.value as 'capturedAt' | 'uploadedAt')}
                    className="px-2 py-1 text-xs border border-bord rounded bg-card"
                  >
                    <option value="capturedAt">Capture date</option>
                    <option value="uploadedAt">Upload date</option>
                  </select>
                  <select
                    value={sortDir}
                    onChange={(e) => setSortDir(e.target.value as 'desc' | 'asc')}
                    className="px-2 py-1 text-xs border border-bord rounded bg-card"
                  >
                    <option value="desc">Newest first</option>
                    <option value="asc">Oldest first</option>
                  </select>
                </span>
              </div>

              <ul className="grid grid-cols-1 md:grid-cols-2 gap-4" aria-label="Geolocation photos">
                {photos.map((f, i) => {
                  const url = `/api/plazas/${data.id}/files/${f.id}`;
                  const uploaded = fmt(f.uploadedAt);
                  const captured = fmt(f.capturedAt);
                  // Mark the newest-by-active-sort item with an accent chip.
                  const isTop = i === 0;
                  return (
                    <motion.li
                      key={f.id}
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.22, ease: 'easeOut', delay: i * 0.04 }}
                      className="bg-page/60 border border-bord rounded-lg overflow-hidden flex flex-col"
                    >
                      {/* CR-UI (2026-12-10): open the in-page lightbox
                          instead of navigating to a new tab. */}
                      <button
                        type="button"
                        onClick={() => setLightbox(f)}
                        className="block relative group text-left"
                        title="Open preview"
                      >
                        <img
                          src={url}
                          alt={f.originalName}
                          loading="lazy"
                          className="w-full aspect-[4/3] object-cover bg-page"
                        />
                        {isTop && (
                          <span className="absolute top-2 left-2 bg-accent text-white text-[10px] font-bold uppercase tracking-wide px-2 py-0.5 rounded shadow-md">
                            {sortDir === 'desc' ? 'Newest' : 'Oldest'}
                          </span>
                        )}
                        <div className="absolute inset-0 opacity-0 group-hover:opacity-100 transition-opacity bg-black/30 flex items-center justify-center text-white font-semibold text-sm">
                          Preview
                        </div>
                      </button>
                      <div className="px-3 py-2 text-xs space-y-1.5">
                        <div
                          className="font-semibold text-ink truncate"
                          title={f.originalName}
                        >
                          {f.originalName}
                        </div>
                        {/* CR-UI (2026-12-10): capture date is primary
                            (when the phone took the shot); upload date is
                            shown underneath for cross-reference. */}
                        <div className="inline-flex items-center gap-1 text-grey">
                          <Clock size={12} aria-hidden />
                          <span className="text-grey">Captured:</span>
                          <span className="num text-ink font-medium">{captured.date}</span>
                          <span className="opacity-60">·</span>
                          <span className="num">{captured.time}</span>
                        </div>
                        <div className="inline-flex items-center gap-1 text-grey">
                          <Clock size={12} aria-hidden />
                          <span className="text-grey">Uploaded:</span>
                          <span className="num">{uploaded.date}</span>
                          <span className="opacity-60">·</span>
                          <span className="num">{uploaded.time}</span>
                        </div>
                        <div className="inline-flex items-center gap-1 text-grey">
                          <MapPin size={12} aria-hidden />
                          {f.exifLat && f.exifLong
                            ? <span className="num">{f.exifLat}, {f.exifLong}</span>
                            : <span>No GPS detected</span>}
                        </div>
                        <div className="flex items-center justify-between pt-1.5 border-t border-bord">
                          <span className="num text-grey">{(f.sizeBytes / 1024).toFixed(0)} KB</span>
                          {/* CR-UI (2026-12-10): explicit download — the
                              server now defaults to inline, so ?download=1
                              is what forces the save prompt. */}
                          <a
                            href={`${url}?download=1`}
                            download={f.originalName}
                            className="inline-flex items-center gap-1 text-accent font-semibold hover:underline"
                            title={`Download ${f.originalName}`}
                          >
                            <Download size={13} aria-hidden /> Download
                          </a>
                        </div>
                        {/* CR (2026-12-16): per-photo description, read-only
                            here. Hidden when empty so tiles stay compact. */}
                        {f.description && (
                          <div className="pt-1.5 border-t border-bord">
                            <div className="text-[10px] uppercase tracking-wide text-grey font-semibold mb-0.5">
                              Description
                            </div>
                            <p className="text-xs text-ink whitespace-pre-wrap break-words">
                              {f.description}
                            </p>
                          </div>
                        )}
                      </div>
                    </motion.li>
                  );
                })}
              </ul>
            </>
          )}
        </div>
      </div>

      {data && lightbox && (
        <ImageLightbox
          plazaId={data.id}
          file={lightbox}
          history={historyForActive}
          onClose={() => setLightbox(null)}
        />
      )}
    </dialog>
  );
}
