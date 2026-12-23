import { Router } from 'express';
import multer from 'multer';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { eq, and, count, isNull } from 'drizzle-orm';
import { fileTypeFromBuffer } from 'file-type';
import exifr from 'exifr';
import { createWorker } from 'tesseract.js';
import { z } from 'zod';
import { db } from '../db/client.js';
import { auditLog, plazaFiles, tollPlazas } from '../db/schema.js';
import { requireAuth, requireRole } from '../lib/middleware.js';

// CR-UI (2026-12-05 + 2026-12-10): OCR fallback for painted-in "GPS Map
// Camera" overlays. WhatsApp forwards strip EXIF so field photos arrive
// without GPS metadata, even though coordinates and a timestamp are visually
// stamped on the image by apps like "GPS Map Camera" / "Timestamp Camera".
// We try EXIF first; if a field is still missing, we OCR the pixels and
// parse the overlay text.
//
// Keep OCR optional and bounded: tesseract.js takes ~2-5 s per image on
// first call (loads WASM + language data) and ~1-2 s thereafter. We cap it
// at 30 s via a timeout (first-call cold-start can exceed 15 s on constrained
// hardware); if OCR fails/times out, the upload still succeeds with the
// EXIF-derived values (NULL when EXIF is also absent).

const OCR_TIMEOUT_MS = 30_000;

function withTimeout<T>(p: Promise<T>, ms: number): Promise<T | null> {
  return Promise.race([
    p,
    new Promise<null>((resolve) => setTimeout(() => resolve(null), ms)),
  ]);
}

type OcrDetails = {
  lat?: number;
  long?: number;
  capturedAt?: Date;
  rawText?: string;
};

async function ocrOverlayDetails(buffer: Buffer): Promise<OcrDetails | null> {
  const worker = await createWorker('eng');
  try {
    const result = await worker.recognize(buffer);
    const text = result.data.text ?? '';
    const out: OcrDetails = { rawText: text };

    // --- Lat / Long -----------------------------------------------------
    // Accept several variants seen in the wild:
    //   "Lat 25.607217° Long 85.115582°"
    //   "Lat: 25.607217 Long: 85.115582"
    //   "Latitude 25.6072 N Longitude 85.1156 E"
    const latMatch = text.match(/lat(?:itude)?[^\d-]*(-?\d{1,3}\.\d{3,8})/i);
    const longMatch = text.match(/long?(?:itude)?[^\d-]*(-?\d{1,3}\.\d{3,8})/i);
    if (latMatch && longMatch) {
      const lat = parseFloat(latMatch[1]!);
      const long = parseFloat(longMatch[1]!);
      if (Number.isFinite(lat) && Number.isFinite(long)
        && lat >= -90 && lat <= 90 && long >= -180 && long <= 180) {
        out.lat = lat;
        out.long = long;
      }
    }

    // --- Capture date / time -------------------------------------------
    // GPS Map Camera stamps lines like:
    //   "Saturday, 05/12/2026 10:49 AM GMT +05:30"
    //   "Sat, 5-12-2026 10:49 AM"
    //   "05.12.2026 10:49"
    // Indian convention (DD/MM/YYYY) is assumed because the deployment is
    // Bihar-only — the US MM/DD/YYYY form would need an explicit flag.
    const dateTimeMatch = text.match(
      /(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{2,4})\s*[,\s]*\s*(\d{1,2}):(\d{2})(?:\s*:\s*(\d{2}))?\s*(am|pm)?/i,
    );
    if (dateTimeMatch) {
      const [, dStr, mStr, yStr, hStr, minStr, secStr, ampm] = dateTimeMatch;
      let day = parseInt(dStr!, 10);
      let month = parseInt(mStr!, 10);
      let year = parseInt(yStr!, 10);
      if (year < 100) year += 2000;
      // If the first number is > 12, it must be a day — covers both
      // DD/MM/YYYY (Indian overlay) and the odd MM/DD/YYYY scanner.
      if (day > 12 && month <= 12) {
        // dd/mm — already correct
      } else if (month > 12 && day <= 12) {
        const tmp = day; day = month; month = tmp;
      }
      let hour = parseInt(hStr!, 10);
      const min = parseInt(minStr!, 10);
      const sec = secStr ? parseInt(secStr, 10) : 0;
      if (ampm) {
        const pm = /pm/i.test(ampm);
        if (pm && hour < 12) hour += 12;
        if (!pm && hour === 12) hour = 0;
      }

      // Try to read the timezone offset ("GMT +05:30"); default to IST
      // because the deployment is India-only. Without an offset tesseract's
      // local system time would leak in.
      let offsetMin = 5 * 60 + 30;
      const tzMatch = text.match(/gmt\s*([+-])\s*(\d{1,2}):?(\d{2})?/i);
      if (tzMatch) {
        const sign = tzMatch[1] === '-' ? -1 : 1;
        const hh = parseInt(tzMatch[2]!, 10);
        const mm = tzMatch[3] ? parseInt(tzMatch[3], 10) : 0;
        offsetMin = sign * (hh * 60 + mm);
      }

      if (day >= 1 && day <= 31 && month >= 1 && month <= 12
        && year >= 2000 && year <= 2100
        && hour >= 0 && hour <= 23 && min >= 0 && min <= 59) {
        // Build a UTC timestamp from the parsed local wall-clock plus the
        // detected offset (so DB stores an absolute instant, not a floating
        // local time).
        const utcMs = Date.UTC(year, month - 1, day, hour, min, sec) - offsetMin * 60_000;
        const d = new Date(utcMs);
        if (Number.isFinite(d.getTime())) out.capturedAt = d;
      }
    }

    return out.lat != null || out.capturedAt != null ? out : null;
  } finally {
    await worker.terminate().catch(() => { /* ignore */ });
  }
}

export const filesRouter = Router();

const STORAGE_DIR = path.resolve(process.cwd(), process.env.STORAGE_DIR ?? './storage');
if (!fs.existsSync(STORAGE_DIR)) fs.mkdirSync(STORAGE_DIR, { recursive: true });

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 },
});

const PDF_MIME = 'application/pdf';
const IMG_MIMES = new Set(['image/jpeg', 'image/png']);

filesRouter.post('/plazas/:id/files', requireRole('editor', 'admin'), upload.single('file'), async (req, res, next) => {
  try {
    const plazaId = Number(req.params.id);
    const kind = req.body.kind as 'pdf' | 'geo_image';
    if (!['pdf', 'geo_image'].includes(kind)) {
      res.status(400).json({ error: 'kind must be pdf or geo_image' });
      return;
    }
    if (!req.file) {
      res.status(400).json({ error: 'file required' });
      return;
    }
    const [plaza] = await db.select({ id: tollPlazas.id }).from(tollPlazas).where(eq(tollPlazas.id, plazaId)).limit(1);
    if (!plaza) { res.status(404).json({ error: 'Plaza not found' }); return; }

    // Only count ACTIVE files toward the 10-per-kind limit — superseded
    // versions stay in the table as history and don't count.
    const [countRow] = await db
      .select({ n: count() })
      .from(plazaFiles)
      .where(and(
        eq(plazaFiles.plazaId, plazaId),
        eq(plazaFiles.kind, kind),
        isNull(plazaFiles.supersededAt),
      ));
    if ((countRow?.n ?? 0) >= 10) {
      res.status(400).json({ error: 'File limit (10 per kind) reached' });
      return;
    }

    const detected = await fileTypeFromBuffer(req.file.buffer);
    const mime = detected?.mime ?? req.file.mimetype;
    if (kind === 'pdf' && mime !== PDF_MIME) {
      res.status(400).json({ error: 'PDF content required' });
      return;
    }
    if (kind === 'geo_image' && !IMG_MIMES.has(mime)) {
      res.status(400).json({ error: 'JPG or PNG required' });
      return;
    }

    let exifLat: string | null = null;
    let exifLong: string | null = null;
    let capturedAt: Date | null = null;
    if (kind === 'geo_image') {
      // CR-UI (2026-12-05): try EXIF first (in-camera originals); fall back
      // to OCR on painted-in overlays (WhatsApp forwards of GPS-Map-Camera
      // photos). We NO LONGER reject when neither method yields coordinates
      // — the image is accepted with NULL exif_lat/exif_long and the viewer
      // shows "No GPS in EXIF".
      try {
        const gps = await exifr.gps(req.file.buffer);
        if (gps?.latitude != null) exifLat = String(gps.latitude);
        if (gps?.longitude != null) exifLong = String(gps.longitude);
      } catch { /* parse error, treat as no GPS */ }

      // CR-UI (2026-12-10): capture date from EXIF. Prefer DateTimeOriginal
      // (shutter press moment); fall back to CreateDate then ModifyDate. All
      // are optional — NULL when EXIF is stripped (WhatsApp forwards etc).
      try {
        const tags = await exifr.parse(req.file.buffer, [
          'DateTimeOriginal', 'CreateDate', 'ModifyDate',
        ]);
        const candidate = tags?.DateTimeOriginal ?? tags?.CreateDate ?? tags?.ModifyDate;
        if (candidate instanceof Date && !isNaN(candidate.getTime())) {
          capturedAt = candidate;
        }
      } catch { /* parse error, leave capturedAt null */ }

      // CR-UI (2026-12-10): a single OCR pass recovers BOTH coordinates and
      // the "Saturday, 05/12/2026 10:49 AM GMT +05:30" style timestamp from
      // the GPS Map Camera overlay. We only fall into OCR if at least one
      // of the fields is still missing after EXIF.
      const needsCoords = exifLat == null || exifLong == null;
      const needsDate = capturedAt == null;
      if (needsCoords || needsDate) {
        const ocr = await withTimeout(ocrOverlayDetails(req.file.buffer), OCR_TIMEOUT_MS)
          .catch(() => null);
        if (ocr) {
          if (needsCoords && ocr.lat != null && ocr.long != null) {
            exifLat = String(ocr.lat);
            exifLong = String(ocr.long);
          }
          if (needsDate && ocr.capturedAt) {
            capturedAt = ocr.capturedAt;
          }
        }
      }
    }

    const ext = kind === 'pdf' ? '.pdf' : detected?.ext ? `.${detected.ext}` : '.bin';
    const storageKey = `${plazaId}/${crypto.randomUUID()}${ext}`;
    const fullPath = path.join(STORAGE_DIR, storageKey);
    fs.mkdirSync(path.dirname(fullPath), { recursive: true });
    fs.writeFileSync(fullPath, req.file.buffer);

    const safeName = req.file.originalname.replace(/[\x00-\x1f\\/]/g, '_').slice(0, 255);

    // CR-UI (2026-12-11): geo_image uploads are ADDITIVE — field workers
    // commonly upload many distinct photos per plaza, so each upload creates
    // its own active row. The supersededAt/supersededById columns stay NULL
    // on insert; they're only populated if a future workflow explicitly
    // "replaces" one photo with another.
    const [row] = await db
      .insert(plazaFiles)
      .values({
        plazaId,
        kind,
        originalName: safeName,
        storageKey,
        mimeType: mime,
        sizeBytes: req.file.size,
        exifLat,
        exifLong,
        capturedAt,
        uploadedBy: req.user?.id ?? null,
      })
      .returning();

    await db.insert(auditLog).values({
      plazaId, field: 'file_upload', oldValue: null, newValue: safeName, changedBy: req.user?.id ?? null,
    });
    res.status(201).json(row);
  } catch (e) {
    next(e);
  }
});

filesRouter.get('/plazas/:id/files/:fileId', requireAuth, async (req, res, next) => {
  try {
    const plazaId = Number(req.params.id);
    const fileId = Number(req.params.fileId);
    const [row] = await db
      .select()
      .from(plazaFiles)
      .where(and(eq(plazaFiles.id, fileId), eq(plazaFiles.plazaId, plazaId)))
      .limit(1);
    if (!row) { res.status(404).json({ error: 'Not found' }); return; }
    const full = path.join(STORAGE_DIR, row.storageKey);
    if (!fs.existsSync(full)) { res.status(404).json({ error: 'File missing on disk' }); return; }
    res.setHeader('Content-Type', row.mimeType);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    // CR-UI (2026-12-10): default to `inline` so the browser renders the
    // image in the lightbox / <img> tag instead of triggering a save prompt.
    // The lightbox's "Download" button adds ?download=1 to opt back into
    // attachment behaviour.
    const disposition = req.query.download === '1' ? 'attachment' : 'inline';
    // RFC 5987: ASCII fallback (filename=) + UTF-8 variant (filename*=) so
    // non-Latin original names (Hindi, Marathi, emoji) survive the download.
    const asciiName = row.originalName.replace(/[^\x20-\x7E]+/g, '_');
    res.setHeader(
      'Content-Disposition',
      `${disposition}; filename="${asciiName}"; filename*=UTF-8''${encodeURIComponent(row.originalName)}`,
    );
    await db.insert(auditLog).values({
      plazaId, field: 'file_download', oldValue: null, newValue: String(fileId), changedBy: req.user?.id ?? null,
    });
    fs.createReadStream(full).pipe(res);
  } catch (e) {
    next(e);
  }
});

// CR (2026-12-16): per-file description edit. Nullable + length-capped at
// 500 chars; an empty string normalises to NULL so the DB shows "no
// description" and "" as the same thing. Editor/admin only — matches the
// upload + delete authorisation.
const updateFileSchema = z
  .object({ description: z.string().max(500).nullable() })
  .strict();

filesRouter.patch('/plazas/:id/files/:fileId', requireRole('editor', 'admin'), async (req, res, next) => {
  try {
    const plazaId = Number(req.params.id);
    const fileId = Number(req.params.fileId);
    if (!Number.isInteger(plazaId) || !Number.isInteger(fileId)) {
      res.status(400).json({ error: 'Invalid id' });
      return;
    }
    const parsed = updateFileSchema.parse(req.body);
    const nextDescription = parsed.description == null
      ? null
      : parsed.description.trim() === ''
        ? null
        : parsed.description.trim();

    const [existing] = await db
      .select({ id: plazaFiles.id, description: plazaFiles.description })
      .from(plazaFiles)
      .where(and(eq(plazaFiles.id, fileId), eq(plazaFiles.plazaId, plazaId)))
      .limit(1);
    if (!existing) { res.status(404).json({ error: 'Not found' }); return; }

    // Skip the UPDATE and the audit entry when nothing actually changed —
    // keeps the log readable during rapid blur/focus cycles.
    if ((existing.description ?? null) === nextDescription) {
      res.status(204).end();
      return;
    }

    await db
      .update(plazaFiles)
      .set({ description: nextDescription })
      .where(eq(plazaFiles.id, fileId));
    await db.insert(auditLog).values({
      plazaId,
      field: 'file_description',
      oldValue: existing.description ?? null,
      newValue: nextDescription,
      changedBy: req.user?.id ?? null,
    });
    res.status(204).end();
  } catch (e) {
    next(e);
  }
});

filesRouter.delete('/plazas/:id/files/:fileId', requireRole('editor', 'admin'), async (req, res, next) => {
  try {
    const plazaId = Number(req.params.id);
    const fileId = Number(req.params.fileId);
    const [row] = await db
      .select()
      .from(plazaFiles)
      .where(and(eq(plazaFiles.id, fileId), eq(plazaFiles.plazaId, plazaId)))
      .limit(1);
    if (!row) { res.status(404).json({ error: 'Not found' }); return; }
    const full = path.join(STORAGE_DIR, row.storageKey);
    if (fs.existsSync(full)) fs.unlinkSync(full);
    await db.delete(plazaFiles).where(eq(plazaFiles.id, fileId));
    await db.insert(auditLog).values({
      plazaId, field: 'file_delete', oldValue: row.originalName, newValue: null, changedBy: req.user?.id ?? null,
    });
    res.status(204).end();
  } catch (e) {
    next(e);
  }
});

export { STORAGE_DIR };
