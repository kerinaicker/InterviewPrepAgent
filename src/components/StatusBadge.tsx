import { AlertTriangle, CheckCircle2, Clock } from 'lucide-react';
import type { RunStatus } from '../types/agent';

interface StatusBadgeProps {
  status: RunStatus;
}

export function StatusBadge({ status }: StatusBadgeProps) {
  if (status === 'DONE') {
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-emerald-500/35 bg-emerald-500/12 text-emerald-800 text-xs font-mono font-semibold whitespace-nowrap shrink-0">
        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" aria-hidden="true" />
        <span>DONE</span>
      </span>
    );
  }

  if (status === 'NEEDS HUMAN') {
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-rose-500/35 bg-rose-500/12 text-rose-800 text-xs font-mono font-semibold whitespace-nowrap shrink-0">
        <AlertTriangle className="w-3.5 h-3.5 text-rose-600 shrink-0" aria-hidden="true" />
        <span>NEEDS HUMAN</span>
      </span>
    );
  }

  return (
    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-amber-500/40 bg-amber-500/12 text-amber-900 text-xs font-mono font-semibold whitespace-nowrap shrink-0">
      <Clock className="w-3.5 h-3.5 text-amber-600 shrink-0" aria-hidden="true" />
      <span>WAITING</span>
    </span>
  );
}
