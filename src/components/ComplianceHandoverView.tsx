import { useState } from 'react';
import { CheckCircle2, ShieldCheck } from 'lucide-react';
import type { GovernanceOverview } from '../types/agent';

interface ComplianceHandoverViewProps {
  governance: GovernanceOverview | null;
  onAcceptHandover: (payload: {
    client_owner: string;
    h9loop_owner: string;
    accepted_by: string;
    popia_reviewed: boolean;
    notes: string;
  }) => Promise<void>;
}

export function ComplianceHandoverView({
  governance,
  onAcceptHandover,
}: ComplianceHandoverViewProps) {
  const [clientOwner, setClientOwner] = useState(
    governance?.acceptance.client_owner ?? 'Kerissa Naicker (Client Owner)',
  );
  const [h9loopOwner, setH9loopOwner] = useState(
    governance?.acceptance.h9loop_owner ?? 'H9loop Support Engineering Team (Primary Owner)',
  );
  const [acceptedBy, setAcceptedBy] = useState(governance?.acceptance.accepted_by ?? '');
  const [popiaReviewed, setPopiaReviewed] = useState(
    governance?.acceptance.popia_reviewed ?? true,
  );
  const [notes, setNotes] = useState(governance?.acceptance.notes ?? '');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState(false);

  if (!governance) {
    return (
      <div className="bg-white border border-slate-200 rounded-2xl p-12 text-center text-sm text-slate-500">
        Loading governance and POPIA specification...
      </div>
    );
  }

  const { metrics, baseline_and_target: bt, popia_note: popia, acceptance } = governance;

  const handleSignSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);
    setSavedNotice(false);
    setIsSubmitting(true);
    try {
      await onAcceptHandover({
        client_owner: clientOwner,
        h9loop_owner: h9loopOwner,
        accepted_by: acceptedBy,
        popia_reviewed: popiaReviewed,
        notes,
      });
      setSavedNotice(true);
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Failed to save acceptance');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Live Monitoring Metrics Strip (4-column KPI strip) */}
      <section className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
          <div>
            <h1 className="text-lg font-display font-bold text-slate-900">
              Operations Monitoring & Cost Cap
            </h1>
            <p className="text-xs text-slate-500">
              Model: <span className="font-mono text-slate-700">{governance.model}</span> · Fixed cost
              cap:{' '}
              <span className="font-mono tabular-nums text-slate-700">
                ${metrics.cost_cap_usd.toFixed(2)} USD
              </span>
            </p>
          </div>
          <span className="text-xs font-mono text-emerald-700 font-semibold tabular-nums">
            Remaining budget: ${metrics.remaining_budget_usd.toFixed(4)} USD
          </span>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="rounded-xl bg-sky-50/70 border border-sky-200/80 p-4">
            <p className="text-xs font-semibold text-sky-900">run_count</p>
            <p className="text-2xl font-bold font-mono tabular-nums text-sky-950 mt-1">
              {metrics.run_count}
            </p>
            <p className="text-xs text-sky-800/80 mt-0.5 font-mono tabular-nums">
              {metrics.done_count} DONE · {metrics.waiting_count} WAITING
            </p>
          </div>

          <div className="rounded-xl bg-rose-50/70 border border-rose-200/80 p-4">
            <p className="text-xs font-semibold text-rose-900">needs_human_rate</p>
            <p className="text-2xl font-bold font-mono tabular-nums text-rose-950 mt-1">
              {metrics.needs_human_rate}%
            </p>
            <p className="text-xs text-rose-800/80 mt-0.5 font-mono tabular-nums">
              {metrics.needs_human_count} stopped / flagged
            </p>
          </div>

          <div className="rounded-xl bg-amber-50/70 border border-amber-200/80 p-4">
            <p className="text-xs font-semibold text-amber-900">retry_rate</p>
            <p className="text-2xl font-bold font-mono tabular-nums text-amber-950 mt-1">
              {metrics.retry_rate}%
            </p>
            <p className="text-xs text-amber-800/80 mt-0.5 font-mono tabular-nums">
              {metrics.total_retries} total retries (max 2/step)
            </p>
          </div>

          <div className="rounded-xl bg-emerald-50/70 border border-emerald-200/80 p-4">
            <p className="text-xs font-semibold text-emerald-900">token_spend</p>
            <p className="text-2xl font-bold font-mono tabular-nums text-emerald-950 mt-1">
              ${metrics.token_spend_usd.toFixed(4)}
            </p>
            <p className="text-xs text-emerald-800/80 mt-0.5 font-mono tabular-nums">
              Cap: ${metrics.cost_cap_usd.toFixed(2)} USD
            </p>
          </div>
        </div>
      </section>

      {/* Baseline vs Target & POPIA Data Note */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4 shadow-xs">
          <h2 className="text-base font-display font-bold text-slate-900">
            Specification, Baseline & Target (R9)
          </h2>
          <p className="text-xs text-slate-600 leading-relaxed">{governance.purpose}</p>

          <div className="overflow-x-auto border border-slate-200 rounded-xl">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-sky-50/60 text-slate-700 font-semibold h-9">
                  <th className="px-3">Metric</th>
                  <th className="px-3 text-right">Baseline</th>
                  <th className="px-3 text-right">Target</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
                <tr className="h-9">
                  <td className="px-3 font-sans text-slate-800">Ungrounded / Hallucination Rate</td>
                  <td className="px-3 text-right text-slate-600">
                    {bt.baseline_hallucination_rate_pct}%
                  </td>
                  <td className="px-3 text-right text-emerald-700 font-semibold">
                    {bt.target_hallucination_rate_pct}%
                  </td>
                </tr>
                <tr className="h-9">
                  <td className="px-3 font-sans text-slate-800">STAR Structure Compliance</td>
                  <td className="px-3 text-right text-slate-600">
                    {bt.baseline_star_compliance_pct}%
                  </td>
                  <td className="px-3 text-right text-emerald-700 font-semibold">
                    {bt.target_star_compliance_pct}%
                  </td>
                </tr>
                <tr className="h-9">
                  <td className="px-3 font-sans text-slate-800">Automated Gate Enforcement</td>
                  <td className="px-3 text-right text-slate-600">
                    {bt.baseline_approval_gate_pct}%
                  </td>
                  <td className="px-3 text-right text-emerald-700 font-semibold">
                    {bt.target_approval_gate_pct}%
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          <div className="space-y-1.5">
            <h3 className="text-xs font-semibold text-slate-600">Fixed Out-of-Scope Boundaries</h3>
            <ul className="list-disc pl-5 text-xs text-slate-700 space-y-1">
              {governance.out_of_scope.map((item, idx) => (
                <li key={idx}>{item}</li>
              ))}
            </ul>
          </div>

          <div className="space-y-1.5 pt-1">
            <h3 className="text-xs font-semibold text-slate-600">
              Attachment Policies (5 MB Max Each)
            </h3>
            <div className="text-xs font-mono text-slate-700 space-y-1">
              <p>
                JOB_DESCRIPTION_FILES:{' '}
                {governance.input_constraints.attachment_policies.job_description_files.formats.join(
                  ', ',
                )}{' '}
                · max{' '}
                {governance.input_constraints.attachment_policies.job_description_files.max_files}{' '}
                file
              </p>
              <p>
                CV_FILES:{' '}
                {governance.input_constraints.attachment_policies.cv_files.formats.join(', ')} · max{' '}
                {governance.input_constraints.attachment_policies.cv_files.max_files} file
              </p>
              <p>
                COMPANY_INTERVIEW_DOCS:{' '}
                {governance.input_constraints.attachment_policies.company_interview_docs.formats.join(
                  ', ',
                )}{' '}
                · max{' '}
                {governance.input_constraints.attachment_policies.company_interview_docs.max_files}{' '}
                files
              </p>
            </div>
          </div>
        </section>

        <section className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4 shadow-xs">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-[#2563EB]" aria-hidden="true" />
            <h2 className="text-base font-display font-bold text-slate-900">
              POPIA Data Note & Secrets Isolation (R12)
            </h2>
          </div>

          <dl className="divide-y divide-slate-100 border border-slate-200 rounded-xl text-xs">
            <div className="p-3 grid grid-cols-1 sm:grid-cols-3 gap-1">
              <dt className="font-semibold text-slate-700">Responsible Party</dt>
              <dd className="sm:col-span-2 text-slate-600">{popia.responsible_party}</dd>
            </div>
            <div className="p-3 grid grid-cols-1 sm:grid-cols-3 gap-1">
              <dt className="font-semibold text-slate-700">Lawful Basis</dt>
              <dd className="sm:col-span-2 text-slate-600">{popia.lawful_basis}</dd>
            </div>
            <div className="p-3 grid grid-cols-1 sm:grid-cols-3 gap-1">
              <dt className="font-semibold text-slate-700">Personal Data Scope</dt>
              <dd className="sm:col-span-2 text-slate-600">{popia.data_categories}</dd>
            </div>
            <div className="p-3 grid grid-cols-1 sm:grid-cols-3 gap-1">
              <dt className="font-semibold text-slate-700">Cross-Border Check</dt>
              <dd className="sm:col-span-2 text-slate-600">{popia.cross_border_transfer_check}</dd>
            </div>
            <div className="p-3 grid grid-cols-1 sm:grid-cols-3 gap-1">
              <dt className="font-semibold text-slate-700">Retention Period</dt>
              <dd className="sm:col-span-2 text-slate-600">{popia.retention_period}</dd>
            </div>
            <div className="p-3 grid grid-cols-1 sm:grid-cols-3 gap-1">
              <dt className="font-semibold text-slate-700">Secrets Location</dt>
              <dd className="sm:col-span-2 font-mono text-slate-700">{popia.secrets_location}</dd>
            </div>
          </dl>
        </section>
      </div>

      {/* Rules R1-R14 Registry */}
      <section className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4 shadow-xs">
        <h2 className="text-base font-display font-bold text-slate-900">
          Agent Behavioural Specification (R1–R14)
        </h2>
        <div className="overflow-x-auto border border-slate-200 rounded-xl">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-amber-50/70 text-amber-950 font-semibold h-9">
                <th className="px-3">Rule</th>
                <th className="px-3">Title</th>
                <th className="px-3">Requirement</th>
                <th className="px-3">Enforcement Mechanism</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {governance.rules.map((rule) => (
                <tr key={rule.id} className="align-top hover:bg-amber-50/25">
                  <td className="px-3 py-2.5 font-mono font-bold text-amber-900 whitespace-nowrap">
                    {rule.id}
                  </td>
                  <td className="px-3 py-2.5 font-semibold text-slate-900 whitespace-nowrap">
                    {rule.title}
                  </td>
                  <td className="px-3 py-2.5 text-slate-700">{rule.description}</td>
                  <td className="px-3 py-2.5 text-slate-600">{rule.enforcement}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Handover Owners & Signed Client Acceptance */}
      <section className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
          <div>
            <h2 className="text-base font-display font-bold text-slate-900">
              Production Handover & Signed Client Acceptance (R14)
            </h2>
            <p className="text-xs text-slate-500">
              Requires POPIA note review and recorded acceptance before production release.
            </p>
          </div>
          {acceptance.accepted ? (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-emerald-300 bg-emerald-50 text-emerald-800 text-xs font-mono font-semibold">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" aria-hidden="true" />
              <span>SIGNED · {acceptance.accepted_at}</span>
            </span>
          ) : (
            <span className="text-xs font-mono text-amber-700 font-semibold">
              PENDING ACCEPTANCE
            </span>
          )}
        </div>

        <form onSubmit={handleSignSubmit} className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-1">
            <label htmlFor="client-owner" className="text-xs font-semibold text-slate-700">
              Named Client Owner
            </label>
            <input
              id="client-owner"
              type="text"
              value={clientOwner}
              onChange={(e) => setClientOwner(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900"
            />
          </div>

          <div className="space-y-1">
            <label htmlFor="h9loop-owner" className="text-xs font-semibold text-slate-700">
              Named H9loop Support Owner
            </label>
            <input
              id="h9loop-owner"
              type="text"
              value={h9loopOwner}
              onChange={(e) => setH9loopOwner(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900"
            />
          </div>

          <div className="space-y-1">
            <label htmlFor="signatory-name" className="text-xs font-semibold text-slate-700">
              Accepted By (Optional)
            </label>
            <input
              id="signatory-name"
              type="text"
              value={acceptedBy}
              onChange={(e) => setAcceptedBy(e.target.value)}
              placeholder="Defaults to Client Owner"
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900"
            />
          </div>

          <div className="space-y-1">
            <label htmlFor="handover-notes" className="text-xs font-semibold text-slate-700">
              Handover & Cost Cap Notes
            </label>
            <input
              id="handover-notes"
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900"
            />
          </div>

          <div className="md:col-span-2 flex flex-wrap items-center justify-between gap-4 pt-2">
            <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={popiaReviewed}
                onChange={(e) => setPopiaReviewed(e.target.checked)}
                className="rounded border-slate-300 text-[#EA580C] focus:ring-[#EA580C]"
              />
              <span>
                POPIA data note (responsible party, lawful basis, cross-border check, retention)
                reviewed and confirmed.
              </span>
            </label>

            <button
              type="submit"
              disabled={isSubmitting}
              className="px-4 py-2.5 rounded-xl bg-[#F97316] hover:bg-[#EA580C] active:translate-y-0.5 text-white text-sm font-semibold shadow-[0_2px_0_0_#C2410C] transition-all whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
            >
              {isSubmitting ? 'Recording...' : 'Record Signed Acceptance'}
            </button>
          </div>

          {submitError && (
            <p className="md:col-span-2 text-xs text-rose-700" role="alert">
              {submitError}
            </p>
          )}
          {savedNotice && (
            <p className="md:col-span-2 text-xs text-emerald-700 font-semibold">
              Signed client acceptance persisted to immutable workspace governance record.
            </p>
          )}
        </form>
      </section>
    </div>
  );
}
