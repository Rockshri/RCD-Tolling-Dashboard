import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'motion/react';
import type { FiltersResponse, PlazaFile } from '../lib/api';
import { useDeletePlazaMutation, useGetPlazaQuery } from '../store/api';
import { useAuth } from '../lib/auth';
import { StatusPill } from './StatusPill';
import { ImageLightbox } from './ImageLightbox';
import {
  DASH, NOT_ASSIGNED, NOT_ENTERED, NOT_UPDATED, RFP_FLOATED, STATUS_FIELD_LABELS,
  type StatusFieldKey,
} from '../lib/labels';

type Props = {
  plazaId: number | null;
  filters: FiltersResponse;
  onClose: () => void;
};

function findOpt(field: keyof FiltersResponse['statusOptions'], id: number | null, filters: FiltersResponse) {
  if (id == null) return { label: null, tone: 'neutral' };
  const opt = filters.statusOptions[field].find((o) => o.id === id);
  return opt ? { label: opt.label, tone: opt.tone } : { label: null, tone: 'neutral' };
}

export function PlazaDetailModal({ plazaId, filters, onClose }: Props) {
  const nav = useNavigate();
  const { me } = useAuth();
  const [deletePlaza, { isLoading: deleting }] = useDeletePlazaMutation();
  const dlgRef = useRef<HTMLDialogElement | null>(null);
  // RTK Query — skip until a plaza is actually selected. `data` is cached
  // per id so reopening the same row is instant.
  const plazaQ = useGetPlazaQuery(plazaId ?? 0, { skip: plazaId == null });
  const data = plazaId == null ? null : (plazaQ.data ?? null);
  const loading = plazaQ.isFetching;
  const [lightbox, setLightbox] = useState<PlazaFile | null>(null);
  // CR-UI (2026-12-10): photo sort — same pattern as PlazaForm. Capture date
  // first (null → bottom), fall back to upload date on demand.
  const [photoSortKey, setPhotoSortKey] = useState<'capturedAt' | 'uploadedAt'>('capturedAt');
  const [photoSortDir, setPhotoSortDir] = useState<'desc' | 'asc'>('desc');

  const sortedPhotos = useMemo(() => {
    if (!data) return [];
    const imgs = data.files.filter((f) => f.kind === 'geo_image');
    const toTime = (s: string | null) => (s ? new Date(s).getTime() : NaN);
    return [...imgs].sort((a, b) => {
      const av = toTime(a[photoSortKey]);
      const bv = toTime(b[photoSortKey]);
      const aMiss = !Number.isFinite(av);
      const bMiss = !Number.isFinite(bv);
      if (aMiss && bMiss) return 0;
      if (aMiss) return 1;
      if (bMiss) return -1;
      return photoSortDir === 'desc' ? bv - av : av - bv;
    });
  }, [data, photoSortKey, photoSortDir]);

  const pdfFiles = useMemo(() => data?.files.filter((f) => f.kind === 'pdf') ?? [], [data]);
  const historyForActive = useMemo(
    () => (lightbox && data
      ? data.fileHistory.filter((h) => h.kind === lightbox.kind && h.supersededById === lightbox.id)
      : []),
    [data, lightbox],
  );

  useEffect(() => {
    const dlg = dlgRef.current;
    if (!dlg) return;
    if (plazaId != null && !dlg.open) {
      dlg.showModal();
      // Prevent background scroll while modal is open.
      document.body.style.overflow = 'hidden';
    } else if (plazaId == null && dlg.open) {
      dlg.close();
      document.body.style.overflow = '';
    }
    return () => { document.body.style.overflow = ''; };
  }, [plazaId]);

  // Esc + backdrop close via dialog's native 'close' + explicit backdrop click.
  function onDialogClose() { onClose(); }
  function onBackdropClick(e: React.MouseEvent<HTMLDialogElement>) {
    if (e.target === dlgRef.current) onClose();
  }

  const civil = data ? findOpt('civil', data.civilStatusId, filters) : null;
  const layout = data ? findOpt('layout', data.layoutStatusId, filters) : null;
  const si = data ? findOpt('system_integrator', data.siStatusId, filters) : null;
  const notif = data ? findOpt('toll_notification', data.notificationStatusId, filters) : null;
  const op = data ? findOpt('toll_operator', data.operatorStatusId, filters) : null;

  const title = data
    ? (data.plazaCode?.trim() ? data.plazaCode : data.roadName)
    : (loading ? 'Loading…' : '');

  const statusRows: Array<{ key: StatusFieldKey; label: string; value: { label: string | null; tone: string } | null }> = data
    ? [
      { key: 'civil', label: STATUS_FIELD_LABELS.civil, value: civil },
      { key: 'layout', label: STATUS_FIELD_LABELS.layout, value: layout },
      { key: 'system_integrator', label: STATUS_FIELD_LABELS.system_integrator, value: si },
      { key: 'toll_notification', label: STATUS_FIELD_LABELS.toll_notification, value: notif },
      { key: 'toll_operator', label: STATUS_FIELD_LABELS.toll_operator, value: op },
    ]
    : [];

  return (
    <dialog
      ref={dlgRef}
      aria-labelledby="plaza-modal-title"
      className="plaza-modal p-0 rounded-lg w-[min(720px,calc(100vw-32px))] max-h-[90vh] max-w-none bg-card text-ink border border-bord backdrop:bg-black/50"
      onClose={onDialogClose}
      onClick={onBackdropClick}
    >
      <div className="flex flex-col max-h-[90vh]">
        <div className="sticky top-0 bg-header text-white px-5 py-4 flex items-center justify-between">
          <h2 id="plaza-modal-title" className="font-heading font-semibold text-lg truncate">
            {title}
          </h2>
          <button
            onClick={onClose}
            aria-label="Close"
            className="text-white/80 hover:text-white text-xl leading-none"
          >
            ✕
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {data && (
            <>
              {!data.plazaCode?.trim() && (
                <div className="text-sm text-grey">Toll Plaza Code: <span className="font-semibold">{NOT_ASSIGNED}</span></div>
              )}

              <Section title="Location" index={0}>
                <KV k="Road" v={data.roadName} />
                <KV k="SH/Bridge Name" v={data.shName} />
                <KV k="Division" v={data.divisionName} />
                <KV k="Circle" v={data.circleName} />
                <KV k="Agency" v={data.agency} />
                <KV k="Village" v={data.villageName} />
                <KV k="Chainage" v={data.chainageRaw} mono />
                <KV k="Latitude" v={data.latitude} mono />
                <KV k="Longitude" v={data.longitude} mono />
                {data.coordsNeedReview && (
                  <div className="col-span-2 text-xs font-semibold text-warn bg-warn/10 border border-warn/30 rounded px-2 py-1">
                    Coordinates need review
                  </div>
                )}
              </Section>

              <Section title="Road and Plaza" index={1}>
                <KV k="Type of Plaza" v={data.plazaTypeRaw} />
                <KV k="APC" v={data.apc} mono />
                <KV k="Location Finalized" v={data.locationFinalized ?? 'Not updated'} bold />
                <KV k="Road 2 Lane" v={fmtKm(data.roadLen2laneKm)} />
                <KV k="Road >=4 Lane" v={fmtKm(data.roadLen4laneKm)} />
                <KV k="Struct 2 Lane" v={fmtKm(data.structLen2laneKm)} />
                <KV k="Struct >=4 Lane" v={fmtKm(data.structLen4laneKm)} />
                <KV k="Total Road" v={fmtKm(data.roadLenTotalKm)} bold />
                <KV k="Total Structure" v={fmtKm(data.structLenTotalKm)} bold />
                <KV k="Total Length" v={fmtKm(data.totalLenKm)} bold />
                <KV k="Equivalent Length" v={fmtKm(data.equivalentLenKm)} bold />
              </Section>

              <section>
                <h3 className="font-heading font-semibold text-sm uppercase tracking-wide text-grey mb-2">Status</h3>
                <ul className="divide-y divide-bord border border-bord rounded">
                  {statusRows.map((r) => (
                    <li key={r.key} className="flex items-center justify-between gap-4 px-3 py-2.5">
                      <span className="font-semibold text-ink text-sm sm:text-base">{r.label}</span>
                      <StatusPill label={r.value?.label ?? null} tone={r.value?.tone ?? null} />
                    </li>
                  ))}
                </ul>
              </section>

              <section>
                <h3 className="font-heading font-semibold text-sm uppercase tracking-wide text-grey mb-2">Civil Work Sub-phases</h3>
                <ul className="divide-y divide-bord border border-bord rounded">
                  {([
                    ['E/W', data.civilEw],
                    ['GSB', data.civilGsb],
                    ['DLC', data.civilDlc],
                    ['PQC', data.civilPqc],
                  ] as const).map(([label, value]) => (
                    <li key={label} className="flex items-center justify-between gap-4 px-3 py-2.5">
                      <span className="font-semibold text-ink text-sm sm:text-base">{label}</span>
                      <span className="text-base font-bold text-ink break-words text-right max-w-[60%]">
                        {value?.trim() ? value : <span className="font-normal text-grey">{NOT_UPDATED}</span>}
                      </span>
                    </li>
                  ))}
                </ul>
              </section>

              {(data.contractorName || data.contractorContact) && (
                <Section title="System Integrator Contractor details" index={3}>
                  <KV k="Name" v={data.contractorName ?? NOT_ENTERED} />
                  <KV k="Phone" v={data.contractorContact ?? NOT_ENTERED} mono />
                </Section>
              )}

              {/* CR-04: Forest Issues. When Yes, show the full details preserving line breaks. */}
              <section>
                <h3 className="font-heading font-semibold text-sm uppercase tracking-wide text-grey mb-2">Forest Issues</h3>
                <div className="border border-bord rounded px-3 py-2 text-sm space-y-2">
                  <div>
                    <span className="font-semibold">Status: </span>
                    {data.forestIssue ?? <span className="text-grey">Not updated</span>}
                  </div>
                  {data.forestIssue === 'Yes' && (
                    <div>
                      <div className="font-semibold">Forest Issue Details</div>
                      <div className="whitespace-pre-wrap break-words text-sm mt-1">
                        {data.forestIssueText?.trim() ? data.forestIssueText : <span className="text-grey">{DASH}</span>}
                      </div>
                    </div>
                  )}
                </div>
              </section>

              <section>
                <h3 className="font-heading font-semibold text-sm uppercase tracking-wide text-grey mb-2">Remark</h3>
                <div className="border border-bord rounded px-3 py-2 text-sm whitespace-pre-wrap break-words min-h-[2.5rem]">
                  {data.remark?.trim() ? data.remark : <span className="text-grey">—</span>}
                </div>
              </section>

              <section>
                <h3 className="font-heading font-semibold text-sm uppercase tracking-wide text-grey mb-2">
                  Attachments
                </h3>
                {data.files.length === 0 && (
                  <div className="text-sm text-grey">No files uploaded.</div>
                )}

                {sortedPhotos.length > 0 && (
                  <div className="space-y-2 mb-3">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="text-grey font-semibold">Photos ({sortedPhotos.length})</span>
                      <span className="ml-auto flex items-center gap-1.5">
                        <label className="text-grey">Sort by</label>
                        <select
                          value={photoSortKey}
                          onChange={(e) => setPhotoSortKey(e.target.value as 'capturedAt' | 'uploadedAt')}
                          className="px-2 py-1 text-xs border border-bord rounded bg-card"
                        >
                          <option value="capturedAt">Capture date</option>
                          <option value="uploadedAt">Upload date</option>
                        </select>
                        <select
                          value={photoSortDir}
                          onChange={(e) => setPhotoSortDir(e.target.value as 'desc' | 'asc')}
                          className="px-2 py-1 text-xs border border-bord rounded bg-card"
                        >
                          <option value="desc">Newest first</option>
                          <option value="asc">Oldest first</option>
                        </select>
                      </span>
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                      {sortedPhotos.map((f) => (
                        <button
                          key={f.id}
                          type="button"
                          onClick={() => setLightbox(f)}
                          className="text-left border border-bord rounded overflow-hidden hover:bg-page"
                        >
                          <img
                            src={`/api/plazas/${data.id}/files/${f.id}`}
                            alt={f.originalName}
                            className="w-full h-28 object-cover bg-black/5"
                            loading="lazy"
                          />
                          <div className="p-1.5 text-[11px] space-y-0.5">
                            <div className="truncate font-medium">{f.originalName}</div>
                            <div className="text-grey">Captured: {formatShortDate(f.capturedAt)}</div>
                            <div className="text-grey">Uploaded: {formatShortDate(f.uploadedAt)}</div>
                            {/* CR (2026-12-16): read-only description. Only
                                rendered when non-empty so empty tiles don't
                                grow a blank row. Editing lives on the form. */}
                            {f.description && (
                              <div className="text-ink whitespace-pre-wrap break-words pt-1 border-t border-bord/60">
                                {f.description}
                              </div>
                            )}
                          </div>
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {pdfFiles.length > 0 && (
                  <div className="space-y-1.5">
                    {pdfFiles.map((f) => (
                      <a
                        key={f.id}
                        href={`/api/plazas/${data.id}/files/${f.id}?download=1`}
                        download={f.originalName}
                        className="flex items-center justify-between border border-bord rounded px-3 py-2 hover:bg-page"
                      >
                        <span className="truncate">
                          <span className="font-semibold">PDF:</span> {f.originalName}
                        </span>
                        <span className="text-xs text-grey">{(f.sizeBytes / 1024).toFixed(0)} KB</span>
                      </a>
                    ))}
                  </div>
                )}
              </section>
            </>
          )}
          {NOT_UPDATED && null /* keep import alive */}
        </div>

        {data && (
          <div className="sticky bottom-0 bg-card border-t border-bord px-5 py-3 flex gap-2">
            <button
              onClick={() => nav(`/plazas/${data.id}/edit`)}
              className="bg-accent text-white font-semibold px-4 py-2 rounded"
            >
              Edit
            </button>
            <a
              href={`/api/plazas/${data.id}/download`}
              className="border border-bord text-ink font-semibold px-4 py-2 rounded hover:bg-page"
            >
              Download PDF
            </a>
            <a
              href={`/api/plazas/${data.id}/download-all`}
              className="border border-bord text-ink font-semibold px-4 py-2 rounded hover:bg-page"
            >
              Download all (ZIP)
            </a>
            {me?.role === 'admin' && (
              <button
                disabled={deleting}
                onClick={async () => {
                  const label = data.plazaCode ?? data.roadName ?? `#${data.id}`;
                  if (!window.confirm(`Delete plaza "${label}"? This removes the row, its audit history references, and all uploaded files. This cannot be undone.`)) return;
                  try {
                    await deletePlaza(data.id).unwrap();
                    onClose();
                  } catch (e) {
                    window.alert('Delete failed: ' + ((e as { data?: { error?: string } })?.data?.error ?? 'unknown error'));
                  }
                }}
                className="ml-auto border border-bad text-bad font-semibold px-4 py-2 rounded hover:bg-bad hover:text-white disabled:opacity-50"
              >
                {deleting ? 'Deleting…' : 'Delete plaza'}
              </button>
            )}
          </div>
        )}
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

// CR-UI Phase B: each Section in the detail modal cascades in just after the
// dialog's own fade+scale (CSS keyframe at 220 ms). Sections are rendered in
// order so the stagger reads top-to-bottom. The index is passed from each
// Section site so the delay is deterministic.
function Section({ title, children, index = 0 }: {
  title: string;
  children: React.ReactNode;
  index?: number;
}) {
  return (
    <motion.section
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.22, ease: 'easeOut', delay: 0.14 + index * 0.05 }}
    >
      <h3 className="font-heading font-semibold text-sm uppercase tracking-wide text-grey mb-2">{title}</h3>
      <div className="grid grid-cols-2 gap-x-4 gap-y-1.5">{children}</div>
    </motion.section>
  );
}
function KV({ k, v, mono, bold }: { k: string; v: React.ReactNode; mono?: boolean; bold?: boolean }) {
  return (
    <>
      <div className="text-xs text-grey">{k}</div>
      <div className={`text-sm ${mono ? 'num' : ''} ${bold ? 'font-semibold' : ''}`}>{v || '—'}</div>
    </>
  );
}
function fmtKm(v: string | null): string | null {
  if (v == null) return null;
  const n = Number(v);
  return Number.isFinite(n) ? `${n} km` : v;
}

function formatShortDate(s: string | null): string {
  if (!s) return '—';
  const d = new Date(s);
  if (!Number.isFinite(d.getTime())) return '—';
  return d.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: '2-digit' });
}
