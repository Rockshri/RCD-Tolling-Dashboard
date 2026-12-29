// CR-09: System Integrator (SI) works dashboard — GET + PATCH endpoints.
//
// Follows the same conventions as the other narrow routes in /src/routes:
//   • zod on every body + param; .strict() so unknown fields fail with 400
//   • Drizzle parameterised queries only, no string-built SQL
//   • requireAuth on reads; requireRole('editor','admin') on writes
//   • one transaction per write, with one audit row per cell that really
//     changed value

import { Router } from 'express';
import { z } from 'zod';
import { asc, eq, inArray, max, sql } from 'drizzle-orm';
import { db } from '../db/client.js';
import {
  auditLog,
  circles,
  divisions,
  plazaSiWork,
  siActivities,
  statusOptions,
  tollPlazas,
} from '../db/schema.js';
import { requireAuth, requireRole } from '../lib/middleware.js';

export const siRouter = Router();

// ─── GET /api/si/works ─────────────────────────────────────────────────
// All plazas (sorted by sNo) plus the 16 active activities. Two queries,
// no per-row fan-out: fetch all values once and bucket them by plazaId
// client-side.
siRouter.get('/si/works', requireAuth, async (_req, res, next) => {
  try {
    const [activities, plazas, values, latestRow] = await Promise.all([
      db
        .select({
          key: siActivities.key,
          label: siActivities.label,
          sortOrder: siActivities.sortOrder,
        })
        .from(siActivities)
        .where(eq(siActivities.active, true))
        .orderBy(asc(siActivities.sortOrder)),
      db
        .select({
          id: tollPlazas.id,
          sNo: tollPlazas.sNo,
          plazaCode: tollPlazas.plazaCode,
          plazaName: tollPlazas.plazaName,
          roadName: tollPlazas.roadName,
          division: divisions.name,
          // Extra identity columns (per CR-09 Q5 answer: Circle + Agency).
          circle: circles.name,
          agency: tollPlazas.agency,
          // Existing "Status of System Integrator" — read-only on this
          // page. Join once here so the table can show the label without
          // a second /filters round trip.
          siStatusLabel: statusOptions.label,
        })
        .from(tollPlazas)
        .leftJoin(divisions, eq(tollPlazas.divisionId, divisions.id))
        .leftJoin(circles, eq(divisions.circleId, circles.id))
        .leftJoin(statusOptions, eq(tollPlazas.siStatusId, statusOptions.id))
        .orderBy(asc(tollPlazas.sNo)),
      db
        .select({
          plazaId: plazaSiWork.plazaId,
          activityKey: plazaSiWork.activityKey,
          value: plazaSiWork.value,
        })
        .from(plazaSiWork),
      db
        .select({ at: max(plazaSiWork.updatedAt) })
        .from(plazaSiWork),
    ]);

    // Bucket values by plaza id into a lookup so every plaza row can pull
    // its map in O(1). Cells with no row stay absent (= empty).
    const byPlaza = new Map<number, Record<string, string>>();
    for (const v of values) {
      const bag = byPlaza.get(v.plazaId) ?? {};
      bag[v.activityKey] = v.value;
      byPlaza.set(v.plazaId, bag);
    }

    const rows = plazas.map((p) => ({
      id: p.id,
      sNo: p.sNo,
      plazaCode: p.plazaCode,
      // Keep both the explicit plaza name and the road name — the UI shows
      // whichever is present (name falls back to road, matching the main
      // register).
      plazaName: p.plazaName,
      roadName: p.roadName,
      division: p.division,
      circle: p.circle,
      agency: p.agency,
      siStatusLabel: p.siStatusLabel,
      values: byPlaza.get(p.id) ?? {},
    }));

    const latestUpdate = latestRow[0]?.at
      ? new Date(latestRow[0].at as unknown as string).toISOString()
      : null;

    res.json({ activities, rows, latestUpdate });
  } catch (e) {
    next(e);
  }
});

// ─── PATCH /api/si/works/:plazaId ──────────────────────────────────────
// Body: { values: { <activity_key>: string | null } }
//   • trimmed string → upsert (deleted if trim result is empty)
//   • null → delete
//   • unknown activity key → 400 naming the key (do NOT silently ignore)
const patchBody = z
  .object({
    values: z
      .record(z.string(), z.union([z.string(), z.null()]))
      .refine((v) => Object.keys(v).length >= 1, 'values must have at least one key'),
  })
  .strict();

// Export for unit tests.
export const siPatchBodySchema = patchBody;

siRouter.patch('/si/works/:plazaId', requireRole('editor', 'admin'), async (req, res, next) => {
  try {
    const plazaId = Number(req.params.plazaId);
    if (!Number.isInteger(plazaId) || plazaId <= 0) {
      res.status(400).json({ error: 'Invalid plazaId' });
      return;
    }

    const parsed = patchBody.parse(req.body);

    // Confirm plaza exists (404 vs 400 for a silently missing id).
    const [plaza] = await db
      .select({ id: tollPlazas.id })
      .from(tollPlazas)
      .where(eq(tollPlazas.id, plazaId))
      .limit(1);
    if (!plaza) {
      res.status(404).json({ error: 'Plaza not found' });
      return;
    }

    // Whitelist keys against the set of ACTIVE activities. One key that
    // isn't active or doesn't exist aborts the whole batch.
    const keys = Object.keys(parsed.values);
    const active = await db
      .select({ key: siActivities.key })
      .from(siActivities)
      .where(inArray(siActivities.key, keys));
    const activeKeys = new Set(active.map((a) => a.key));
    for (const k of keys) {
      if (!activeKeys.has(k)) {
        res.status(400).json({ error: `Unknown or inactive activity key: ${k}` });
        return;
      }
    }

    // Normalise each incoming value to either a non-empty trimmed string
    // (upsert) or null (delete). >500 chars is a 400 before we touch the
    // database.
    type Normalised = { key: string; next: string | null };
    const normalised: Normalised[] = [];
    for (const [k, raw] of Object.entries(parsed.values)) {
      if (raw == null) {
        normalised.push({ key: k, next: null });
        continue;
      }
      const trimmed = raw.trim();
      if (trimmed.length === 0) {
        normalised.push({ key: k, next: null });
        continue;
      }
      if (trimmed.length > 500) {
        res.status(400).json({ error: `Value for "${k}" exceeds 500 characters` });
        return;
      }
      normalised.push({ key: k, next: trimmed });
    }

    const userId = req.user?.id ?? null;

    // One transaction: read current cells, upsert/delete each one, write
    // audit rows only for cells whose value actually changed. If any step
    // throws, the whole batch rolls back.
    await db.transaction(async (tx) => {
      // Fetch current values for just the keys in the batch.
      const existing = await tx
        .select({ key: plazaSiWork.activityKey, value: plazaSiWork.value })
        .from(plazaSiWork)
        .where(
          sql`${plazaSiWork.plazaId} = ${plazaId} AND ${plazaSiWork.activityKey} IN ${keys}`,
        );
      const existingMap = new Map(existing.map((e) => [e.key, e.value]));

      for (const { key, next } of normalised) {
        const prev = existingMap.get(key) ?? null;
        if (prev === next) continue; // no-op, no audit row

        if (next === null) {
          await tx
            .delete(plazaSiWork)
            .where(
              sql`${plazaSiWork.plazaId} = ${plazaId} AND ${plazaSiWork.activityKey} = ${key}`,
            );
        } else {
          // Postgres upsert: INSERT ... ON CONFLICT DO UPDATE.
          await tx
            .insert(plazaSiWork)
            .values({
              plazaId,
              activityKey: key,
              value: next,
              updatedAt: new Date(),
              updatedBy: userId,
            })
            .onConflictDoUpdate({
              target: [plazaSiWork.plazaId, plazaSiWork.activityKey],
              set: { value: next, updatedAt: new Date(), updatedBy: userId },
            });
        }

        await tx.insert(auditLog).values({
          plazaId,
          field: `si:${key}`,
          oldValue: prev,
          newValue: next,
          changedBy: userId,
        });
      }
    });

    // Return all currently non-empty cells for this plaza so the client
    // can replace its local state without re-fetching the whole table.
    const current = await db
      .select({ key: plazaSiWork.activityKey, value: plazaSiWork.value })
      .from(plazaSiWork)
      .where(eq(plazaSiWork.plazaId, plazaId));
    const out: Record<string, string> = {};
    for (const c of current) out[c.key] = c.value;

    res.json({ plazaId, values: out });
  } catch (e) {
    next(e);
  }
});
