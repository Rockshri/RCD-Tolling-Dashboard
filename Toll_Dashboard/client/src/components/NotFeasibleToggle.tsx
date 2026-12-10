// A controlled toggle. The Dashboard owns the "show Not Feasible" boolean and
// renders a separate dedicated table when it's on — the main register always
// excludes Not Feasible plazas regardless.
import { motion } from 'motion/react';
import { CircleX } from 'lucide-react';

type Props = {
  totalNotFeasible: number;
  active: boolean;
  onToggle: () => void;
};

export function NotFeasibleToggle({ totalNotFeasible, active, onToggle }: Props) {
  return (
    <div className="mt-4 flex items-center justify-between gap-3 flex-wrap">
      <motion.button
        type="button"
        onClick={onToggle}
        whileHover={{ y: -1 }}
        whileTap={{ scale: 0.98 }}
        transition={{ duration: 0.12, ease: 'easeOut' }}
        aria-pressed={active}
        className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-lg font-semibold text-sm border transition-colors ${
          active
            ? 'bg-bad text-white border-bad shadow-sm'
            : 'glass text-ink hover:border-bad/40'
        }`}
      >
        <CircleX size={16} aria-hidden />
        {active ? 'Hide Not Feasible plazas' : 'Show Not Feasible plazas'}
        <span
          className={`num ml-1 inline-flex items-center justify-center min-w-6 h-6 px-1.5 text-xs font-bold rounded-full ${
            active ? 'bg-white/25 text-white' : 'bg-bad/10 text-bad'
          }`}
          aria-label={`${totalNotFeasible} Not Feasible plazas`}
        >
          {totalNotFeasible}
        </span>
      </motion.button>
    </div>
  );
}
