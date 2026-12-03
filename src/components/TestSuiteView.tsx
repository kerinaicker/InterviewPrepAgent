import { CheckCircle2, Play, XCircle, Clock } from 'lucide-react';
import type { TestScenarioResult } from '../types/agent';
import { StatusBadge } from './StatusBadge';

interface TestSuiteViewProps {
  results: TestScenarioResult[];
  isRunningTests: boolean;
  onRunTests: () => void;
  onInspectRun: (runId: string) => void;
}

export function TestSuiteView({
  results,
  isRunningTests,
  onRunTests,
  onInspectRun,
}: TestSuiteViewProps) {
  const passedCount = results.filter((r) => r.passed === true).length;
  const failedCount = results.filter((r) => r.passed === false).length;

  return (
    <section className="bg-white border border-slate-200 rounded-2xl p-6 space-y-5 shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-100">
        <div>
          <h1 className="text-lg font-display font-bold text-slate-900">
            Verification Test Suite (Scenarios S1–S8)
          </h1>
          <p className="text-xs text-slate-600 mt-0.5 font-mono tabular-nums">
            <span className="text-emerald-700 font-semibold">{passedCount} passed</span> ·{' '}
            <span className={failedCount > 0 ? 'text-rose-700 font-semibold' : 'text-slate-600'}>
              {failedCount} failed
            </span>{' '}
            · {results.length} total scenarios · logged with real run_id evidence
          </p>
        </div>

        <button
          type="button"
          onClick={onRunTests}
          disabled={isRunningTests}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#0D9488] hover:bg-[#0F766E] active:translate-y-0.5 text-white text-sm font-semibold shadow-[0_2px_0_0_#115E59] transition-all whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
        >
          {isRunningTests ? (
            <Clock className="w-4 h-4 animate-spin" aria-hidden="true" />
          ) : (
            <Play className="w-4 h-4 fill-current" aria-hidden="true" />
          )}
          <span>{isRunningTests ? 'Executing S1–S8...' : 'Run All Scenarios (S1–S8)'}</span>
        </button>
      </div>

      <div className="overflow-x-auto border border-slate-200 rounded-xl">
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="border-b border-slate-200 bg-teal-50/70 text-teal-950 font-semibold h-10">
              <th className="px-3">ID</th>
              <th className="px-3">Scenario</th>
              <th className="px-3">Rules</th>
              <th className="px-3">Expected</th>
              <th className="px-3">Actual</th>
              <th className="px-3">Result</th>
              <th className="px-3">Run Record</th>
              <th className="px-3">Execution Evidence</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {results.map((row) => (
              <tr key={row.scenario_id} className="hover:bg-teal-50/30 transition-colors">
                <td className="px-3 py-3 font-mono font-bold text-teal-900 whitespace-nowrap">
                  {row.scenario_id}
                </td>
                <td className="px-3 py-3 font-semibold text-slate-900">{row.name}</td>
                <td className="px-3 py-3 font-mono text-slate-600 whitespace-nowrap">
                  {row.rule_targets.join(', ')}
                </td>
                <td className="px-3 py-3 whitespace-nowrap">
                  <StatusBadge status={row.expected_status} />
                </td>
                <td className="px-3 py-3 whitespace-nowrap">
                  {row.actual_status === 'NOT_RUN' ? (
                    <span className="font-mono text-slate-400">NOT RUN</span>
                  ) : (
                    <StatusBadge status={row.actual_status} />
                  )}
                </td>
                <td className="px-3 py-3 whitespace-nowrap font-mono">
                  {row.passed === null ? (
                    <span className="text-slate-400">—</span>
                  ) : row.passed ? (
                    <span className="inline-flex items-center gap-1 text-emerald-700 font-semibold">
                      <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>PASS</span>
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-rose-700 font-semibold">
                      <XCircle className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>FAIL</span>
                    </span>
                  )}
                </td>
                <td className="px-3 py-3 font-mono whitespace-nowrap">
                  {row.run_id ? (
                    <button
                      type="button"
                      onClick={() => onInspectRun(row.run_id!)}
                      className="text-[#2563EB] hover:underline font-semibold cursor-pointer"
                    >
                      {row.run_id}
                    </button>
                  ) : (
                    <span className="text-slate-400">—</span>
                  )}
                </td>
                <td className="px-3 py-3 text-slate-600 max-w-xs">{row.notes}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
