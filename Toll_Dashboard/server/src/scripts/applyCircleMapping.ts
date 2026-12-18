import 'dotenv/config';
import { eq, sql } from 'drizzle-orm';
import { db, pool } from '../db/client.js';
import { circles, divisionAliases, divisions, zones } from '../db/schema.js';

// ──────────────────────────────────────────────────────────────────────────
// Source of truth: ../../../../Zone-circle-division mapping.md (CR-06).
// Keeps the DB-canonical division spellings (Jhanjharpur, Biharsharif) per
// the user's choice; the new-mapping variants (Jhanjarpur, Bihar Sharif)
// are added as division_aliases so future uploads/search still resolve.
// ──────────────────────────────────────────────────────────────────────────

type CircleSeed = { name: string; zone: string; divisions: string[] };

const CIRCLES: CircleSeed[] = [
  // North Bihar Zone
  { name: 'Saran Circle',       zone: 'North Bihar Zone', divisions: ['Gopalganj', 'Siwan', 'Chapra', 'Hajipur'] },
  { name: 'Darbhanga Circle',   zone: 'North Bihar Zone', divisions: ['Begusarai', 'Jhanjharpur', 'Benipur', 'Darbhanga', 'Rosera'] },
  { name: 'Muzaffarpur Circle', zone: 'North Bihar Zone', divisions: ['Sitamari', 'Muzaffarpur', 'Sheohar'] },
  { name: 'Motihari Circle',    zone: 'North Bihar Zone', divisions: ['Motihari', 'Bettiah'] },

  // South Bihar Zone
  { name: 'Bhojpur Circle (Ara)',   zone: 'South Bihar Zone', divisions: ['Ara', 'Buxar', 'Kochas', 'Dehri', 'Bhabhua'] },
  { name: 'Magadh Circle',          zone: 'South Bihar Zone', divisions: ['Arwal', 'Gaya', 'Aurangabad', 'Shergahti', 'Jehanabad', 'Nawada'] },
  { name: 'Central Circle (Patna)', zone: 'South Bihar Zone', divisions: ['Hilsa', 'Biharsharif', 'Patna West', 'Patna City'] },
  { name: 'Munger Circle',          zone: 'South Bihar Zone', divisions: ['Lakhisarai', 'Jamui', 'Sheikhpura', 'Munger'] },

  // Seemanchal Zone
  { name: 'Bhagalpur Circle', zone: 'Seemanchal Zone', divisions: ['Banka', 'Bhagalpur'] },
  { name: 'Purnia Circle',    zone: 'Seemanchal Zone', divisions: ['Kishanganj', 'Katihar', 'Purnia', 'Araria'] },
  { name: 'Saharsa Circle',   zone: 'Seemanchal Zone', divisions: ['Khagaria', 'Madhepura', 'Saharsa', 'Supaul'] },
];

// New-mapping spelling → DB canonical spelling (aliases only; DB names unchanged).
const NEW_SPELLING_ALIASES: Array<{ raw: string; canonical: string }> = [
  { raw: 'Jhanjarpur',   canonical: 'Jhanjharpur' },
  { raw: 'Bihar Sharif', canonical: 'Biharsharif' },
];

async function main() {
  console.log('Inserting circles…');
  for (const c of CIRCLES) {
    const [zone] = await db.select().from(zones).where(eq(zones.name, c.zone)).limit(1);
    if (!zone) throw new Error(`Zone not found in DB: "${c.zone}"`);
    await db
      .insert(circles)
      .values({ name: c.name, zoneId: zone.id })
      .onConflictDoNothing();
  }
  console.log(`  ✓ ${CIRCLES.length} circles ensured`);

  console.log('Assigning divisions to circles…');
  let assigned = 0;
  const missing: string[] = [];
  for (const c of CIRCLES) {
    const [zone] = await db.select().from(zones).where(eq(zones.name, c.zone)).limit(1);
    if (!zone) throw new Error(`Zone not found in DB: "${c.zone}"`);
    const [circle] = await db.select().from(circles).where(eq(circles.name, c.name)).limit(1);
    if (!circle) throw new Error(`Circle not found after insert: "${c.name}"`);
    for (const divName of c.divisions) {
      const res = await db
        .update(divisions)
        .set({ circleId: circle.id, zoneId: zone.id })
        .where(eq(divisions.name, divName))
        .returning({ id: divisions.id });
      if (res.length === 0) missing.push(`${divName} (${c.name})`);
      else assigned += 1;
    }
  }
  console.log(`  ✓ ${assigned} division(s) assigned a circle`);
  if (missing.length) {
    console.warn('  ! Missing in DB (canonical name typo in applyCircleMapping.ts?):');
    for (const m of missing) console.warn(`    - ${m}`);
  }

  console.log('Adding new-mapping spelling aliases…');
  for (const { raw, canonical } of NEW_SPELLING_ALIASES) {
    const [target] = await db.select().from(divisions).where(eq(divisions.name, canonical)).limit(1);
    if (!target) { console.warn(`  ! canonical "${canonical}" missing — alias "${raw}" skipped`); continue; }
    const inserted = await db
      .insert(divisionAliases)
      .values({ rawName: raw, divisionId: target.id })
      .onConflictDoNothing()
      .returning();
    console.log(`  ✓ "${raw}" → "${canonical}" (${inserted.length ? 'added' : 'already present'})`);
  }

  const orphan = await db
    .select({ id: divisions.id, name: divisions.name })
    .from(divisions)
    .where(sql`${divisions.circleId} is null`);
  if (orphan.length) {
    console.warn('\nDivisions still without a circle:');
    for (const d of orphan) console.warn(`  - id=${d.id} ${d.name}`);
  } else {
    console.log('\nAll divisions now have a circle. ✓');
  }

  await pool.end();
}

main().catch((e) => { console.error(e); pool.end(); process.exit(1); });
