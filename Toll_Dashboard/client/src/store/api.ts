// RTK Query API slice — the server-data boundary for the SPA.
//
// Every /api read goes through here so caching, 401 handling and tag-based
// invalidation live in one place. The legacy `api` / `apiMultipart` wrappers
// in src/lib/api.ts stay for the few call sites that are still raw (file
// uploads, auth flow) — the next migration groups retire them.

import { createApi, fetchBaseQuery, type BaseQueryFn, type FetchArgs, type FetchBaseQueryError } from '@reduxjs/toolkit/query/react';
import type {
  FiltersResponse,
  Me,
  PlazaDetail,
  PlazasResponse,
  SiWorksResponse,
  SummaryResponse,
} from '../lib/api';
import { notifyUnauthorised } from '../lib/api';

// Mirrors the inline type in Charts.tsx so callers get the same shape.
// perDivision is on the server response but unused today (kept optional).
export type PerCircleRow = {
  circle_id: number;
  circle_name: string;
  zone_name: string;
  n: number;
};
export type ChartsResponse = {
  perDivision?: Array<{ division: string; civil_label: string; tone: string; n: number }>;
  typeMix: Array<{ type: string; n: number }>;
  perCircle: PerCircleRow[];
};

// Response of `/plazas-by-type?type=<label>&...filters`. Used by the modal
// inside Charts.tsx when the user drills into a slice of the type-mix bar.
export type PlazasByTypeResponse = {
  type: string;
  rows: Array<{
    id: number;
    plazaCode: string | null;
    roadName: string;
    divisionName: string | null;
  }>;
};

// Admin view row — mirrors the shape returned by GET /admin/users and used
// locally by src/pages/AdminUsers.tsx. Kept here so both producer (RTK
// Query) and consumer (the page) agree on the type.
export type AdminUser = {
  id: number;
  username: string;
  email: string | null;
  role: 'viewer' | 'editor' | 'admin';
  disabled: boolean;
  mustChangePassword: boolean;
  createdAt: string;
  lastLoginAt: string | null;
};

export type CreateUserInput = {
  username: string;
  email?: string;
  password: string;
  role: AdminUser['role'];
};

export type AuditLogRow = {
  id: number;
  plazaId: number | null;
  field: string | null;
  oldValue: string | null;
  newValue: string | null;
  changedBy: number | null;
  changedAt: string;
  username: string | null;
  plazaCode: string | null;
  plazaRoadName: string | null;
};

export type PatchUserInput = {
  email?: string;
  role?: AdminUser['role'];
  disabled?: boolean;
};

// Dashboard filter params land here. Values are optional strings so
// undefined/empty entries get dropped by fetchBaseQuery's URLSearchParams
// serialiser — matches the behaviour of the old `qs()` helper.
export type FilterParams = Partial<Record<string, string | number | undefined>>;

// Base query: same-origin fetch, send the session cookie, fire the shared
// 401 broadcaster so the AuthProvider clears `me` and redirects to login.
const rawBaseQuery = fetchBaseQuery({
  baseUrl: '/api',
  credentials: 'include',
});

const baseQuery: BaseQueryFn<string | FetchArgs, unknown, FetchBaseQueryError> = async (
  args,
  apiCtx,
  extraOptions,
) => {
  const result = await rawBaseQuery(args, apiCtx, extraOptions);
  if (result.error && result.error.status === 401) {
    notifyUnauthorised();
  }
  return result;
};

export const api = createApi({
  reducerPath: 'api',
  baseQuery,
  // Tag taxonomy — each entity gets one tag, plus a 'LIST' id for collections
  // so a mutation can invalidate the whole list without a per-row sweep.
  tagTypes: ['Filters', 'Summary', 'Plazas', 'Plaza', 'Charts', 'Users', 'Me', 'AuditLog', 'SiWorks'],
  endpoints: (builder) => ({
    getFilters: builder.query<FiltersResponse, void>({
      query: () => '/filters',
      providesTags: ['Filters'],
    }),

    getSummary: builder.query<SummaryResponse, FilterParams | void>({
      query: (params) => ({ url: '/summary', params: params ?? {} }),
      providesTags: ['Summary'],
    }),

    getCharts: builder.query<ChartsResponse, FilterParams | void>({
      query: (params) => ({ url: '/charts', params: params ?? {} }),
      providesTags: ['Charts'],
    }),

    getPlazas: builder.query<PlazasResponse, FilterParams | void>({
      query: (params) => ({ url: '/plazas', params: params ?? {} }),
      // Tag the list PLUS each row by id so a single-plaza mutation can
      // invalidate exactly its row and the list.
      providesTags: (result) =>
        result
          ? [
              { type: 'Plazas' as const, id: 'LIST' },
              ...result.rows.map((r) => ({ type: 'Plaza' as const, id: r.id })),
            ]
          : [{ type: 'Plazas' as const, id: 'LIST' }],
    }),

    // Not used by the Dashboard migration today, but declared so later
    // screens (PlazaForm, PlazaDetailModal) can switch over without
    // re-defining the endpoint.
    getPlaza: builder.query<PlazaDetail, number>({
      query: (id) => `/plazas/${id}`,
      providesTags: (_r, _e, id) => [{ type: 'Plaza', id }],
    }),

    // Drill-down modal inside Charts: a slice of the type-mix bar lists the
    // plazas of that type, honouring the active filters.
    getPlazasByType: builder.query<PlazasByTypeResponse, FilterParams & { type: string }>({
      query: (params) => ({ url: '/plazas-by-type', params }),
      providesTags: ['Plazas'],
    }),

    // ── Plaza mutations ─────────────────────────────────────────────────
    // Body shape mirrors the zod `plazaInput` schema on the server. Typed
    // loosely here on purpose: the form component owns the shape and the
    // server rejects anything unexpected (now that plazaInput is .strict()).
    createPlaza: builder.mutation<{ id: number }, Record<string, unknown>>({
      query: (body) => ({ url: '/plazas', method: 'POST', body }),
      // A new plaza can change every chart, card, KPI and the list — sweep
      // the broad tags. No Plaza:id invalidation (the row did not exist).
      invalidatesTags: ['Plazas', 'Summary', 'Charts'],
    }),
    updatePlaza: builder.mutation<PlazaDetail, { id: number; body: Record<string, unknown> }>({
      query: ({ id, body }) => ({ url: `/plazas/${id}`, method: 'PUT', body }),
      invalidatesTags: (_r, _e, { id }) => [
        { type: 'Plaza', id },
        { type: 'Plazas', id: 'LIST' },
        'Summary',
        'Charts',
      ],
    }),
    deletePlazaFile: builder.mutation<void, { plazaId: number; fileId: number }>({
      query: ({ plazaId, fileId }) => ({
        url: `/plazas/${plazaId}/files/${fileId}`,
        method: 'DELETE',
      }),
      invalidatesTags: (_r, _e, { plazaId }) => [
        { type: 'Plaza', id: plazaId },
        // geo_image count on the row changes, so the list caches it.
        { type: 'Plazas', id: 'LIST' },
      ],
    }),
    // CR (2026-12-16): patch metadata on a single file. Only `description`
    // is editable today; expanding this later is a schema change, not an
    // endpoint change. Invalidates the parent Plaza so the modal re-reads
    // the fresh description from the server without manual refetch.
    updatePlazaFile: builder.mutation<void, { plazaId: number; fileId: number; description: string | null }>({
      query: ({ plazaId, fileId, description }) => ({
        url: `/plazas/${plazaId}/files/${fileId}`,
        method: 'PATCH',
        body: { description },
      }),
      invalidatesTags: (_r, _e, { plazaId }) => [{ type: 'Plaza', id: plazaId }],
    }),
    updatePlazaSubphases: builder.mutation<
      { id: number; civilEw: string | null; civilGsb: string | null; civilDlc: string | null; civilPqc: string | null },
      { id: number; patch: Partial<{ civilEw: string | null; civilGsb: string | null; civilDlc: string | null; civilPqc: string | null }> }
    >({
      query: ({ id, patch }) => ({
        url: `/plazas/${id}/civil-subphases`,
        method: 'PATCH',
        body: patch,
      }),
      invalidatesTags: (_r, _e, { id }) => [
        { type: 'Plaza', id },
        { type: 'Plazas', id: 'LIST' },
      ],
    }),
    deletePlaza: builder.mutation<{ ok: true; deletedId: number }, number>({
      query: (id) => ({ url: `/plazas/${id}`, method: 'DELETE' }),
      invalidatesTags: (_r, _e, id) => [
        { type: 'Plaza', id },
        { type: 'Plazas', id: 'LIST' },
        'Summary',
        'Charts',
      ],
    }),
    deleteAllPlazas: builder.mutation<{ ok: true; deletedCount: number }, void>({
      query: () => ({ url: '/plazas', method: 'DELETE', params: { confirm: 'yes-delete-all' } }),
      invalidatesTags: ['Plazas', 'Plaza', 'Summary', 'Charts'],
    }),

    // ── Admin users ────────────────────────────────────────────────────
    getAdminUsers: builder.query<{ users: AdminUser[] }, void>({
      query: () => '/admin/users',
      providesTags: (result) =>
        result
          ? [
              { type: 'Users' as const, id: 'LIST' },
              ...result.users.map((u) => ({ type: 'Users' as const, id: u.id })),
            ]
          : [{ type: 'Users' as const, id: 'LIST' }],
    }),
    createUser: builder.mutation<AdminUser, CreateUserInput>({
      query: (body) => ({ url: '/admin/users', method: 'POST', body }),
      invalidatesTags: [{ type: 'Users', id: 'LIST' }],
    }),
    patchUser: builder.mutation<AdminUser, { id: number; body: PatchUserInput }>({
      query: ({ id, body }) => ({ url: `/admin/users/${id}`, method: 'PATCH', body }),
      invalidatesTags: (_r, _e, { id }) => [
        { type: 'Users', id },
        { type: 'Users', id: 'LIST' },
      ],
    }),
    getAuditLog: builder.query<
      { rows: AuditLogRow[]; total: number; page: number; pageSize: number },
      { page?: number; pageSize?: number } | void
    >({
      query: (p) => ({ url: '/admin/audit-log', params: p ?? {} }),
      providesTags: ['AuditLog'],
    }),
    resetUserPassword: builder.mutation<void, { id: number; newPassword: string }>({
      query: ({ id, newPassword }) => ({
        url: `/admin/users/${id}/reset-password`,
        method: 'POST',
        body: { newPassword },
      }),
      // Resetting a password drops the target's sessions on the server. No
      // cache entry here depends on sessions, so no invalidation needed.
    }),

    // ── Auth flow ──────────────────────────────────────────────────────
    // GET /auth/me returns the current user. Used by AuthProvider on mount
    // and after login/logout/password-change to reflect session state.
    getMe: builder.query<{ user: Me }, void>({
      query: () => '/auth/me',
      providesTags: ['Me'],
    }),
    login: builder.mutation<{ user: Me }, { username: string; password: string }>({
      query: (body) => ({ url: '/auth/login', method: 'POST', body }),
      invalidatesTags: ['Me'],
    }),
    logout: builder.mutation<void, void>({
      query: () => ({ url: '/auth/logout', method: 'POST' }),
      // Nothing else needs to invalidate — the AuthProvider resets the
      // store with api.util.resetApiState() so every cached /api response
      // goes away with the session.
    }),
    changePassword: builder.mutation<void, { currentPassword: string; newPassword: string }>({
      query: (body) => ({ url: '/auth/change-password', method: 'POST', body }),
      // Server rotates the session id; the cookie refresh means the next
      // /auth/me fetches a fresh row. Invalidate Me so AuthProvider picks
      // the mustChangePassword flag flip.
      invalidatesTags: ['Me'],
    }),
    forgotPassword: builder.mutation<void, { email: string }>({
      query: (body) => ({ url: '/auth/forgot-password', method: 'POST', body }),
    }),
    resetPassword: builder.mutation<void, { token: string; newPassword: string }>({
      query: (body) => ({ url: '/auth/reset-password', method: 'POST', body }),
    }),

    // ── SI works (CR-09) ────────────────────────────────────────────────
    getSiWorks: builder.query<SiWorksResponse, void>({
      query: () => '/si/works',
      providesTags: ['SiWorks'],
    }),
    updateSiWork: builder.mutation<
      { plazaId: number; values: Record<string, string> },
      { plazaId: number; values: Record<string, string | null> }
    >({
      query: ({ plazaId, values }) => ({
        url: `/si/works/${plazaId}`,
        method: 'PATCH',
        body: { values },
      }),
      invalidatesTags: ['SiWorks'],
    }),
  }),
});

export const {
  useGetFiltersQuery,
  useGetSummaryQuery,
  useGetChartsQuery,
  useGetPlazasQuery,
  useGetPlazaQuery,
  useGetPlazasByTypeQuery,
  useCreatePlazaMutation,
  useUpdatePlazaMutation,
  useDeletePlazaFileMutation,
  useUpdatePlazaFileMutation,
  useDeletePlazaMutation,
  useUpdatePlazaSubphasesMutation,
  useDeleteAllPlazasMutation,
  useGetAdminUsersQuery,
  useCreateUserMutation,
  usePatchUserMutation,
  useResetUserPasswordMutation,
  useGetAuditLogQuery,
  useGetMeQuery,
  useLoginMutation,
  useLogoutMutation,
  useChangePasswordMutation,
  useForgotPasswordMutation,
  useResetPasswordMutation,
  useGetSiWorksQuery,
  useUpdateSiWorkMutation,
} = api;
