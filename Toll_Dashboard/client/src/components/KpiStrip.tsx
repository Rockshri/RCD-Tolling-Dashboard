// CR-UI Phase A: entrance stagger + hover elevation + Card Spotlight accent.
// CR-UI Phase C: Lucide icon in a coloured square per card. Each KPI gets a
// semantic hue (toll = royal blue info, Not Feasible = error red, BSRDC =
// zone-north blue, BRPNNL = teal). Icon bg uses /10 tint, icon uses solid.

import { motion, useMotionValue, useReducedMotion } from 'motion/react';
import { Building2, Route, Waypoints, type LucideIcon } from 'lucide-react';
import type { KpiBundle } from '../lib/api';
import { useAnimatedNumber } from '../lib/useAnimatedNumber';

type Props = {
  kpis: KpiBundle;
  title?: string;
  subtitle?: string;
};

// Container stagger: cards cascade in 60 ms apart. Fits the §9 timing bracket
// (micro-interactions 150–250 ms) when each card animates ~200 ms with ease-out.
const containerVariants = {
  hidden: { opacity: 0 },
  show: {
    opacity: 1,
    transition: { staggerChildren: 0.06, delayChildren: 0.02 },
  },
};

const cardVariants = {
  hidden: { opacity: 0, y: 12 },
  show: { opacity: 1, y: 0, transition: { duration: 0.22, ease: 'easeOut' as const } },
};

export function KpiStrip({ kpis, title, subtitle }: Props) {
  // Changes 2026-11-18 (CR-03): "Total Road Length" and "Location Finalized"
  // KPI cards removed. "Toll Plazas" now uses kpis.tollPlazas (excludes rows
  // whose Status of Civil Work is Not Feasible). Grid switched to auto-fit so
  // the strip re-flows when cards are added/removed without an empty gap.
  // CR-06 edit 1 (2026-12-02): "Divisions Covered" card removed.
  // CR-06 edit 2 (2026-12-02): BSRDC / BRPNNL now exclude Not Feasible plazas
  // (the server applies the same rule as the Toll Plazas card).
  // CR-UI follow-up (2026-12-04): "Not Feasible" KPI card removed. The count is
  // now surfaced as a toggle button below the register (NotFeasibleToggle),
  // which applies the civil=not_feasible filter in one click.
  const items: Array<{
    label: string;
    value: number;
    suffix: string;
    icon: LucideIcon;
    accent: string;      // icon colour
    accentBg: string;    // icon background tint (Tailwind class)
  }> = [
    { label: 'Toll Plazas',  value: kpis.tollPlazas,  suffix: '', icon: Building2, accent: '#2563EB', accentBg: 'bg-accent/10' },
    { label: 'BSRDC',        value: kpis.bsrdc,       suffix: '', icon: Route,     accent: '#2563EB', accentBg: 'bg-accent/10' },
    { label: 'BRPNNL',       value: kpis.brpnnl,      suffix: '', icon: Waypoints, accent: '#0F8B8D', accentBg: 'bg-teal/10' },
  ];
  return (
    <section className="mb-6" aria-label={title ?? 'Key performance indicators'} aria-live="polite">
      {title && (
        <div className="flex items-baseline gap-2 mb-2">
          <h2 className="font-heading font-semibold text-xs uppercase tracking-wide text-grey">{title}</h2>
          {subtitle && <span className="text-xs text-grey">{subtitle}</span>}
        </div>
      )}
      <motion.div
        className="grid grid-cols-[repeat(auto-fit,minmax(150px,1fr))] gap-3"
        variants={containerVariants}
        initial="hidden"
        animate="show"
      >
        {items.map((it) => <KpiCard key={it.label} {...it} />)}
      </motion.div>
    </section>
  );
}

function KpiCard({
  label, value, suffix, fixed, icon: Icon, accent, accentBg,
}: {
  label: string;
  value: number;
  suffix: string;
  fixed?: number;
  icon?: LucideIcon;
  accent?: string;
  accentBg?: string;
}) {
  const reduced = useReducedMotion();
  const animated = useAnimatedNumber(value);
  const display = fixed != null ? animated.toFixed(fixed) : Math.round(animated).toLocaleString('en-IN');

  // Card Spotlight: a radial-gradient overlay that follows the cursor on hover.
  const mx = useMotionValue(-999);
  const my = useMotionValue(-999);

  return (
    <motion.div
      variants={cardVariants}
      whileHover={reduced ? undefined : { y: -4, boxShadow: '0 14px 28px -10px rgba(23, 43, 77, 0.18)' }}
      transition={{ duration: 0.18, ease: 'easeOut' }}
      onMouseMove={(e) => {
        if (reduced) return;
        const rect = e.currentTarget.getBoundingClientRect();
        mx.set(e.clientX - rect.left);
        my.set(e.clientY - rect.top);
      }}
      onMouseLeave={() => { mx.set(-999); my.set(-999); }}
      className="glass relative overflow-hidden rounded-xl p-4 cursor-default"
    >
      {/* Spotlight overlay — behind content via pointer-events:none. */}
      {!reduced && (
        <motion.div
          aria-hidden
          className="absolute inset-0 pointer-events-none"
          style={{
            background: 'radial-gradient(240px circle at var(--spot-x) var(--spot-y), rgba(37,99,235,0.10), transparent 70%)',
            // @ts-expect-error — custom CSS vars aren't in CSSProperties type
            '--spot-x': mx, '--spot-y': my,
          }}
        />
      )}
      <div className="relative flex items-start justify-between gap-3">
        <div className="flex-1 min-w-0">
          <div className="text-[11px] font-semibold uppercase tracking-wide text-grey">{label}</div>
          <div className="flex items-baseline gap-2 mt-1">
            <div
              className="num text-kpi text-ink"
              aria-label={`${label}: ${display}${suffix ? ' ' + suffix : ''}`}
            >
              {display}
            </div>
            {suffix && <div className="text-sm font-semibold text-grey">{suffix}</div>}
          </div>
        </div>
        {Icon && (
          <div
            aria-hidden
            className={`shrink-0 w-10 h-10 rounded-lg flex items-center justify-center ${accentBg ?? 'bg-accent/10'}`}
          >
            <Icon size={20} color={accent ?? '#2563EB'} strokeWidth={2.25} />
          </div>
        )}
      </div>
    </motion.div>
  );
}
