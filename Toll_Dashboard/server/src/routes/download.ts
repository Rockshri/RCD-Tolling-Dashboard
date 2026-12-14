import { Router } from 'express';
import PDFDocument from 'pdfkit';
import archiver from 'archiver';
import ExcelJS from 'exceljs';
import fs from 'node:fs';
import path from 'node:path';
import { and, asc, eq, isNull, sql } from 'drizzle-orm';
import { db } from '../db/client.js';
import { divisions, plazaFiles, statusOptions, tollPlazas } from '../db/schema.js';
import { STORAGE_DIR } from './files.js';
import { requireAuth } from '../lib/middleware.js';
import { parseFilters } from '../lib/parseFilters.js';
import { buildWhere } from '../db/filters.js';
import {
  DASH, NOT_ASSIGNED, NOT_ENTERED, NOT_UPDATED, RFP_FLOATED, STATUS_FIELD_LABELS,
} from '../lib/labels.js';

export const downloadRouter = Router();

async function getPlazaDetails(id: number) {
  const [row] = await db
    .select({
      plaza: tollPlazas,
      divisionName: divisions.name,
    })
    .from(tollPlazas)
    .leftJoin(divisions, eq(tollPlazas.divisionId, divisions.id))
    .where(eq(tollPlazas.id, id))
    .limit(1);
  if (!row) return null;

  const statusIds = [
    row.plaza.civilStatusId,
    row.plaza.layoutStatusId,
    row.plaza.siStatusId,
    row.plaza.notificationStatusId,
    row.plaza.operatorStatusId,
  ].filter((x): x is number => x != null);
  const statuses: Record<number, string> = {};
  if (statusIds.length) {
    const rows = await db.select().from(statusOptions);
    for (const s of rows) statuses[s.id] = s.label;
  }

  // CR-UI (2026-12-10): only ship ACTIVE files in the exported PDF / ZIP.
  // Superseded versions remain in the DB for the on-screen history view but
  // should not reappear as if they were the current attachment.
  const files = await db
    .select()
    .from(plazaFiles)
    .where(and(eq(plazaFiles.plazaId, id), isNull(plazaFiles.supersededAt)));
  return { ...row.plaza, divisionName: row.divisionName, statuses, files };
}

function buildPdf(doc: PDFKit.PDFDocument, p: NonNullable<Awaited<ReturnType<typeof getPlazaDetails>>>) {
  const label = (k: string, v: unknown) => {
    doc.font('Helvetica-Bold').fontSize(10).text(`${k}: `, { continued: true });
    doc.font('Helvetica').fontSize(10).text(v == null || v === '' ? '—' : String(v));
  };
  doc.font('Helvetica-Bold').fontSize(18).text(p.plazaName || p.roadName);
  doc.moveDown(0.3);
  doc.font('Helvetica').fontSize(10).fillColor('#444').text(`S.No ${p.sNo ?? '—'}  •  ${p.entryKind ?? 'road'}`);
  doc.fillColor('#000').moveDown();

  doc.font('Helvetica-Bold').fontSize(12).text('Location');
  doc.moveDown(0.3);
  label('Road', p.roadName);
  label('SH', p.shName);
  label('Division', p.divisionName);
  label('Agency', p.agency);
  label('Village', p.villageName);
  label('Chainage', p.chainageRaw);
  label('Latitude', p.latitude);
  label('Longitude', p.longitude);
  doc.moveDown();

  doc.font('Helvetica-Bold').fontSize(12).text('Road and Plaza');
  doc.moveDown(0.3);
  label('Type of Plaza', p.plazaTypeRaw);
  label('Road 2 Lane (km)', p.roadLen2laneKm);
  label('Road >=4 Lane (km)', p.roadLen4laneKm);
  label('Structure >60m 2 Lane (km)', p.structLen2laneKm);
  label('Structure >60m >=4 Lane (km)', p.structLen4laneKm);
  label('Total Road Length (km)', p.roadLenTotalKm);
  label('Total Structure Length (km)', p.structLenTotalKm);
  label('Total Length (km)', p.totalLenKm);
  label('Equivalent Length (km)', p.equivalentLenKm);
  label('APC', p.apc);
  doc.moveDown();

  doc.font('Helvetica-Bold').fontSize(12).text('Status');
  doc.moveDown(0.3);
  label('Civil Work', p.civilStatusId ? p.statuses[p.civilStatusId] : null);
  label('Layout', p.layoutStatusId ? p.statuses[p.layoutStatusId] : null);
  label('System Integrator', p.siStatusId ? p.statuses[p.siStatusId] : null);
  label('Toll Notification', p.notificationStatusId ? p.statuses[p.notificationStatusId] : null);
  label('Toll Operator', p.operatorStatusId ? p.statuses[p.operatorStatusId] : null);
  label('Remark', p.remark);
  doc.moveDown();

  const images = p.files.filter((f) => f.kind === 'geo_image');
  if (images.length) {
    doc.font('Helvetica-Bold').fontSize(12).text('Geolocation images');
    doc.moveDown(0.3);
    for (const img of images) {
      const full = path.join(STORAGE_DIR, img.storageKey);
      if (!fs.existsSync(full)) continue;
      try {
        doc.image(full, { fit: [480, 320] });
        doc.font('Helvetica').fontSize(9).fillColor('#555').text(img.originalName);
        doc.fillColor('#000').moveDown();
      } catch {
        /* skip bad image */
      }
    }
  }
}

downloadRouter.get('/plazas/:id/download', requireAuth, async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const p = await getPlazaDetails(id);
    if (!p) { res.status(404).json({ error: 'Not found' }); return; }
    const doc = new PDFDocument({ margin: 48 });
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="plaza-${id}.pdf"`,
    );
    doc.pipe(res);
    buildPdf(doc, p);
    doc.end();
  } catch (e) {
    next(e);
  }
});

// CR-UI (2026-12-10): Excel export of the register.
//
// Produces an .xlsx of the filtered plaza list using the caller's visible
// column selection. The filter query string mirrors /api/plazas, and `cols`
// is a comma-separated list of column keys from the client-side
// COLUMN_CATALOGUE. Unknown keys are silently dropped; an empty / missing
// cols falls back to the CR-05 default view.
//
// Kept on its own URL (`/export/plazas.xlsx`) rather than `/plazas/...` so it
// doesn't collide with the `/plazas/:id` numeric-id route in plazasRouter.

const COLUMN_LABELS: Record<string, string> = {
  plazaCode: 'Toll Plaza Code',
  roadName: 'Name of Road',
  chainage: 'Chainage',
  village: 'Village Name',
  latitude: 'Latitude',
  longitude: 'Longitude',
  division: 'Division',
  agency: 'Agency',
  shName: 'SH/Bridge Name',
  apc: 'APC',
  plazaType: 'Type of Plaza',
  roadLen2lane: 'Length of Road 2 Lane (without Str)',
  roadLen4lane: 'Length of Road >=4 Lane (without Str)',
  roadLenTotal: 'Total Road Length (Km)',
  structLen2lane: 'Structure >60 m (2 lane)',
  structLen4lane: 'Structure >60 m (>=4 lane)',
  structLenTotal: 'Total Structure Length',
  totalLen: 'Total Length',
  equivalentLen: 'Equivalent Length',
  locationFinalized: 'Location Finalized',
  civil: STATUS_FIELD_LABELS.civil,
  layout: STATUS_FIELD_LABELS.layout,
  si: STATUS_FIELD_LABELS.system_integrator,
  contractor: 'System Integrator Contractor details',
  notification: STATUS_FIELD_LABELS.toll_notification,
  operator: STATUS_FIELD_LABELS.toll_operator,
  forestIssue: 'Forest Issues',
  photo: 'Geo Photos',
  remark: 'Remark',
};

// Column order for the export sheet: matches the CATALOGUE order on the client
// so the file reads like the on-screen register.
const COLUMN_ORDER: string[] = [
  'plazaCode', 'roadName', 'chainage', 'village', 'latitude', 'longitude', 'division',
  'agency',
  'shName', 'apc', 'plazaType',
  'roadLen2lane', 'roadLen4lane', 'roadLenTotal',
  'structLen2lane', 'structLen4lane', 'structLenTotal',
  'totalLen', 'equivalentLen',
  'locationFinalized', 'civil', 'layout', 'si', 'contractor',
  'notification', 'operator', 'forestIssue', 'photo', 'remark',
];

// CR-05 Update 1 defaults — used when the caller doesn't send a cols= param.
const DEFAULT_COLS = new Set([
  'plazaCode', 'roadName', 'chainage', 'village', 'shName', 'apc', 'plazaType',
  'locationFinalized', 'civil', 'layout', 'si', 'contractor', 'operator',
  'forestIssue', 'photo', 'remark',
]);

const COLUMN_WIDTHS: Record<string, number> = {
  plazaCode: 16, roadName: 32, chainage: 12, village: 20,
  latitude: 14, longitude: 14, division: 22, agency: 10,
  shName: 20, apc: 10, plazaType: 20,
  roadLen2lane: 16, roadLen4lane: 16, roadLenTotal: 16,
  structLen2lane: 16, structLen4lane: 16, structLenTotal: 18,
  totalLen: 14, equivalentLen: 16,
  locationFinalized: 20,
  civil: 24, layout: 22, si: 26, contractor: 32, notification: 24,
  operator: 22, forestIssue: 32, photo: 12, remark: 32,
};

function resolveSelectedCols(raw: unknown): string[] {
  if (typeof raw === 'string' && raw.trim()) {
    const requested = new Set(raw.split(',').map((s) => s.trim()).filter(Boolean));
    const resolved = COLUMN_ORDER.filter((k) => requested.has(k));
    if (resolved.length > 0) return resolved;
  }
  return COLUMN_ORDER.filter((k) => DEFAULT_COLS.has(k));
}

type ExportRow = {
  id: number;
  sNo: number | null;
  plazaCode: string | null;
  roadName: string;
  shName: string | null;
  chainageRaw: string | null;
  villageName: string | null;
  latitude: string | null;
  longitude: string | null;
  divisionName: string | null;
  agency: string | null;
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
  civilId: number | null;
  layoutId: number | null;
  siId: number | null;
  notificationId: number | null;
  operatorId: number | null;
  remark: string | null;
  forestIssue: 'Yes' | 'No' | null;
  forestIssueText: string | null;
  contractorName: string | null;
  contractorContact: string | null;
  geoImageCount: number;
};

function cellValue(
  key: string,
  r: ExportRow,
  statusLabels: Map<number, string>,
): string | number | null {
  switch (key) {
    case 'plazaCode':        return r.plazaCode ?? NOT_ASSIGNED;
    case 'roadName':         return r.roadName;
    case 'chainage':         return r.chainageRaw ?? '';
    case 'village':          return r.villageName ?? '';
    case 'latitude':         return r.latitude ?? '';
    case 'longitude':        return r.longitude ?? '';
    case 'division':         return r.divisionName ?? '';
    case 'agency':           return r.agency ?? '';
    case 'shName':           return r.shName ?? '';
    case 'apc':              return r.apc ?? '';
    case 'plazaType':        return r.plazaTypeRaw ?? '';
    case 'roadLen2lane':     return r.roadLen2laneKm ?? '';
    case 'roadLen4lane':     return r.roadLen4laneKm ?? '';
    case 'roadLenTotal':     return r.roadLenTotalKm ?? '';
    case 'structLen2lane':   return r.structLen2laneKm ?? '';
    case 'structLen4lane':   return r.structLen4laneKm ?? '';
    case 'structLenTotal':   return r.structLenTotalKm ?? '';
    case 'totalLen':         return r.totalLenKm ?? '';
    case 'equivalentLen':    return r.equivalentLenKm ?? '';
    case 'locationFinalized': return r.locationFinalized ?? '';
    case 'civil':            return r.civilId != null ? statusLabels.get(r.civilId) ?? '' : '';
    case 'layout':           return r.layoutId != null ? statusLabels.get(r.layoutId) ?? '' : '';
    case 'si':               return r.siId != null ? statusLabels.get(r.siId) ?? '' : '';
    case 'notification':     return r.notificationId != null ? statusLabels.get(r.notificationId) ?? '' : '';
    case 'operator':         return r.operatorId != null ? statusLabels.get(r.operatorId) ?? '' : '';
    case 'contractor': {
      const siLabel = r.siId != null ? statusLabels.get(r.siId) ?? null : null;
      if (siLabel !== RFP_FLOATED) return DASH;
      const name = r.contractorName?.trim() || NOT_ENTERED;
      const contact = r.contractorContact?.trim() || NOT_ENTERED;
      return `${name} / ${contact}`;
    }
    case 'forestIssue': {
      if (r.forestIssue === 'Yes') {
        return r.forestIssueText?.trim() ? `Yes — ${r.forestIssueText.trim()}` : 'Yes';
      }
      if (r.forestIssue === 'No') return 'No';
      return NOT_UPDATED;
    }
    case 'photo':            return r.geoImageCount ?? 0;
    case 'remark':           return r.remark ?? '';
    default:                 return '';
  }
}

downloadRouter.get('/export/plazas.xlsx', requireAuth, async (req, res, next) => {
  try {
    // Strip `cols` before validation — parseFilters' schema is .strict() and
    // would reject unknown keys.
    const { cols, ...filterQuery } = req.query as Record<string, unknown>;
    const filters = parseFilters(filterQuery);
    const where = buildWhere(filters);
    const selectedCols = resolveSelectedCols(cols);

    const rows: ExportRow[] = await db
      .select({
        id: tollPlazas.id,
        sNo: tollPlazas.sNo,
        plazaCode: tollPlazas.plazaCode,
        roadName: tollPlazas.roadName,
        shName: tollPlazas.shName,
        chainageRaw: tollPlazas.chainageRaw,
        villageName: tollPlazas.villageName,
        latitude: tollPlazas.latitude,
        longitude: tollPlazas.longitude,
        divisionName: divisions.name,
        agency: tollPlazas.agency,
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
        civilId: tollPlazas.civilStatusId,
        layoutId: tollPlazas.layoutStatusId,
        siId: tollPlazas.siStatusId,
        notificationId: tollPlazas.notificationStatusId,
        operatorId: tollPlazas.operatorStatusId,
        remark: tollPlazas.remark,
        forestIssue: tollPlazas.forestIssue,
        forestIssueText: tollPlazas.forestIssueText,
        contractorName: tollPlazas.contractorName,
        contractorContact: tollPlazas.contractorContact,
        geoImageCount: sql<number>`(
          select count(*)::int
            from plaza_files
           where plaza_files.plaza_id = ${tollPlazas.id}
             and plaza_files.kind = 'geo_image'
        )`,
      })
      .from(tollPlazas)
      .leftJoin(divisions, eq(tollPlazas.divisionId, divisions.id))
      .where(where)
      .orderBy(asc(tollPlazas.sNo));

    // Status-id → label lookup. Loaded once; reused across all rows.
    const statusRows = await db
      .select({ id: statusOptions.id, label: statusOptions.label })
      .from(statusOptions);
    const statusLabels = new Map<number, string>(
      statusRows.map((s) => [s.id, s.label]),
    );

    const wb = new ExcelJS.Workbook();
    wb.creator = 'RCD Toll Plaza Monitor';
    wb.created = new Date();
    const ws = wb.addWorksheet('Plazas', {
      views: [{ state: 'frozen', xSplit: 0, ySplit: 1 }],
    });

    ws.columns = [
      { header: 'S.No', key: 'sno', width: 7 },
      ...selectedCols.map((k) => ({
        header: COLUMN_LABELS[k] ?? k,
        key: k,
        width: COLUMN_WIDTHS[k] ?? 18,
      })),
    ];

    rows.forEach((r, idx) => {
      const data: Record<string, string | number | null> = { sno: idx + 1 };
      for (const k of selectedCols) data[k] = cellValue(k, r, statusLabels);
      ws.addRow(data);
    });

    // Header styling: dark slate fill + white bold text to match the on-screen
    // sticky header. AutoFilter + freeze pane mimic the register's
    // sortable / sticky behaviour inside Excel.
    const headerRow = ws.getRow(1);
    headerRow.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    headerRow.alignment = { vertical: 'middle', horizontal: 'left', wrapText: true };
    headerRow.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FF2B333D' },
    };
    headerRow.height = 28;
    ws.autoFilter = {
      from: { row: 1, column: 1 },
      to: { row: 1, column: ws.columns.length },
    };

    // Body rows: top-aligned, wrap text so long remarks / forest-issue
    // descriptions stay visible without manual row sizing.
    for (let i = 2; i <= rows.length + 1; i++) {
      ws.getRow(i).alignment = { vertical: 'top', wrapText: true };
    }

    const today = new Date().toISOString().slice(0, 10);
    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    );
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="plaza-register-${today}.xlsx"`,
    );
    await wb.xlsx.write(res);
    res.end();
  } catch (e) {
    next(e);
  }
});

downloadRouter.get('/plazas/:id/download-all', requireAuth, async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const p = await getPlazaDetails(id);
    if (!p) { res.status(404).json({ error: 'Not found' }); return; }

    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Content-Disposition', `attachment; filename="plaza-${id}-bundle.zip"`);
    const archive = archiver('zip');
    archive.on('error', next);
    archive.pipe(res);

    const doc = new PDFDocument({ margin: 48 });
    const pdfChunks: Buffer[] = [];
    doc.on('data', (c: Buffer) => pdfChunks.push(c));
    const pdfDone = new Promise<Buffer>((resolve) => {
      doc.on('end', () => resolve(Buffer.concat(pdfChunks)));
    });
    buildPdf(doc, p);
    doc.end();
    const pdfBuf = await pdfDone;
    archive.append(pdfBuf, { name: `plaza-${id}-details.pdf` });

    for (const f of p.files) {
      const full = path.join(STORAGE_DIR, f.storageKey);
      if (fs.existsSync(full)) {
        const safe = f.originalName.replace(/[\\/:*?"<>|\x00-\x1f]/g, '_');
        archive.file(full, { name: `${f.kind}/${safe}` });
      }
    }
    await archive.finalize();
  } catch (e) {
    next(e);
  }
});
