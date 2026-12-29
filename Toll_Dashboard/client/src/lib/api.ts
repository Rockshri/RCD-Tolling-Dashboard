export type StatusOption = { id: number; label: string; tone: string };
export type Zone = { id: number; name: string };
export type Circle = { id: number; name: string; zoneId: number | null };
export type Division = { id: number; name: string; zoneId: number | null; circleId: number | null };

export type FiltersResponse = {
  zones: Zone[];
  circles: Circle[];
  divisions: Division[];
  statusOptions: {
    civil: StatusOption[];
    layout: StatusOption[];
    system_integrator: StatusOption[];
    toll_notification: StatusOption[];
    toll_operator: StatusOption[];
  };
  plazaTypes: Array<{ type: string; n: number }>;
  locationFinalizedOptions: readonly string[];
  // CR (2026-12-14): owning-agency vocabulary, surfaced so the Agency filter
  // and form dropdowns stay in sync with the server's AGENCY_OPTIONS.
  agencyOptions: readonly string[];
};

export type CardRow = { statusId: number | null; label: string | null; tone: string | null; n: number };
export type KpiBundle = {
  // `plazas` counts every plaza matching the filter (kept for the invariant
  // that card totals, table total and `plazas` agree). `tollPlazas`, `bsrdc`
  // and `brpnnl` all EXCLUDE rows whose Status of Civil Work tone is
  // 'not_feasible' (CR-03 Update 6 + CR-06 Edit 2). A blank civil status is
  // still counted. CR-06 Edit 1 removed `divisions` — the Division card no
  // longer appears in the strip.
  plazas: number;
  tollPlazas: number;
  notFeasible: number;
  bsrdc: number;
  brpnnl: number;
};

export type SummaryResponse = {
  kpis: KpiBundle;
  totalKpis: KpiBundle;
  cards: Array<{ field: string; rows: CardRow[] }>;
  dataAsOf: string | null;
};

export type PlazaRow = {
  id: number;
  sNo: number | null;
  plazaCode: string | null;
  plazaName: string | null;
  roadName: string;
  shName: string | null;
  chainageRaw: string | null;
  villageName: string | null;
  latitude: string | null;
  longitude: string | null;
  roadLen2laneKm: string | null;
  roadLen4laneKm: string | null;
  structLen2laneKm: string | null;
  structLen4laneKm: string | null;
  roadLenTotalKm: string | null;
  structLenTotalKm: string | null;
  totalLenKm: string | null;
  equivalentLenKm: string | null;
  apc: string | null;
  plazaTypeRaw: string | null;
  locationFinalized: string | null;
  entryKind: string | null;
  divisionName: string | null;
  civilId: number | null;
  civilEw: string | null;
  civilGsb: string | null;
  civilDlc: string | null;
  civilPqc: string | null;
  targetCompletionDate: string | null;
  layoutId: number | null;
  siId: number | null;
  notificationId: number | null;
  operatorId: number | null;
  remark: string | null;
  forestIssue: 'Yes' | 'No' | null;
  forestIssueText: string | null;
  contractorName: string | null;
  contractorContact: string | null;
  // CR (2026-12-14): owning agency (BSRDC | BRPNNL). May still be null on
  // legacy rows until they've been edited post-upgrade.
  agency: 'BSRDC' | 'BRPNNL' | null;
  // CR-UI (2026-12-05): number of geo_image attachments; 0 when nothing uploaded.
  geoImageCount: number;
};

export type PlazasResponse = {
  rows: PlazaRow[];
  total: number;
  page: number;
  pageSize: number;
};

export type PlazaDetail = {
  id: number;
  sNo: number | null;
  plazaCode: string | null;
  plazaName: string | null;
  roadName: string;
  shName: string | null;
  entryKind: string | null;
  divisionId: number | null;
  divisionName: string | null;
  circleId: number | null;
  circleName: string | null;
  villageName: string | null;
  chainageRaw: string | null;
  chainageM: number | null;
  latitude: string | null;
  longitude: string | null;
  coordsNeedReview: boolean;
  roadLen2laneKm: string | null;
  roadLen4laneKm: string | null;
  structLen2laneKm: string | null;
  structLen4laneKm: string | null;
  roadLenTotalKm: string | null;
  structLenTotalKm: string | null;
  totalLenKm: string | null;
  equivalentLenKm: string | null;
  apc: string | null;
  plazaTypeRaw: string | null;
  locationFinalized: string | null;
  civilStatusId: number | null;
  civilEw: string | null;
  civilGsb: string | null;
  civilDlc: string | null;
  civilPqc: string | null;
  targetCompletionDate: string | null;
  layoutStatusId: number | null;
  siStatusId: number | null;
  notificationStatusId: number | null;
  operatorStatusId: number | null;
  remark: string | null;
  forestIssue: 'Yes' | 'No' | null;
  forestIssueText: string | null;
  contractorName: string | null;
  contractorContact: string | null;
  agency: 'BSRDC' | 'BRPNNL' | null;
  files: PlazaFile[];
  // CR-UI (2026-12-10): previous versions of files that were replaced by a
  // newer upload. Always `supersededAt !== null` and sorted newest-replaced
  // first. Empty when nothing has ever been replaced on this plaza.
  fileHistory: PlazaFile[];
};

// CR-UI (2026-12-10): one row of plaza_files. `capturedAt` is the EXIF
// DateTimeOriginal of the photo (null when EXIF is stripped); `supersededAt`
// marks replaced versions.
export type PlazaFile = {
  id: number;
  kind: 'pdf' | 'geo_image';
  originalName: string;
  mimeType: string;
  sizeBytes: number;
  exifLat: string | null;
  exifLong: string | null;
  uploadedAt: string;
  capturedAt: string | null;
  supersededAt: string | null;
  supersededById: number | null;
  // CR (2026-12-16): free-text annotation shown below each photo tile on
  // the PlazaForm edit page and read-only in the detail modal. Null when
  // the uploader hasn't written one yet.
  description: string | null;
};

export class ApiError extends Error {
  constructor(public status: number, message: string, public requestId?: string) {
    super(message);
  }
}

type Listener = () => void;
const unauthorisedListeners = new Set<Listener>();
export function onUnauthorised(fn: Listener) {
  unauthorisedListeners.add(fn);
  return () => unauthorisedListeners.delete(fn);
}
// Exposed so RTK Query's baseQuery (store/api.ts) and anything else that
// receives a 401 outside this wrapper can fire the same listeners. Keeps
// one registry for every auth-expired code path in the client.
export function notifyUnauthorised(): void {
  unauthorisedListeners.forEach((f) => f());
}

// Normalise any error (Error | FetchBaseQueryError | random) to a human
// string, preferring the server's `{ error }` body when present. Used by
// every page that catches a mutation `.unwrap()` rejection — the shape of
// the rejection depends on which path produced it, so one helper hides it.
export function errorMessage(err: unknown, fallback: string): string {
  if (
    typeof err === 'object' &&
    err &&
    'data' in err &&
    typeof (err as { data?: { error?: unknown } }).data?.error === 'string'
  ) {
    return (err as { data: { error: string } }).data.error;
  }
  if (err instanceof Error) return err.message;
  return fallback;
}

export async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`/api${path}`, {
    credentials: 'include',
    ...init,
    headers: { 'Content-Type': 'application/json', ...(init?.headers ?? {}) },
  });
  return handleResponse<T>(res);
}

// Same contract as `api` but for multipart/FormData bodies. Crucially we do
// NOT set a Content-Type header — the browser must set the multipart boundary
// itself. Still routes 401s through the shared `onUnauthorised` broadcaster
// so a stale session at upload time sends the user back to login.
export async function apiMultipart<T>(
  path: string,
  body: FormData,
  init?: Omit<RequestInit, 'body' | 'headers'>,
): Promise<T> {
  const res = await fetch(`/api${path}`, {
    method: 'POST',
    credentials: 'include',
    ...init,
    body,
  });
  return handleResponse<T>(res);
}

async function handleResponse<T>(res: Response): Promise<T> {
  if (res.status === 401) {
    notifyUnauthorised();
    throw new ApiError(401, 'Not authenticated');
  }
  if (!res.ok) {
    let msg = res.statusText;
    try {
      const body = await res.json();
      msg = body?.error ?? msg;
    } catch { /* ignore */ }
    throw new ApiError(res.status, msg);
  }
  if (res.status === 204) return undefined as T;
  return res.json() as Promise<T>;
}

export type Me = { id: number; username: string; role: 'viewer' | 'editor' | 'admin'; mustChangePassword: boolean };

// CR-09: System Integrator works dashboard shape. One `activities` entry per
// column (ordered by sortOrder), one `rows` entry per plaza. `values` only
// contains cells that have text — missing key means empty.
export type SiActivity = {
  key: string;
  label: string;
  sortOrder: number;
};
export type SiWorkRow = {
  id: number;
  sNo: number | null;
  plazaCode: string | null;
  plazaName: string | null;
  roadName: string;
  division: string | null;
  // Extra identity columns picked in CR-09 Q5 (Circle + Agency).
  circle: string | null;
  agency: 'BSRDC' | 'BRPNNL' | null;
  // Read-only snapshot of the existing "Status of System Integrator"
  // field, shown next to the activity cells.
  siStatusLabel: string | null;
  values: Record<string, string>;
};
export type SiWorksResponse = {
  activities: SiActivity[];
  rows: SiWorkRow[];
  latestUpdate: string | null;
};

export function qs(obj: Record<string, string | number | undefined>): string {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined && v !== '' && v !== null) p.set(k, String(v));
  }
  const s = p.toString();
  return s ? `?${s}` : '';
}
