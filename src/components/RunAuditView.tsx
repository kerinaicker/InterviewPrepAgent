import { useMemo, useState } from 'react';
import { Copy, Check, ExternalLink, Search } from 'lucide-react';
import type { GateId, RunDetailResponse, RunRecord, RunStatus } from '../types/agent';
import { StatusBadge } from './StatusBadge';

interface RunAuditViewProps {
  runs: RunRecord[];
  selectedDetail: RunDetailResponse | null;
  isLoadingDetail: boolean;
  onSelectRun: (runId: string) => void;
  onOpenInWorkspace: (runId: string) => void;
}

type FileTab =
  | 'run_record.json'
  | 'input_bundle.json'
  | 'validated_input.json'
  | 'draft_prep_pack.json'
  | 'approved_prep_pack.json';

export function RunAuditView({
  runs,
  selectedDetail,
  isLoadingDetail,
  onSelectRun,
  onOpenInWorkspace,
}: RunAuditViewProps) {
  const [statusFilter, setStatusFilter] = useState<'ALL' | RunStatus>('ALL');
  const [searchTerm, setSearchTerm] = useState('');
  const [activeFileTab, setActiveFileTab] = useState<FileTab>('run_record.json');
  const [copied, setCopied] = useState(false);

  const filteredRuns = useMemo(() => {
    return runs.filter((r) => {
      if (statusFilter !== 'ALL' && r.status !== statusFilter) return false;
      if (searchTerm.trim() && !r.run_id.toLowerCase().includes(searchTerm.trim().toLowerCase())) {
        return false;
      }
      return true;
    });
  }, [runs, statusFilter, searchTerm]);

  const activeJsonPayload = useMemo(() => {
    if (!selectedDetail) return null;
    switch (activeFileTab) {
      case 'run_record.json':
        return selectedDetail.run_record;
      case 'input_bundle.json':
        return selectedDetail.input_bundle;
      case 'validated_input.json':
        return selectedDetail.validated_input;
      case 'draft_prep_pack.json':
        return selectedDetail.draft_prep_pack;
      case 'approved_prep_pack.json':
        return selectedDetail.approved_prep_pack;
    }
  }, [selectedDetail, activeFileTab]);

  const gateOrder: GateId[] = ['P1', 'P2', 'P3', 'P4', 'P5', 'P6', 'P7', 'P8'];

  const handleCopyJson = async () => {
    if (!activeJsonPayload) return;
    await navigator.clipboard.writeText(JSON.stringify(activeJsonPayload, null, 2));
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Left: Run History Table */}
      <section className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl p-5 space-y-4 shadow-xs">
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h1 className="text-lg font-display font-bold text-slate-900">Unsummarised Run Log</h1>
            <span className="text-xs font-mono tabular-nums text-violet-700 font-semibold">
              {runs.length} total runs
            </span>
          </div>

          <div className="flex flex-col sm:flex-row gap-2">
            <div className="relative flex-1">
              <Search
                className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2"
                aria-hidden="true"
              />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Filter by run_id..."
                className="w-full pl-8 pr-3 py-1.5 rounded-xl border border-slate-300 text-xs font-mono text-slate-900 focus:outline-none focus:ring-2 focus:ring-violet-500/25 focus:border-violet-600"
              />
            </div>

            <div className="flex items-center gap-1 p-1 bg-violet-50 border border-violet-200/70 rounded-xl shrink-0">
              {(['ALL', 'WAITING', 'DONE', 'NEEDS HUMAN'] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setStatusFilter(tab)}
                  className={`px-2.5 py-1 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                    statusFilter === tab
                      ? 'bg-[#7C3AED] text-white shadow-xs'
                      : 'text-violet-900 hover:bg-violet-100'
                  }`}
                >
                  {tab === 'NEEDS HUMAN' ? 'HUMAN' : tab}
                </button>
              ))}
            </div>
          </div>
        </div>

        {filteredRuns.length === 0 ? (
          <div className="py-12 text-center border border-dashed border-slate-200 rounded-xl text-xs text-slate-500">
            No matching runs recorded yet.
          </div>
        ) : (
          <div className="overflow-x-auto border border-slate-200 rounded-xl">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-violet-50/50 text-slate-700 font-semibold h-9">
                  <th className="px-3">Run ID</th>
                  <th className="px-2 text-right">Retries</th>
                  <th className="px-3 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredRuns.map((run) => {
                  const isSelected = selectedDetail?.run_record.run_id === run.run_id;
                  return (
                    <tr
                      key={run.run_id}
                      onClick={() => onSelectRun(run.run_id)}
                      className={`h-10 cursor-pointer transition-colors ${
                        isSelected ? 'bg-violet-50' : 'hover:bg-slate-50'
                      }`}
                    >
                      <td className="px-3 font-mono text-slate-900 truncate max-w-[170px]">
                        {run.run_id}
                      </td>
                      <td className="px-2 text-right font-mono tabular-nums text-slate-600">
                        {run.retry_count}/2
                      </td>
                      <td className="px-3 text-right">
                        <StatusBadge status={run.status} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Right: Gates Evidence & Unsummarised Handoff Files */}
      <section className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl p-6 space-y-5 shadow-xs">
        {!selectedDetail && !isLoadingDetail ? (
          <div className="py-16 text-center border border-dashed border-violet-200 bg-violet-50/30 rounded-xl text-xs text-slate-600">
            Select any run on the left to inspect its unsummarised run_record.json, P1–P8 gates
            evidence, input SHA-256 hashes, and handoff files.
          </div>
        ) : isLoadingDetail ? (
          <div className="py-16 text-center text-xs text-slate-500">Loading run artifacts...</div>
        ) : (
          selectedDetail && (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-100">
                <div>
                  <div className="flex items-center gap-2.5 flex-wrap">
                    <h2 className="text-base font-bold font-mono text-slate-900">
                      {selectedDetail.run_record.run_id}
                    </h2>
                    <StatusBadge status={selectedDetail.run_record.status} />
                  </div>
                  <p className="text-xs font-mono text-slate-500 mt-1 tabular-nums">
                    {selectedDetail.run_record.timestamp} · approval:{' '}
                    {selectedDetail.run_record.approval_status} · cost: $
                    {selectedDetail.run_record.token_usage.estimated_cost_usd.toFixed(6)}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => onOpenInWorkspace(selectedDetail.run_record.run_id)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-violet-300 bg-violet-50 hover:bg-violet-100 text-xs font-semibold text-violet-900 whitespace-nowrap cursor-pointer"
                >
                  <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Open in Workspace</span>
                </button>
              </div>

              {/* Attachment Metadata (R13) */}
              {selectedDetail.run_record.attachment_metadata &&
                selectedDetail.run_record.attachment_metadata.length > 0 && (
                  <div className="space-y-2">
                    <h3 className="text-xs font-semibold text-slate-600">
                      Attachment Metadata ({selectedDetail.run_record.attachment_metadata.length}{' '}
                      files)
                    </h3>
                    <div className="overflow-x-auto border border-slate-200 rounded-xl">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead>
                          <tr className="border-b border-slate-200 bg-sky-50/70 text-slate-700 font-semibold h-9">
                            <th className="px-3">File Name</th>
                            <th className="px-3">Type</th>
                            <th className="px-3 text-right">Size (Bytes)</th>
                            <th className="px-3">Extraction</th>
                            <th className="px-3 text-right">Chars</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 font-mono">
                          {selectedDetail.run_record.attachment_metadata.map((att, idx) => (
                            <tr key={idx} className="h-9">
                              <td className="px-3 text-slate-900">{att.file_name}</td>
                              <td className="px-3 text-slate-600">{att.file_type}</td>
                              <td className="px-3 text-right tabular-nums text-slate-600">
                                {att.size_bytes.toLocaleString()}
                              </td>
                              <td className="px-3">
                                <span
                                  className={
                                    att.extraction_status === 'EXTRACTED'
                                      ? 'text-emerald-700 font-semibold'
                                      : 'text-rose-700 font-semibold'
                                  }
                                >
                                  {att.extraction_status}
                                </span>
                              </td>
                              <td className="px-3 text-right tabular-nums text-slate-600">
                                {att.extracted_char_count.toLocaleString()}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}

              {/* Gates Evidence P1-P8 */}
              <div className="space-y-2">
                <h3 className="text-xs font-semibold text-slate-600">Gates Evidence (P1–P8)</h3>
                <div className="overflow-x-auto border border-slate-200 rounded-xl">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 bg-emerald-50/70 text-slate-700 font-semibold h-9">
                        <th className="px-3">Gate</th>
                        <th className="px-3">Verification</th>
                        <th className="px-3">State</th>
                        <th className="px-3">Evidence</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {gateOrder.map((gid) => {
                        const g = selectedDetail.run_record.gates_evidence?.[gid];
                        if (!g) return null;
                        return (
                          <tr key={gid} className="h-9">
                            <td className="px-3 font-mono font-semibold text-slate-900">{gid}</td>
                            <td className="px-3 text-slate-700">{g.label}</td>
                            <td className="px-3 font-mono whitespace-nowrap">
                              <span
                                className={
                                  g.passed
                                    ? 'text-emerald-700 font-semibold'
                                    : 'text-rose-700 font-semibold'
                                }
                              >
                                {g.passed ? 'PASS' : 'FAIL'}
                              </span>
                            </td>
                            <td className="px-3 font-mono text-slate-600">{g.evidence}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Handoff JSON Files Inspector */}
              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-xl">
                    {(
                      [
                        'run_record.json',
                        'input_bundle.json',
                        'validated_input.json',
                        'draft_prep_pack.json',
                        'approved_prep_pack.json',
                      ] as FileTab[]
                    ).map((fileTab) => (
                      <button
                        key={fileTab}
                        type="button"
                        onClick={() => setActiveFileTab(fileTab)}
                        className={`px-2.5 py-1 text-xs font-mono rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                          activeFileTab === fileTab
                            ? 'bg-white text-slate-900 shadow-xs font-semibold'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {fileTab}
                      </button>
                    ))}
                  </div>

                  <button
                    type="button"
                    onClick={handleCopyJson}
                    disabled={!activeJsonPayload}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 disabled:opacity-40 whitespace-nowrap cursor-pointer"
                  >
                    {copied ? (
                      <Check className="w-3.5 h-3.5 text-emerald-600" aria-hidden="true" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                    )}
                    <span>{copied ? 'Copied' : 'Copy JSON'}</span>
                  </button>
                </div>

                {activeJsonPayload ? (
                  <pre className="p-4 rounded-xl bg-slate-950 text-sky-100 text-xs font-mono overflow-x-auto max-h-[420px] leading-relaxed">
                    {JSON.stringify(activeJsonPayload, null, 2)}
                  </pre>
                ) : (
                  <div className="p-6 text-center border border-dashed border-slate-200 rounded-xl text-xs text-slate-500 font-mono">
                    {activeFileTab} not written for this run (locked or stopped prior to creation).
                  </div>
                )}
              </div>
            </>
          )
        )}
      </section>
    </div>
  );
}
