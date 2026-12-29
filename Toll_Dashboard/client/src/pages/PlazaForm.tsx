import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { motion, useReducedMotion } from 'motion/react';
import { ApiError, apiMultipart, errorMessage, type PlazaFile } from '../lib/api';
import {
  useGetFiltersQuery,
  useGetPlazaQuery,
  useCreatePlazaMutation,
  useUpdatePlazaMutation,
  useDeletePlazaFileMutation,
  useUpdatePlazaFileMutation,
} from '../store/api';
import { Header } from '../components/Header';
import { ImageLightbox } from '../components/ImageLightbox';
import { dashboardReturnUrl } from '../lib/dashboardReturn';
import {
  AGENCY_OPTIONS,
  CONTRACTOR_NAME_MAX, FOREST_ISSUE_OPTIONS, FOREST_ISSUE_TEXT_MAX, SI_WITH_CONTRACTOR,
  normaliseIndianMobile,
} from '../lib/labels';

type Props = { mode: 'new' | 'edit' };

type FormState = {
  plazaCode: string;
  plazaName: string;
  roadName: string;
  shName: string;
  divisionId: string;
  villageName: string;
  chainageRaw: string;
  latitude: string;
  longitude: string;
  roadLen2laneKm: string;
  roadLen4laneKm: string;
  structLen2laneKm: string;
  structLen4laneKm: string;
  apc: string;
  plazaTypeRaw: string;
  locationFinalized: string;
  civilStatusId: string;
  civilEw: string;
  civilGsb: string;
  civilDlc: string;
  civilPqc: string;
  targetCompletionDate: string;
  layoutStatusId: string;
  siStatusId: string;
  notificationStatusId: string;
  operatorStatusId: string;
  remark: string;
  forestIssue: '' | 'Yes' | 'No';
  forestIssueText: string;
  contractorName: string;
  contractorContact: string;
  agency: '' | 'BSRDC' | 'BRPNNL';
};

const empty: FormState = {
  plazaCode: '', plazaName: '', roadName: '', shName: '', divisionId: '', villageName: '',
  chainageRaw: '', latitude: '', longitude: '',
  roadLen2laneKm: '', roadLen4laneKm: '', structLen2laneKm: '', structLen4laneKm: '',
  apc: '', plazaTypeRaw: '', locationFinalized: '',
  civilStatusId: '', civilEw: '', civilGsb: '', civilDlc: '', civilPqc: '',
  targetCompletionDate: '',
  layoutStatusId: '', siStatusId: '', notificationStatusId: '', operatorStatusId: '',
  remark: '',
  forestIssue: '', forestIssueText: '', contractorName: '', contractorContact: '',
  agency: '',
};

export function PlazaForm({ mode }: Props) {
  const { id } = useParams();
  const nav = useNavigate();
  const [state, setState] = useState<FormState>(empty);
  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  // Create flow sets this once a POST /plazas succeeds, so the form can
  // switch to "edit" layout (enabling the attachments section) before the
  // navigation side-effect lands.
  const [createdId, setCreatedId] = useState<number | null>(null);
  const plazaIdFromRoute = useMemo(
    () => (mode === 'edit' && id ? Number(id) : null),
    [mode, id],
  );
  const plazaId = plazaIdFromRoute ?? createdId;
  const [lightbox, setLightbox] = useState<PlazaFile | null>(null);
  // CR-UI (2026-12-10): photo sort — capture date first (newest), fall back
  // to upload date. Entries with no capture date sort to the bottom.
  const [photoSortKey, setPhotoSortKey] = useState<'capturedAt' | 'uploadedAt'>('capturedAt');
  const [photoSortDir, setPhotoSortDir] = useState<'desc' | 'asc'>('desc');
  const reduced = useReducedMotion();

  // ── Server data via RTK Query ─────────────────────────────────────────
  const filtersQ = useGetFiltersQuery();
  const filters = filtersQ.data ?? null;
  const plazaQ = useGetPlazaQuery(plazaId ?? 0, { skip: plazaId == null });
  const [createPlaza] = useCreatePlazaMutation();
  const [updatePlaza] = useUpdatePlazaMutation();
  const [deletePlazaFileMutation] = useDeletePlazaFileMutation();

  // Files + fileHistory now live in the RTK Query cache. The mutations and
  // the multipart upload trigger refetches that keep this fresh.
  const files: PlazaFile[] = plazaQ.data?.files ?? [];
  const fileHistory: PlazaFile[] = plazaQ.data?.fileHistory ?? [];

  // When the plaza loads (or is refetched after a write), copy its fields
  // into the form state. Guarded by `plazaQ.data?.id` so the effect does not
  // re-populate mid-edit after an unrelated refetch — only when the id changes
  // does the form reset to the server view.
  const loadedPlazaId = plazaQ.data?.id ?? null;
  useEffect(() => {
    const p = plazaQ.data;
    if (!p) return;
    setState({
      plazaCode: p.plazaCode ?? '',
      plazaName: p.plazaName ?? '',
      roadName: p.roadName ?? '',
      shName: p.shName ?? '',
      divisionId: p.divisionId != null ? String(p.divisionId) : '',
      villageName: p.villageName ?? '',
      chainageRaw: p.chainageRaw ?? '',
      latitude: p.latitude ?? '',
      longitude: p.longitude ?? '',
      roadLen2laneKm: p.roadLen2laneKm ?? '',
      roadLen4laneKm: p.roadLen4laneKm ?? '',
      structLen2laneKm: p.structLen2laneKm ?? '',
      structLen4laneKm: p.structLen4laneKm ?? '',
      apc: p.apc ?? '',
      plazaTypeRaw: p.plazaTypeRaw ?? '',
      locationFinalized: p.locationFinalized ?? '',
      civilStatusId: p.civilStatusId != null ? String(p.civilStatusId) : '',
      civilEw: p.civilEw ?? '',
      civilGsb: p.civilGsb ?? '',
      civilDlc: p.civilDlc ?? '',
      civilPqc: p.civilPqc ?? '',
      targetCompletionDate: (p.targetCompletionDate ?? '').slice(0, 10),
      layoutStatusId: p.layoutStatusId != null ? String(p.layoutStatusId) : '',
      siStatusId: p.siStatusId != null ? String(p.siStatusId) : '',
      notificationStatusId: p.notificationStatusId != null ? String(p.notificationStatusId) : '',
      operatorStatusId: p.operatorStatusId != null ? String(p.operatorStatusId) : '',
      remark: p.remark ?? '',
      forestIssue: p.forestIssue ?? '',
      forestIssueText: p.forestIssueText ?? '',
      contractorName: p.contractorName ?? '',
      contractorContact: p.contractorContact ?? '',
      agency: p.agency ?? '',
    });
    // Intentionally only `loadedPlazaId` — refetches on the same row keep
    // in-progress form edits intact (the attachments list still refreshes
    // because `files` reads directly from `plazaQ.data`).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loadedPlazaId]);

  const totals = useMemo(() => {
    const n = (s: string) => (s === '' ? 0 : Number(s) || 0);
    const r2 = n(state.roadLen2laneKm);
    const r4 = n(state.roadLen4laneKm);
    const s2 = n(state.structLen2laneKm);
    const s4 = n(state.structLen4laneKm);
    const roadTotal = r2 + r4;
    const structTotal = s2 + s4;
    const total = roadTotal + structTotal;
    const equivalent = Math.min(r2 + r4 + 10 * (s2 + s4), 5 * total);
    return { roadTotal, structTotal, total, equivalent };
  }, [state]);

  const siIsRfpFloated = useMemo(() => {
    if (!filters || !state.siStatusId) return false;
    const opt = filters.statusOptions.system_integrator
      .find((o) => String(o.id) === state.siStatusId);
    return opt?.label != null && SI_WITH_CONTRACTOR.includes(opt.label);
  }, [filters, state.siStatusId]);

  function validate(): Record<string, string> {
    const e: Record<string, string> = {};
    if (!state.roadName.trim()) e.roadName = 'Required';
    if (!state.shName.trim()) e.shName = 'Required';
    if (!state.divisionId) e.divisionId = 'Required';
    if (!state.agency) e.agency = 'Required';
    for (const k of ['roadLen2laneKm', 'roadLen4laneKm', 'structLen2laneKm', 'structLen4laneKm'] as const) {
      const v = state[k];
      if (v !== '' && Number(v) < 0) e[k] = 'Must be ≥ 0';
    }
    if (state.latitude !== '') {
      const n = Number(state.latitude);
      if (!Number.isFinite(n) || n < 24 || n > 28) e.latitude = 'Expected 24–28 for Bihar';
    }
    if (state.longitude !== '') {
      const n = Number(state.longitude);
      if (!Number.isFinite(n) || n < 83 || n > 89) e.longitude = 'Expected 83–89 for Bihar';
    }
    if (state.forestIssue === 'Yes' && !state.forestIssueText.trim()) {
      e.forestIssueText = 'Required when Forest Issues = Yes';
    }
    if (state.forestIssueText.length > FOREST_ISSUE_TEXT_MAX) {
      e.forestIssueText = `At most ${FOREST_ISSUE_TEXT_MAX} characters`;
    }
    if (siIsRfpFloated) {
      const name = state.contractorName.trim();
      if (name && (name.length < 2 || name.length > CONTRACTOR_NAME_MAX)) {
        e.contractorName = `Must be 2–${CONTRACTOR_NAME_MAX} characters`;
      }
      if (state.contractorContact.trim() && !normaliseIndianMobile(state.contractorContact)) {
        e.contractorContact = 'Enter a 10-digit Indian mobile number starting 6–9';
      }
    }
    return e;
  }

  const valid = Object.keys(validate()).length === 0;

  async function save() {
    const e = validate();
    setErrors(e);
    if (Object.keys(e).length) return;
    setSaving(true);
    const body = {
      plazaCode: state.plazaCode || null,
      plazaName: state.plazaName || null,
      roadName: state.roadName,
      shName: state.shName,
      divisionId: Number(state.divisionId),
      villageName: state.villageName || null,
      chainageRaw: state.chainageRaw || null,
      latitude: state.latitude === '' ? null : Number(state.latitude),
      longitude: state.longitude === '' ? null : Number(state.longitude),
      roadLen2laneKm: state.roadLen2laneKm === '' ? null : Number(state.roadLen2laneKm),
      roadLen4laneKm: state.roadLen4laneKm === '' ? null : Number(state.roadLen4laneKm),
      structLen2laneKm: state.structLen2laneKm === '' ? null : Number(state.structLen2laneKm),
      structLen4laneKm: state.structLen4laneKm === '' ? null : Number(state.structLen4laneKm),
      apc: state.apc === '' ? null : Number(state.apc),
      plazaTypeRaw: state.plazaTypeRaw || null,
      locationFinalized: state.locationFinalized || null,
      civilStatusId: state.civilStatusId ? Number(state.civilStatusId) : null,
      civilEw:  state.civilEw.trim()  || null,
      civilGsb: state.civilGsb.trim() || null,
      civilDlc: state.civilDlc.trim() || null,
      civilPqc: state.civilPqc.trim() || null,
      targetCompletionDate: state.targetCompletionDate || null,
      layoutStatusId: state.layoutStatusId ? Number(state.layoutStatusId) : null,
      siStatusId: state.siStatusId ? Number(state.siStatusId) : null,
      notificationStatusId: state.notificationStatusId ? Number(state.notificationStatusId) : null,
      operatorStatusId: state.operatorStatusId ? Number(state.operatorStatusId) : null,
      remark: state.remark.trim() === '' ? null : state.remark,
      forestIssue: state.forestIssue === '' ? null : state.forestIssue,
      forestIssueText:
        state.forestIssue === 'Yes' && state.forestIssueText.trim() !== ''
          ? state.forestIssueText.trim()
          : null,
      // Server mirrors this rule, but drop the values client-side too so the
      contractorName: state.contractorName.trim() || null,
      contractorContact: state.contractorContact.trim()
        ? normaliseIndianMobile(state.contractorContact)
        : null,
      agency: state.agency,
    };
    try {
      if (mode === 'new') {
        const row = await createPlaza(body).unwrap();
        setCreatedId(row.id);
        nav(`/plazas/${row.id}/edit`, { replace: true });
      } else if (plazaId) {
        await updatePlaza({ id: plazaId, body }).unwrap();
      }
    } catch (err) {
      alert(errorMessage(err, 'Save failed'));
    } finally {
      setSaving(false);
    }
  }

  async function uploadFiles(kind: 'pdf' | 'geo_image', incoming: File[]) {
    if (!plazaId) {
      alert('Save the plaza first before uploading files.');
      return;
    }
    // CR-UI (2026-12-11): sequential uploads so the per-file OCR pass on the
    // server doesn't queue up in parallel (tesseract is single-threaded per
    // worker). Any individual failure surfaces its own alert; successful
    // files already saved on the server stay saved.
    const failures: string[] = [];
    for (const file of incoming) {
      const fd = new FormData();
      fd.append('kind', kind);
      fd.append('file', file);
      try {
        await apiMultipart(`/plazas/${plazaId}/files`, fd);
      } catch (err) {
        if (err instanceof ApiError && err.status === 401) throw err;
        failures.push(`${file.name}: ${err instanceof Error ? err.message : 'Upload failed'}`);
      }
    }
    if (failures.length) alert(failures.join('\n'));
    // Multipart upload bypasses RTK Query — refetch the plaza so the
    // files + fileHistory reflected on the Attachments panel are fresh.
    plazaQ.refetch();
  }

  async function deleteFile(fileId: number) {
    if (!plazaId) return;
    try {
      await deletePlazaFileMutation({ plazaId, fileId }).unwrap();
      // No manual file-list surgery — the mutation invalidates Plaza:id
      // and the useGetPlazaQuery hook refetches automatically.
    } catch {
      /* 401 already handled by the shared base-query interceptor */
    }
  }

  // CR-UI (2026-12-10): memoised photo list for the attachments grid.
  // Sorted by user choice; null capture dates always drop to the bottom
  // so photos with no EXIF date remain visible but deprioritised.
  const sortedPhotos = useMemo(() => {
    const imgs = files.filter((f) => f.kind === 'geo_image');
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
  }, [files, photoSortKey, photoSortDir]);

  const pdfFiles = useMemo(() => files.filter((f) => f.kind === 'pdf'), [files]);
  const historyForActive = useMemo(
    () => (lightbox
      ? fileHistory.filter((h) => h.kind === lightbox.kind && h.supersededById === lightbox.id)
      : []),
    [fileHistory, lightbox],
  );

  if (!filters) {
    return (
      <div className="min-h-full">
        <Header dataAsOf={null} />
        <div className="max-w-4xl mx-auto px-4 py-10 space-y-4">
          <div className="skeleton h-28 rounded-2xl glass" />
          <div className="skeleton h-64 rounded-2xl glass" />
          <div className="skeleton h-48 rounded-2xl glass" />
        </div>
      </div>
    );
  }

  const set = (k: keyof FormState) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
    setState({ ...state, [k]: e.target.value });

  const sectionMotion = reduced
    ? {}
    : {
        initial: { opacity: 0, y: 14 },
        whileInView: { opacity: 1, y: 0 },
        viewport: { once: true, margin: '-40px' },
        transition: { duration: 0.35, ease: [0.16, 1, 0.3, 1] },
      };

  let step = 0;
  const nextStep = () => ++step;

  return (
    <div className="min-h-full pb-28">
      <Header dataAsOf={null} />

      {/* Hero banner — gradient matches the brand burgundy→crimson used elsewhere. */}
      <div
        className="relative overflow-hidden"
        style={{
          background:
            'linear-gradient(120deg, #8F1238 0%, #B51F45 55%, #2563EB 140%)',
        }}
      >
        <div className="absolute inset-0 pointer-events-none opacity-30"
          style={{
            backgroundImage:
              'radial-gradient(circle at 20% 20%, rgba(255,255,255,0.35), transparent 42%), radial-gradient(circle at 80% 70%, rgba(255,255,255,0.18), transparent 46%)',
          }}
        />
        <div className="relative max-w-4xl mx-auto px-4 py-8 text-white">
          <button
            onClick={() => nav(dashboardReturnUrl())}
            className="inline-flex items-center gap-1 text-sm text-white/85 hover:text-white transition"
          >
            <span aria-hidden>←</span> Back to dashboard
          </button>
          <div className="mt-2 flex items-center gap-3">
            <div className="h-10 w-10 rounded-lg bg-white/15 backdrop-blur flex items-center justify-center text-lg">
              {mode === 'new' ? '✦' : '✎'}
            </div>
            <div>
              <h1 className="font-heading text-2xl md:text-3xl font-bold leading-tight">
                {mode === 'new' ? 'Add toll plaza' : `Edit toll plaza #${plazaId ?? ''}`}
              </h1>
              <p className="text-sm text-white/80 mt-0.5">
                {mode === 'new'
                  ? 'Capture identification, location, lengths and status in one place.'
                  : 'Update plaza details and manage attached documents.'}
              </p>
            </div>
          </div>
        </div>
      </div>

      <main className="max-w-4xl mx-auto px-4 py-8">
        <FormSection step={nextStep()} title="Identification" caption="Core identity of the plaza" motionProps={sectionMotion}>
          <Field label="Toll Plaza Code"><input className={inputCls} value={state.plazaCode} onChange={set('plazaCode')} /></Field>
          <Field label="Name of Toll Plaza"><input className={inputCls} value={state.plazaName} onChange={set('plazaName')} /></Field>
          <Field label="Name of Road" required error={errors.roadName}><input className={inputCls + errorCls(errors.roadName)} value={state.roadName} onChange={set('roadName')} /></Field>
          <Field label="SH/Bridge Name" required error={errors.shName}><input className={inputCls + errorCls(errors.shName)} value={state.shName} onChange={set('shName')} placeholder="e.g. SH-85 or Bridge" /></Field>
          <Field label="Division" required error={errors.divisionId}>
            <select className={inputCls + errorCls(errors.divisionId)} value={state.divisionId} onChange={set('divisionId')}>
              <option value="">Select…</option>
              {filters.divisions.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
            </select>
          </Field>
          {/* CR (2026-12-14): explicit Agency selector (BSRDC / BRPNNL).
              Required on every save; legacy rows in the DB may still be
              NULL and must pick a value before their next edit lands. */}
          <Field label="Agency" required error={errors.agency}>
            <select className={inputCls + errorCls(errors.agency)} value={state.agency} onChange={set('agency')}>
              <option value="">Select…</option>
              {AGENCY_OPTIONS.map((a) => <option key={a} value={a}>{a}</option>)}
            </select>
          </Field>
          <Field label="Village Name"><input className={inputCls} value={state.villageName} onChange={set('villageName')} /></Field>
          <Field label="Chainage (km+m)"><input className={inputCls} value={state.chainageRaw} onChange={set('chainageRaw')} placeholder="13+800" /></Field>
        </FormSection>

        <FormSection step={nextStep()} title="Location" caption="GPS coordinates (Bihar bounds: 24–28°N, 83–89°E)" motionProps={sectionMotion}>
          <Field label="Latitude" error={errors.latitude}><input className={inputCls + errorCls(errors.latitude)} value={state.latitude} onChange={set('latitude')} inputMode="decimal" /></Field>
          <Field label="Longitude" error={errors.longitude}><input className={inputCls + errorCls(errors.longitude)} value={state.longitude} onChange={set('longitude')} inputMode="decimal" /></Field>
        </FormSection>

        <FormSection step={nextStep()} title="Lengths" caption="Totals are computed automatically" motionProps={sectionMotion}>
          <Field label="Road 2 Lane (km)"><input className={inputCls} value={state.roadLen2laneKm} onChange={set('roadLen2laneKm')} inputMode="decimal" /></Field>
          <Field label="Road ≥4 Lane (km)"><input className={inputCls} value={state.roadLen4laneKm} onChange={set('roadLen4laneKm')} inputMode="decimal" /></Field>
          <Field label="Structure >60m 2 Lane (km)"><input className={inputCls} value={state.structLen2laneKm} onChange={set('structLen2laneKm')} inputMode="decimal" /></Field>
          <Field label="Structure >60m ≥4 Lane (km)"><input className={inputCls} value={state.structLen4laneKm} onChange={set('structLen4laneKm')} inputMode="decimal" /></Field>
          <div className="md:col-span-2 grid grid-cols-2 md:grid-cols-4 gap-3 mt-1">
            <MetricTile label="Road total" value={totals.roadTotal.toFixed(3)} unit="km" />
            <MetricTile label="Structure total" value={totals.structTotal.toFixed(3)} unit="km" />
            <MetricTile label="Total length" value={totals.total.toFixed(3)} unit="km" />
            <MetricTile label="Equivalent" value={totals.equivalent.toFixed(3)} unit="km" highlight />
          </div>
        </FormSection>

        <FormSection step={nextStep()} title="Plaza" caption="Classification and planning fields" motionProps={sectionMotion}>
          <Field label="Type of Plaza">
            <select className={inputCls} value={state.plazaTypeRaw} onChange={set('plazaTypeRaw')}>
              <option value="">Not specified</option>
              {filters.plazaTypes
                .filter((t) => t.type !== 'Not specified')
                .map((t) => (
                  <option key={t.type} value={t.type}>{t.type}</option>
                ))}
            </select>
          </Field>
          <Field label="APC"><input className={inputCls} value={state.apc} onChange={set('apc')} inputMode="decimal" /></Field>
          <Field label="Location Finalized">
            <select className={inputCls} value={state.locationFinalized} onChange={set('locationFinalized')}>
              <option value="">Not updated</option>
              {filters.locationFinalizedOptions.map((o) => (
                <option key={o} value={o}>{o}</option>
              ))}
            </select>
          </Field>
        </FormSection>

        <FormSection step={nextStep()} title="Statuses" caption="Current stage of each workstream" motionProps={sectionMotion}>
          <StatusSelect label="Civil Work" value={state.civilStatusId} opts={filters.statusOptions.civil} onChange={set('civilStatusId')} />
          <Field label="E/W"><input className={inputCls} value={state.civilEw}  maxLength={100} onChange={set('civilEw')}  placeholder="Free text (e.g. Done, 80%)" /></Field>
          <Field label="GSB"><input className={inputCls} value={state.civilGsb} maxLength={100} onChange={set('civilGsb')} placeholder="Free text" /></Field>
          <Field label="DLC"><input className={inputCls} value={state.civilDlc} maxLength={100} onChange={set('civilDlc')} placeholder="Free text" /></Field>
          <Field label="PQC"><input className={inputCls} value={state.civilPqc} maxLength={100} onChange={set('civilPqc')} placeholder="Free text" /></Field>
          <Field label="Target Date of Completion"><input type="date" className={inputCls} value={state.targetCompletionDate} onChange={set('targetCompletionDate')} /></Field>
          <StatusSelect label="Layout" value={state.layoutStatusId} opts={filters.statusOptions.layout} onChange={set('layoutStatusId')} />
          <StatusSelect label="System Integrator" value={state.siStatusId} opts={filters.statusOptions.system_integrator} onChange={set('siStatusId')} />
          {siIsRfpFloated && (
            <>
              <Field label="Name of Contractor" error={errors.contractorName}>
                <input
                  className={inputCls + errorCls(errors.contractorName)}
                  value={state.contractorName}
                  onChange={(e) => setState({ ...state, contractorName: e.target.value })}
                  maxLength={CONTRACTOR_NAME_MAX}
                  autoComplete="off"
                />
              </Field>
              <Field label="Contact Number" error={errors.contractorContact}>
                <input
                  className={inputCls + errorCls(errors.contractorContact)}
                  value={state.contractorContact}
                  onChange={(e) => setState({ ...state, contractorContact: e.target.value })}
                  inputMode="tel"
                  autoComplete="off"
                  placeholder="10-digit Indian mobile"
                />
              </Field>
            </>
          )}
          <StatusSelect label="Toll Notification" value={state.notificationStatusId} opts={filters.statusOptions.toll_notification} onChange={set('notificationStatusId')} />
          <StatusSelect label="Toll Operator" value={state.operatorStatusId} opts={filters.statusOptions.toll_operator} onChange={set('operatorStatusId')} />
        </FormSection>

        <FormSection step={nextStep()} title="Forest Issues" caption="Flag environmental clearance concerns" motionProps={sectionMotion}>
          <Field label="Forest Issues">
            <select
              className={inputCls}
              value={state.forestIssue}
              onChange={(e) => setState({
                ...state,
                forestIssue: e.target.value as FormState['forestIssue'],
                // Clearing to No / blank: keep the text in memory so the user
                // doesn't lose their typing until the save actually clears it.
              })}
            >
              <option value="">Not recorded</option>
              {FOREST_ISSUE_OPTIONS.map((o) => (
                <option key={o} value={o}>{o}</option>
              ))}
            </select>
          </Field>
          {state.forestIssue === 'Yes' && (
            <Field label={`Details (${state.forestIssueText.length}/${FOREST_ISSUE_TEXT_MAX})`} error={errors.forestIssueText}>
              <textarea
                className={`${inputCls} min-h-[96px]${errorCls(errors.forestIssueText)}`}
                value={state.forestIssueText}
                onChange={(e) => setState({ ...state, forestIssueText: e.target.value })}
                maxLength={FOREST_ISSUE_TEXT_MAX}
                aria-live="polite"
                required
              />
            </Field>
          )}
        </FormSection>

        <FormSection step={nextStep()} title="Remark" caption="Anything else worth noting" motionProps={sectionMotion}>
          <div className="md:col-span-2">
            <label className="block text-xs font-semibold text-grey mb-1.5 tracking-wide uppercase">Remark</label>
            <textarea
              className={`${inputCls} min-h-[112px]`}
              value={state.remark}
              onChange={(e) => setState({ ...state, remark: e.target.value })}
              maxLength={2000}
              placeholder="Free-text notes for this plaza"
            />
            <div className="mt-1 text-[11px] text-grey text-right">{state.remark.length}/2000</div>
          </div>
        </FormSection>

        <FormSection step={nextStep()} title="Attachments" caption="PDF documents and geo-tagged images" motionProps={sectionMotion}>
          {!plazaId && (
            <div className="md:col-span-2 rounded-xl border border-dashed border-bord glass-soft px-4 py-6 text-base text-grey text-center">
              Save the plaza first to enable attachments.
            </div>
          )}
          {plazaId && (
            <>
              <FileUploader
                label="PDF document"
                accept="application/pdf"
                onFiles={(fs) => uploadFiles('pdf', fs)}
                icon="📄"
              />
              <FileUploader
                label="Geolocation image"
                accept="image/jpeg,image/png"
                onFiles={(fs) => uploadFiles('geo_image', fs)}
                icon="📍"
                multiple
              />

              {/* CR-UI (2026-12-10): geo_image gallery — thumbnail grid with
                  sort controls. PDFs continue to show as a simple list below. */}
              {sortedPhotos.length > 0 && (
                <div className="md:col-span-2 space-y-2">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="text-grey font-semibold uppercase tracking-wide">
                      Photos ({sortedPhotos.length})
                    </span>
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
                      <div key={f.id} className="relative group border border-bord rounded-xl overflow-hidden glass-soft flex flex-col">
                        <button
                          type="button"
                          onClick={() => setLightbox(f)}
                          className="block w-full text-left"
                        >
                          <img
                            src={`/api/plazas/${plazaId}/files/${f.id}`}
                            alt={f.originalName}
                            className="w-full h-32 object-cover bg-black/5"
                            loading="lazy"
                          />
                          <div className="p-2 text-[11px] space-y-0.5">
                            <div className="truncate font-medium text-ink">{f.originalName}</div>
                            <div className="text-grey">Captured: {formatShortDate(f.capturedAt)}</div>
                            <div className="text-grey">Uploaded: {formatShortDate(f.uploadedAt)}</div>
                          </div>
                        </button>
                        {/* CR (2026-12-16): per-photo description. On-blur save
                            — matches the form's own autosave model (user
                            commits by clicking away). Submitting the form
                            itself is handled by the big Save button. */}
                        {plazaId && (
                          <PhotoDescriptionInput
                            plazaId={plazaId}
                            fileId={f.id}
                            initial={f.description}
                          />
                        )}
                        <button
                          type="button"
                          onClick={() => deleteFile(f.id)}
                          aria-label={`Delete ${f.originalName}`}
                          className="absolute top-1.5 right-1.5 opacity-0 group-hover:opacity-100 focus:opacity-100 bg-bad/90 text-white text-[11px] font-semibold rounded px-2 py-1 transition"
                        >
                          Delete
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {pdfFiles.length > 0 && (
                <div className="md:col-span-2 space-y-2">
                  {pdfFiles.map((f) => (
                    <div
                      key={f.id}
                      className="group flex items-center justify-between gap-3 glass-soft rounded-xl px-3 py-2.5 hover:brightness-110 transition"
                    >
                      <div className="min-w-0 flex items-center gap-2">
                        <span className="shrink-0 h-8 w-8 rounded-lg bg-white/30 dark:bg-white/10 flex items-center justify-center text-base">
                          📄
                        </span>
                        <div className="min-w-0">
                          <div className="truncate text-sm font-medium">{f.originalName}</div>
                          <div className="text-[11px] text-grey">{(f.sizeBytes / 1024).toFixed(0)} KB</div>
                        </div>
                      </div>
                      <div className="flex items-center gap-3">
                        <a
                          href={`/api/plazas/${plazaId}/files/${f.id}?download=1`}
                          download={f.originalName}
                          className="text-xs text-accent font-semibold hover:underline"
                        >
                          Download
                        </a>
                        <button
                          onClick={() => deleteFile(f.id)}
                          className="shrink-0 text-bad text-sm font-semibold opacity-80 hover:opacity-100"
                        >
                          Delete
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </>
          )}
        </FormSection>
      </main>

      {lightbox && plazaId && (
        <ImageLightbox
          plazaId={plazaId}
          file={lightbox}
          history={historyForActive}
          onClose={() => setLightbox(null)}
        />
      )}

      {/* Sticky action bar — stays reachable while scrolling a long form. */}
      <div className="fixed bottom-0 left-0 right-0 z-30 border-t border-bord glass-strong">
        <div className="max-w-4xl mx-auto px-4 py-3 flex items-center justify-between gap-3">
          <div className="text-xs text-grey hidden sm:block">
            {valid ? 'Ready to save' : 'Fill in required fields to continue'}
          </div>
          <div className="flex gap-2 ml-auto">
            <button
              onClick={() => nav(dashboardReturnUrl())}
              className="px-5 py-2.5 rounded-xl glass-soft text-ink font-bold hover:brightness-110 transition"
            >
              Cancel
            </button>
            <motion.button
              whileHover={reduced ? undefined : { scale: 1.02 }}
              whileTap={reduced ? undefined : { scale: 0.98 }}
              onClick={save}
              disabled={!valid || saving}
              className="text-white font-semibold px-6 py-2 rounded-lg shadow-sm disabled:opacity-50 disabled:cursor-not-allowed transition"
              style={{
                background:
                  !valid || saving
                    ? '#2563EB'
                    : 'linear-gradient(90deg, #8F1238 0%, #B51F45 55%, #2563EB 140%)',
              }}
            >
              {saving ? 'Saving…' : mode === 'new' ? 'Create plaza' : 'Save changes'}
            </motion.button>
          </div>
        </div>
      </div>
    </div>
  );
}

// Base control class — global CSS already gives inputs/selects their glass fill
// and focus ring. We just supply width + padding here.
const inputCls = 'w-full px-3 py-3 text-base';

function errorCls(err?: string) {
  return err ? ' !border-bad focus:!ring-bad/25 focus:!border-bad' : '';
}

type SectionMotion = Record<string, unknown>;

function FormSection({
  step, title, caption, children, motionProps,
}: {
  step: number;
  title: string;
  caption?: string;
  children: React.ReactNode;
  motionProps: SectionMotion;
}) {
  return (
    <motion.section
      {...motionProps}
      className="glass rounded-2xl p-5 md:p-6 mb-4 hover:brightness-[1.02] transition"
    >
      <header className="flex items-start gap-3 mb-4">
        <div
          className="shrink-0 h-8 w-8 rounded-full flex items-center justify-center text-white text-sm font-bold"
          style={{ background: 'linear-gradient(135deg, #8F1238 0%, #2563EB 120%)' }}
        >
          {step}
        </div>
        <div className="min-w-0">
          <h2 className="font-heading font-bold text-ink text-lg leading-tight">{title}</h2>
          {caption && <p className="text-xs text-grey mt-0.5">{caption}</p>}
        </div>
      </header>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">{children}</div>
    </motion.section>
  );
}

function Field({
  label, required, error, children,
}: {
  label: string;
  required?: boolean;
  error?: string;
  children: React.ReactNode;
}) {
  return (
    <div>
      <label className="block text-xs font-semibold text-grey mb-1.5 tracking-wide uppercase">
        {label}
        {required && <span className="text-bad ml-0.5">*</span>}
      </label>
      {children}
      {error && (
        <div className="text-xs text-bad mt-1 flex items-center gap-1">
          <span aria-hidden>⚠</span> {error}
        </div>
      )}
    </div>
  );
}

function MetricTile({
  label, value, unit, highlight,
}: {
  label: string;
  value: string;
  unit?: string;
  highlight?: boolean;
}) {
  return (
    <div
      className={
        'rounded-lg border px-3 py-2.5 ' +
        (highlight
          ? 'border-accent/30 bg-accent/5'
          : 'border-bord glass-soft')
      }
    >
      <div className="text-[10px] uppercase tracking-wide text-grey font-semibold">{label}</div>
      <div className="num font-bold text-ink text-lg leading-tight mt-0.5">
        {value}
        {unit && <span className="text-xs text-grey font-medium ml-1">{unit}</span>}
      </div>
    </div>
  );
}

function StatusSelect({
  label, value, opts, onChange,
}: {
  label: string;
  value: string;
  opts: Array<{ id: number; label: string }>;
  onChange: (e: React.ChangeEvent<HTMLSelectElement>) => void;
}) {
  return (
    <Field label={label}>
      <select className={inputCls} value={value} onChange={onChange}>
        <option value="">Not updated</option>
        {opts.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
      </select>
    </Field>
  );
}

function formatShortDate(s: string | null): string {
  if (!s) return '—';
  const d = new Date(s);
  if (!Number.isFinite(d.getTime())) return '—';
  return d.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: '2-digit' });
}

function FileUploader({
  label, accept, onFiles, icon, multiple,
}: {
  label: string;
  accept: string;
  // CR-UI (2026-12-11): always receives an array so multi-select works the
  // same as single-select for the parent. Single uploads deliver a one-item
  // array.
  onFiles: (files: File[]) => void;
  icon: string;
  multiple?: boolean;
}) {
  return (
    <Field label={label}>
      <label
        className="group cursor-pointer flex items-center gap-3 rounded-xl border border-dashed border-bord glass-soft px-4 py-4 hover:border-accent hover:bg-accent/10 transition"
      >
        <span className="h-10 w-10 rounded-lg glass-soft flex items-center justify-center text-lg">
          {icon}
        </span>
        <span className="text-sm text-grey">
          <span className="font-semibold text-ink">Click to upload</span>
          {' '}or drag {multiple ? 'files' : 'a file'}
          <br />
          <span className="text-[11px]">{accept.replaceAll(',', ', ')}</span>
          {multiple && (
            <>
              <br />
              <span className="text-[11px] text-accent">Select multiple to upload in one go</span>
            </>
          )}
        </span>
        <input
          type="file"
          accept={accept}
          multiple={multiple}
          onChange={(e) => {
            const files = Array.from(e.target.files ?? []);
            if (files.length) onFiles(files);
            e.target.value = '';
          }}
          className="sr-only"
        />
      </label>
    </Field>
  );
}

// Per-photo description field. Local state during typing so the form doesn't
// re-render every tile on each keystroke; on blur we compare against the
// value the server last confirmed (`baseline`) and fire the mutation only
// when it actually changed. The `saved` flash is a brief visual ack so the
// user knows the blur did write to the server.
const PHOTO_DESCRIPTION_MAX = 500;
function PhotoDescriptionInput({
  plazaId, fileId, initial,
}: {
  plazaId: number;
  fileId: number;
  initial: string | null;
}) {
  const [value, setValue] = useState<string>(initial ?? '');
  // Baseline mirrors what the server last accepted. Starts at `initial`
  // and advances after each successful save, so re-blurring without
  // further edits is a no-op.
  const [baseline, setBaseline] = useState<string>(initial ?? '');
  const [status, setStatus] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [updatePlazaFile] = useUpdatePlazaFileMutation();

  // Re-sync when a refetch brings a different server value (e.g. another
  // tab edited it). If the local edit already differs, we keep the local
  // value so the user's in-progress text isn't clobbered.
  useEffect(() => {
    const next = initial ?? '';
    if (next !== baseline) {
      setBaseline(next);
      if (value === baseline) setValue(next);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initial]);

  async function commit() {
    const trimmed = value.trim();
    if (trimmed === baseline.trim()) return;
    setStatus('saving');
    setErrorMsg(null);
    try {
      await updatePlazaFile({
        plazaId,
        fileId,
        description: trimmed === '' ? null : trimmed,
      }).unwrap();
      setBaseline(trimmed);
      setStatus('saved');
      // Quiet the "saved" flash after a beat.
      setTimeout(() => setStatus((s) => (s === 'saved' ? 'idle' : s)), 1600);
    } catch (err) {
      setErrorMsg(errorMessage(err, 'Could not save description'));
      setStatus('error');
    }
  }

  return (
    <div className="px-2 pb-2">
      <label className="sr-only" htmlFor={`photo-desc-${fileId}`}>
        Description for photo
      </label>
      <textarea
        id={`photo-desc-${fileId}`}
        value={value}
        onChange={(e) => setValue(e.target.value.slice(0, PHOTO_DESCRIPTION_MAX))}
        onBlur={commit}
        placeholder="Add a brief description…"
        rows={2}
        maxLength={PHOTO_DESCRIPTION_MAX}
        className="w-full resize-none rounded-md border border-bord bg-white/40 dark:bg-white/[0.06] text-[12px] text-ink placeholder:text-grey/80 px-2 py-1 focus:outline-none focus:ring-1 focus:ring-accent/50 focus:border-accent/60"
      />
      <div className="flex items-center justify-between text-[10px] mt-0.5 min-h-[14px]">
        <span
          className={
            status === 'saved' ? 'text-good'
              : status === 'saving' ? 'text-grey'
              : status === 'error' ? 'text-bad' : 'text-grey/70'
          }
        >
          {status === 'saving' ? 'Saving…'
            : status === 'saved' ? 'Saved'
            : status === 'error' ? (errorMsg ?? 'Error')
            : ''}
        </span>
        <span className="text-grey/70 num">{value.length}/{PHOTO_DESCRIPTION_MAX}</span>
      </div>
    </div>
  );
}
