import { count, eq, sql } from 'drizzle-orm';
import { db } from './client.js';
import { buildWhere, Filters } from './filters.js';
import { statusOptions, tollPlazas } from './schema.js';

const cardColumns = {
  civil: tollPlazas.civilStatusId,
  layout: tollPlazas.layoutStatusId,
  system_integrator: tollPlazas.siStatusId,
  toll_notification: tollPlazas.notificationStatusId,
  toll_operator: tollPlazas.operatorStatusId,
} as const;

export type CardField = keyof typeof cardColumns;

export async function getCharts(filters: Filters) {
  const where = buildWhere(filters);
  // IMPORTANT: do NOT alias toll_plazas. buildWhere() emits "toll_plazas"."col"
  // references, so an alias here would make Postgres reject every filtered query.
  const typeMix = await db.execute(sql`
    select coalesce(nullif(toll_plazas.plaza_type_raw, ''), 'Not specified') as type,
           count(*)::int as n
    from toll_plazas
    ${where ? sql`where ${where}` : sql``}
    group by type
    order by n desc
  `);

  // CR-06: plaza count per Circle (with its Zone), for the dashboard
  // "Plazas by Circle" chart. Groups by the division's circle; plazas whose
  // division has no circle assigned fall into the "Unassigned" row so you
  // can spot backfill gaps instead of silently dropping them.
  const perCircle = await db.execute(sql`
    select coalesce(c.id, 0)                 as circle_id,
           coalesce(c.name, 'Unassigned')    as circle_name,
           coalesce(z.name, '—')             as zone_name,
           count(*)::int                     as n
    from toll_plazas
    left join divisions d on d.id = toll_plazas.division_id
    left join circles   c on c.id = d.circle_id
    left join zones     z on z.id = c.zone_id
    ${where ? sql`where ${where}` : sql``}
    group by c.id, c.name, z.name
    order by n desc, circle_name
  `);

  return {
    typeMix: typeMix.rows as Array<{ type: string; n: number }>,
    perCircle: perCircle.rows as Array<{
      circle_id: number;
      circle_name: string;
      zone_name: string;
      n: number;
    }>,
  };
}

// Builds the full KPI aggregation. Factored out so we can call it once with the
// active filters (`kpis`) and once without (`totalKpis`) in getSummary().
// CR-03 (2026-11-18): removed roadKm/structureKm/locationFinalized KPIs; added
// `tollPlazas` which excludes rows whose Status of Civil Work is Not Feasible.
// CR-06 edit 1 (2026-12-02): removed the `divisions` KPI (Division card gone
// from the strip); the `GET /filters` list of divisions is unchanged so the
// Division filter still works.
// CR-06 edit 2 (2026-12-02): BSRDC and BRPNNL now exclude rows whose Status of
// Civil Work tone is 'not_feasible'. `IS DISTINCT FROM` (not `<>`) keeps rows
// with a NULL civil status in the count — a blank civil status is NOT
// treated as Not Feasible. All three counts (tollPlazas, bsrdc, brpnnl) share
// the same "Not Feasible = Civil Work tone" rule so they can't disagree.
// `plazas` still counts every row for the table-total invariant.
//
// CR (2026-12-14): BSRDC/BRPNNL now read the explicit `agency` column
// (added in migration 0015). The old derivation (sh_name ilike 'SH-%' /
// = 'bridge') assumed every SH is BSRDC and every bridge is BRPNNL —
// that assumption was wrong in practice. Rows whose agency is still NULL
// (legacy data) contribute to neither card until manually updated.
function kpiSelect() {
  const notFeasibleCivil = sql`${statusOptions.tone} is distinct from 'not_feasible'`;
  return db
    .select({
      plazas: count(),
      tollPlazas: sql<number>`(count(*) filter (where ${notFeasibleCivil}))::int`,
      notFeasible: sql<number>`(count(*) filter (where ${statusOptions.tone} = 'not_feasible'))::int`,
      bsrdc: sql<number>`(count(*) filter (where ${tollPlazas.agency} = 'BSRDC' and ${notFeasibleCivil}))::int`,
      brpnnl: sql<number>`(count(*) filter (where ${tollPlazas.agency} = 'BRPNNL' and ${notFeasibleCivil}))::int`,
    })
    .from(tollPlazas)
    .leftJoin(statusOptions, eq(tollPlazas.civilStatusId, statusOptions.id));
}

type RawKpis = Awaited<ReturnType<typeof kpiSelect>>[number];
function toKpis(k: RawKpis | undefined) {
  return {
    plazas: Number(k?.plazas ?? 0),
    tollPlazas: Number(k?.tollPlazas ?? 0),
    notFeasible: Number(k?.notFeasible ?? 0),
    bsrdc: Number(k?.bsrdc ?? 0),
    brpnnl: Number(k?.brpnnl ?? 0),
  };
}

export async function getSummary(filters: Filters) {
  const where = buildWhere(filters);

  // Filtered KPIs (respect every active filter) — power the lower strip.
  // Unfiltered KPIs (headline totals) — power the "Totals" strip shown above.
  //   - locationFinalized: plazas whose Location Finalized = 'Yes'.
  //   - bsrdc:  State-Highway entries (sh_name matches 'SH-...').
  //   - brpnnl: Bridge entries (sh_name = 'Bridge', case-insensitive).
  const [kpis] = await kpiSelect().where(where);
  const [totalKpisRow] = await kpiSelect();

  const cards = await Promise.all(
    (Object.entries(cardColumns) as [CardField, (typeof cardColumns)[CardField]][]).map(
      async ([field, col]) => ({
        field,
        rows: await db
          .select({ statusId: col, label: statusOptions.label, tone: statusOptions.tone, n: count() })
          .from(tollPlazas)
          .leftJoin(statusOptions, eq(col, statusOptions.id))
          .where(where)
          .groupBy(col, statusOptions.label, statusOptions.tone),
      }),
    ),
  );

  const [dataAsOf] = await db
    .select({ at: sql<string | null>`max(${tollPlazas.updatedAt})::text` })
    .from(tollPlazas);

  return {
    kpis: toKpis(kpis),
    totalKpis: toKpis(totalKpisRow),
    cards,
    dataAsOf: dataAsOf?.at ?? null,
  };
}
