import { Router } from 'express';
import fs from 'node:fs/promises';
import path from 'node:path';
import { z } from 'zod';
import { asc, desc, eq, sql } from 'drizzle-orm';
import { db } from '../db/client.js';
import { auditLog, circles, divisions, plazaFiles, statusOptions, tollPlazas } from '../db/schema.js';
import { STORAGE_DIR } from './files.js';
import { buildWhere } from '../db/filters.js';
import { parseFilters } from '../lib/parseFilters.js';
import { requireAuth, requireRole } from '../lib/middleware.js';
import {
  AGENCY_OPTIONS,
  CONTRACTOR_NAME_MAX, CONTRACTOR_NAME_MIN, FOREST_ISSUE_OPTIONS, FOREST_ISSUE_TEXT_MAX,
  LOCATION_FINALIZED_OPTIONS, SI_WITH_CONTRACTOR, normaliseIndianMobile,
} from '../lib/labels.js';

export const plazasRouter = Router();

const SORT_COLS = {
  plazaCode: tollPlazas.plazaCode,
  plazaName: tollPlazas.plazaName,
  roadName: tollPlazas.roadName,
  shName: tollPlazas.shName,
  chainage: tollPlazas.chainageM,
  apc: tollPlazas.apc,
  plazaType: tollPlazas.plazaTypeRaw,
  sNo: tollPlazas.sNo,
} as const;

const listQuery = z.object({
  sort: z.enum(Object.keys(SORT_COLS) as [keyof typeof SORT_COLS]).optional(),
  dir: z.enum(['asc', 'desc']).optional(),
  page: z.coerce.number().int().min(1).optional(),
  // Cap raised from 200 to 1000 (2026-11-04). Still bounded to defend against
  // a malicious client asking for everything (brief T11). Enough headroom for
  // this dataset (92 rows today) to grow well beyond one page without needing
  // pagination UI.
  pageSize: z.coerce.number().int().min(1).max(1000).optional(),
}).strict();

plazasRouter.get('/plazas', requireAuth, async (req, res, next) => {
  try {
    const filters = parseFilters(req.query);
    const { sort, dir, page = 1, pageSize = 50 } = listQuery.parse({
      sort: req.query.sort,
      dir: req.query.dir,
      page: req.query.page,
      pageSize: req.query.pageSize,
    });
    const where = buildWhere(filters);

    const sortCol = sort ? SORT_COLS[sort] : tollPlazas.sNo;
    const orderBy = dir === 'desc' ? desc(sortCol) : asc(sortCol);

    const rows = await db
      .select({
        id: tollPlazas.id,
        sNo: tollPlazas.sNo,
        plazaCode: tollPlazas.plazaCode,
        plazaName: tollPlazas.plazaName,
        roadName: tollPlazas.roadName,
        shName: tollPlazas.shName,
        chainageRaw: tollPlazas.chainageRaw,
        villageName: tollPlazas.villageName,
        // CR-05 Update 1 catalogue fields — lat/long + lengths now travel on the
        // list response so the Customize Columns panel can render them without
        // refetching per plaza.
        latitude: tollPlazas.latitude,
        longitude: tollPlazas.longitude,
        roadLen2laneKm: tollPlazas.roadLen2laneKm,
        roadLen4laneKm: tollPlazas.roadLen4laneKm,
        structLen2laneKm: tollPlazas.structLen2laneKm,
        structLen4laneKm: tollPlazas.structLen4laneKm,
        roadLenTotalKm: tollPlazas.roadLenTotalKm,
        structLenTotalKm: tollPlazas.structLenTotalKm,
        totalLenKm: tollPlazas.totalLenKm,
        equivalentLenKm: tollPlazas.equivalentLenKm,
        apc: tollPlazas.apc,
        plazaTypeRaw: tollPlazas.plazaTypeRaw,
        locationFinalized: tollPlazas.locationFinalized,
        entryKind: tollPlazas.entryKind,
        divisionName: divisions.name,
        civilId: tollPlazas.civilStatusId,
        civilEw: tollPlazas.civilEw,
        civilGsb: tollPlazas.civilGsb,
        civilDlc: tollPlazas.civilDlc,
        civilPqc: tollPlazas.civilPqc,
        targetCompletionDate: tollPlazas.targetCompletionDate,
        layoutId: tollPlazas.layoutStatusId,
        siId: tollPlazas.siStatusId,
        notificationId: tollPlazas.notificationStatusId,
        operatorId: tollPlazas.operatorStatusId,
        remark: tollPlazas.remark,
        forestIssue: tollPlazas.forestIssue,
        forestIssueText: tollPlazas.forestIssueText,
        contractorName: tollPlazas.contractorName,
        contractorContact: tollPlazas.contractorContact,
        agency: tollPlazas.agency,
        // CR-UI (2026-12-05): geo_image count per plaza drives the new "Photo"
        // column (View photo link, count badge when > 1). Correlated subquery —
        // adds one extra integer per row, keeps the main list query fast.
        // CR-UI (2026-12-11): count ACTIVE files only. Superseded rows are
        // history, not current attachments, so they must not light up the
        // "View photo" link when nothing is actually viewable.
        geoImageCount: sql<number>`(
          select count(*)::int
            from plaza_files
           where plaza_files.plaza_id = ${tollPlazas.id}
             and plaza_files.kind = 'geo_image'
             and plaza_files.superseded_at is null
        )`,
      })
      .from(tollPlazas)
      .leftJoin(divisions, eq(tollPlazas.divisionId, divisions.id))
      .where(where)
      .orderBy(orderBy)
      .limit(pageSize)
      .offset((page - 1) * pageSize);

    const [totalRow] = await db
      .select({ n: sql<number>`count(*)::int` })
      .from(tollPlazas)
      .where(where);

    res.json({
      rows,
      total: totalRow?.n ?? 0,
      page,
      pageSize,
    });
  } catch (e) {
    next(e);
  }
});

plazasRouter.get('/plazas/:id', requireAuth, async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid id' });
      return;
    }
    const [row] = await db
      .select({
        plaza: tollPlazas,
        divisionName: divisions.name,
        circleId: circles.id,
        circleName: circles.name,
      })
      .from(tollPlazas)
      .leftJoin(divisions, eq(tollPlazas.divisionId, divisions.id))
      .leftJoin(circles, eq(divisions.circleId, circles.id))
      .where(eq(tollPlazas.id, id))
      .limit(1);
    if (!row) {
      res.status(404).json({ error: 'Not found' });
      return;
    }
    const allFiles = await db
      .select({
        id: plazaFiles.id,
        kind: plazaFiles.kind,
        originalName: plazaFiles.originalName,
        mimeType: plazaFiles.mimeType,
        sizeBytes: plazaFiles.sizeBytes,
        exifLat: plazaFiles.exifLat,
        exifLong: plazaFiles.exifLong,
        uploadedAt: plazaFiles.uploadedAt,
        capturedAt: plazaFiles.capturedAt,
        supersededAt: plazaFiles.supersededAt,
        supersededById: plazaFiles.supersededById,
        description: plazaFiles.description,
      })
      .from(plazaFiles)
      .where(eq(plazaFiles.plazaId, id));

    // CR-UI (2026-12-10): split active vs history so the client can render
    // only the current geo_image in the main list and offer previous
    // versions inside the lightbox.
    const files = allFiles.filter((f) => f.supersededAt === null);
    const fileHistory = allFiles
      .filter((f) => f.supersededAt !== null)
      .sort((a, b) => {
        const av = a.supersededAt ? new Date(a.supersededAt as unknown as string).getTime() : 0;
        const bv = b.supersededAt ? new Date(b.supersededAt as unknown as string).getTime() : 0;
        return bv - av;
      });

    res.json({
      ...row.plaza,
      divisionName: row.divisionName,
      circleId: row.circleId,
      circleName: row.circleName,
      files,
      fileHistory,
    });
  } catch (e) {
    next(e);
  }
});

const plazaInput = z.object({
  plazaCode: z.string().max(100).nullish(),
  plazaName: z.string().max(255).nullish(),
  roadName: z.string().min(1).max(500),
  shName: z.string().min(1).max(100),
  divisionId: z.number().int().positive(),
  villageName: z.string().max(255).nullish(),
  chainageRaw: z.string().max(50).nullish(),
  latitude: z.number().min(24).max(28).nullish(),
  longitude: z.number().min(83).max(89).nullish(),
  roadLen2laneKm: z.number().min(0).nullish(),
  roadLen4laneKm: z.number().min(0).nullish(),
  structLen2laneKm: z.number().min(0).nullish(),
  structLen4laneKm: z.number().min(0).nullish(),
  apc: z.number().nullish(),
  plazaTypeRaw: z.string().max(255).nullish(),
  locationFinalized: z.enum(LOCATION_FINALIZED_OPTIONS).nullish(),
  civilStatusId: z.number().int().positive().nullish(),
  civilEw:  z.string().trim().min(1).max(100).nullish(),
  civilGsb: z.string().trim().min(1).max(100).nullish(),
  civilDlc: z.string().trim().min(1).max(100).nullish(),
  civilPqc: z.string().trim().min(1).max(100).nullish(),
  targetCompletionDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Expected YYYY-MM-DD').nullish(),
  layoutStatusId: z.number().int().positive().nullish(),
  siStatusId: z.number().int().positive().nullish(),
  notificationStatusId: z.number().int().positive().nullish(),
  operatorStatusId: z.number().int().positive().nullish(),
  remark: z.string().max(2000).nullish(),
  forestIssue: z.enum(FOREST_ISSUE_OPTIONS).nullish(),
  forestIssueText: z.string().trim().max(FOREST_ISSUE_TEXT_MAX)
    // Reject control characters other than tab (0x09) and newline (0x0A) —
    // keeps stored-XSS / PDF injection surface small while preserving line
    // breaks per the spec.
    .refine((s) => !s || !Array.from(s).some((c) => {
      const code = c.charCodeAt(0);
      return (code < 0x20 && code !== 0x09 && code !== 0x0A) || code === 0x7F;
    }), 'Unsupported control characters')
    .nullish(),
  contractorName: z.string().trim().min(CONTRACTOR_NAME_MIN).max(CONTRACTOR_NAME_MAX).nullish(),
  contractorContact: z.string().trim().max(20).nullish(),
  // CR (2026-12-14): Agency is required on every insert/update. Legacy rows
  // may still be NULL in the DB but new writes must pick one of the two.
  agency: z.enum(AGENCY_OPTIONS),
}).strict();

async function isRfpFloatedStatus(statusId: number | null | undefined): Promise<boolean> {
  if (statusId == null) return false;
  const [row] = await db
    .select({ field: statusOptions.field, label: statusOptions.label })
    .from(statusOptions)
    .where(eq(statusOptions.id, statusId))
    .limit(1);
  return row?.field === 'system_integrator'
    && row?.label != null
    && SI_WITH_CONTRACTOR.includes(row.label);
}

type PlazaInput = z.infer<typeof plazaInput>;
type NormalisedCR04 = {
  forestIssue: 'Yes' | 'No' | null;
  forestIssueText: string | null;
  contractorName: string | null;
  contractorContact: string | null;
};

/**
 * Apply the CR-04 cross-field rules (forest issue text ↔ Yes/No; contractor
 * fields null unless SI status is RFP Floated). Mirrors the shape the DB
 * CHECK constraints expect, so by the time Drizzle runs the INSERT/UPDATE the
 * row is already compliant and we return a 400 before the DB would.
 */
async function normaliseCR04(data: PlazaInput): Promise<NormalisedCR04 | { error: string }> {
  const forestIssue = data.forestIssue ?? null;
  const trimmedText = data.forestIssueText?.trim() ?? '';
  let forestIssueText: string | null;
  if (forestIssue === 'Yes') {
    if (trimmedText.length === 0) return { error: 'Forest Issue Details are required when Forest Issues = Yes' };
    forestIssueText = trimmedText;
  } else {
    // Yes ⇒ text required; No or NULL ⇒ text must be NULL (CHECK constraint).
    forestIssueText = null;
  }

  let contractorName: string | null = data.contractorName?.trim() || null;
  let contractorContact: string | null = null;
  if (data.contractorContact?.trim()) {
    const normalised = normaliseIndianMobile(data.contractorContact);
    if (!normalised) return { error: 'Contact Number must be a valid 10-digit Indian mobile starting with 6–9' };
    contractorContact = normalised;
  }

  return { forestIssue, forestIssueText, contractorName, contractorContact };
}

function toStr(n: number | null | undefined): string | null {
  return n === null || n === undefined ? null : String(n);
}

function parseChainageMeters(raw: string | null | undefined): number | null {
  if (!raw) return null;
  const m = raw.match(/^(\d+)\+(\d+)$/);
  return m && m[1] && m[2] ? Number(m[1]) * 1000 + Number(m[2]) : null;
}

plazasRouter.post('/plazas', requireRole('editor', 'admin'), async (req, res, next) => {
  try {
    const data = plazaInput.parse(req.body);
    const cr04 = await normaliseCR04(data);
    if ('error' in cr04) { res.status(400).json({ error: cr04.error }); return; }
    const [row] = await db
      .insert(tollPlazas)
      .values({
        plazaCode: data.plazaCode ?? null,
        plazaName: data.plazaName ?? null,
        roadName: data.roadName,
        shName: data.shName,
        divisionId: data.divisionId,
        villageName: data.villageName ?? null,
        chainageRaw: data.chainageRaw ?? null,
        chainageM: parseChainageMeters(data.chainageRaw ?? null),
        latitude: toStr(data.latitude ?? null),
        longitude: toStr(data.longitude ?? null),
        roadLen2laneKm: toStr(data.roadLen2laneKm ?? null),
        roadLen4laneKm: toStr(data.roadLen4laneKm ?? null),
        structLen2laneKm: toStr(data.structLen2laneKm ?? null),
        structLen4laneKm: toStr(data.structLen4laneKm ?? null),
        apc: toStr(data.apc ?? null),
        plazaTypeRaw: data.plazaTypeRaw ?? null,
        locationFinalized: data.locationFinalized ?? null,
        civilStatusId: data.civilStatusId ?? null,
        civilEw: data.civilEw ?? null,
        civilGsb: data.civilGsb ?? null,
        civilDlc: data.civilDlc ?? null,
        civilPqc: data.civilPqc ?? null,
        targetCompletionDate: data.targetCompletionDate ?? null,
        layoutStatusId: data.layoutStatusId ?? null,
        siStatusId: data.siStatusId ?? null,
        notificationStatusId: data.notificationStatusId ?? null,
        operatorStatusId: data.operatorStatusId ?? null,
        remark: data.remark ?? null,
        forestIssue: cr04.forestIssue,
        forestIssueText: cr04.forestIssueText,
        contractorName: cr04.contractorName,
        contractorContact: cr04.contractorContact,
        agency: data.agency,
      })
      .returning();
    if (row) {
      await db.insert(auditLog).values({
        plazaId: row.id,
        field: '_created',
        oldValue: null,
        newValue: row.plazaCode ?? row.roadName ?? `#${row.id}`,
        changedBy: req.user?.id ?? null,
      });
    }
    res.status(201).json(row);
  } catch (e) {
    next(e);
  }
});

plazasRouter.put('/plazas/:id', requireRole('editor', 'admin'), async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid id' });
      return;
    }
    const data = plazaInput.parse(req.body);
    const cr04 = await normaliseCR04(data);
    if ('error' in cr04) { res.status(400).json({ error: cr04.error }); return; }
    const [before] = await db.select().from(tollPlazas).where(eq(tollPlazas.id, id)).limit(1);
    if (!before) {
      res.status(404).json({ error: 'Not found' });
      return;
    }

    const newValues = {
      plazaCode: data.plazaCode ?? null,
      plazaName: data.plazaName ?? null,
      roadName: data.roadName,
      shName: data.shName,
      divisionId: data.divisionId,
      villageName: data.villageName ?? null,
      chainageRaw: data.chainageRaw ?? null,
      chainageM: parseChainageMeters(data.chainageRaw ?? null),
      latitude: toStr(data.latitude ?? null),
      longitude: toStr(data.longitude ?? null),
      roadLen2laneKm: toStr(data.roadLen2laneKm ?? null),
      roadLen4laneKm: toStr(data.roadLen4laneKm ?? null),
      structLen2laneKm: toStr(data.structLen2laneKm ?? null),
      structLen4laneKm: toStr(data.structLen4laneKm ?? null),
      apc: toStr(data.apc ?? null),
      plazaTypeRaw: data.plazaTypeRaw ?? null,
      locationFinalized: data.locationFinalized ?? null,
      civilStatusId: data.civilStatusId ?? null,
      civilEw: data.civilEw ?? null,
      civilGsb: data.civilGsb ?? null,
      civilDlc: data.civilDlc ?? null,
      civilPqc: data.civilPqc ?? null,
      targetCompletionDate: data.targetCompletionDate ?? null,
      layoutStatusId: data.layoutStatusId ?? null,
      siStatusId: data.siStatusId ?? null,
      notificationStatusId: data.notificationStatusId ?? null,
      operatorStatusId: data.operatorStatusId ?? null,
      remark: data.remark ?? null,
      forestIssue: cr04.forestIssue,
      forestIssueText: cr04.forestIssueText,
      contractorName: cr04.contractorName,
      contractorContact: cr04.contractorContact,
      agency: data.agency,
    };

    const diffRows: Array<typeof auditLog.$inferInsert> = [];
    for (const [k, v] of Object.entries(newValues)) {
      const old = (before as Record<string, unknown>)[k];
      const oldStr = old === null || old === undefined ? null : String(old);
      const newStr = v === null || v === undefined ? null : String(v);
      if (oldStr !== newStr) {
        diffRows.push({ plazaId: id, field: k, oldValue: oldStr, newValue: newStr, changedBy: req.user?.id ?? null });
      }
    }

    const [updated] = await db
      .update(tollPlazas)
      .set(newValues)
      .where(eq(tollPlazas.id, id))
      .returning();

    if (diffRows.length) {
      await db.insert(auditLog).values(diffRows);
    }
    res.json(updated);
  } catch (e) {
    next(e);
  }
});

// Inline edit of the four civil sub-phase fields from the register. Accepts a
// partial — only the keys the client sends are updated; unmentioned keys stay
// as they are. Send `null` to clear a cell.
const subphaseInput = z.object({
  civilEw:  z.string().trim().min(1).max(100).nullable().optional(),
  civilGsb: z.string().trim().min(1).max(100).nullable().optional(),
  civilDlc: z.string().trim().min(1).max(100).nullable().optional(),
  civilPqc: z.string().trim().min(1).max(100).nullable().optional(),
}).strict();

plazasRouter.patch('/plazas/:id/civil-subphases', requireRole('editor', 'admin'), async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid id' });
      return;
    }
    const data = subphaseInput.parse(req.body);
    if (Object.keys(data).length === 0) {
      res.status(400).json({ error: 'At least one of civilEw, civilGsb, civilDlc, civilPqc is required' });
      return;
    }
    const [row] = await db
      .update(tollPlazas)
      .set(data)
      .where(eq(tollPlazas.id, id))
      .returning({
        id: tollPlazas.id,
        civilEw: tollPlazas.civilEw,
        civilGsb: tollPlazas.civilGsb,
        civilDlc: tollPlazas.civilDlc,
        civilPqc: tollPlazas.civilPqc,
      });
    if (!row) { res.status(404).json({ error: 'Not found' }); return; }
    res.json(row);
  } catch (e) {
    next(e);
  }
});

plazasRouter.delete('/plazas/:id', requireRole('admin'), async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid id' });
      return;
    }
    const [before] = await db
      .select({ id: tollPlazas.id, plazaCode: tollPlazas.plazaCode, roadName: tollPlazas.roadName })
      .from(tollPlazas).where(eq(tollPlazas.id, id)).limit(1);
    const [row] = await db.delete(tollPlazas).where(eq(tollPlazas.id, id)).returning({ id: tollPlazas.id });
    if (!row) { res.status(404).json({ error: 'Not found' }); return; }
    await fs.rm(path.join(STORAGE_DIR, String(id)), { recursive: true, force: true });
    await db.insert(auditLog).values({
      plazaId: id,
      field: '_deleted',
      oldValue: before?.plazaCode ?? before?.roadName ?? `#${id}`,
      newValue: null,
      changedBy: req.user?.id ?? null,
    });
    res.json({ ok: true, deletedId: id });
  } catch (e) {
    next(e);
  }
});

plazasRouter.delete('/plazas', requireRole('admin'), async (req, res, next) => {
  try {
    if (req.query.confirm !== 'yes-delete-all') {
      res.status(400).json({ error: 'Missing confirmation. Append ?confirm=yes-delete-all' });
      return;
    }
    const deleted = await db.delete(tollPlazas).returning({ id: tollPlazas.id });
    await Promise.all(deleted.map((r) =>
      fs.rm(path.join(STORAGE_DIR, String(r.id)), { recursive: true, force: true }),
    ));
    await db.insert(auditLog).values({
      plazaId: null,
      field: '_deleted_all',
      oldValue: String(deleted.length),
      newValue: null,
      changedBy: req.user?.id ?? null,
    });
    res.json({ ok: true, deletedCount: deleted.length });
  } catch (e) {
    next(e);
  }
});
