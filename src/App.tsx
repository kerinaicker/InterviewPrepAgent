/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useState } from 'react';
import { ComplianceHandoverView } from './components/ComplianceHandoverView';
import { PrepWorkspace } from './components/PrepWorkspace';
import { RunAuditView } from './components/RunAuditView';
import { TestSuiteView } from './components/TestSuiteView';
import type {
  GovernanceOverview,
  RunDetailResponse,
  RunRecord,
  TestScenarioResult,
  UploadedFilePayload,
} from './types/agent';

type ActiveTab = 'workspace' | 'audit' | 'tests' | 'compliance';

export default function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('workspace');
  const [jobDescription, setJobDescription] = useState('');
  const [applicantProfile, setApplicantProfile] = useState('');
  const [jobDescriptionFiles, setJobDescriptionFiles] = useState<UploadedFilePayload[]>([]);
  const [cvFiles, setCvFiles] = useState<UploadedFilePayload[]>([]);
  const [companyInterviewDocs, setCompanyInterviewDocs] = useState<UploadedFilePayload[]>([]);

  const [activeRun, setActiveRun] = useState<RunDetailResponse | null>(null);
  const [runs, setRuns] = useState<RunRecord[]>([]);
  const [auditDetail, setAuditDetail] = useState<RunDetailResponse | null>(null);
  const [testResults, setTestResults] = useState<TestScenarioResult[]>([]);
  const [governance, setGovernance] = useState<GovernanceOverview | null>(null);

  const [isRunning, setIsRunning] = useState(false);
  const [isApproving, setIsApproving] = useState(false);
  const [isLoadingAudit, setIsLoadingAudit] = useState(false);
  const [isRunningTests, setIsRunningTests] = useState(false);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  const loadRuns = useCallback(async () => {
    const res = await fetch('/api/runs');
    if (res.ok) {
      const data = await res.json();
      setRuns(data.runs ?? []);
    }
  }, []);

  const loadGovernance = useCallback(async () => {
    const res = await fetch('/api/governance');
    if (res.ok) {
      const data = (await res.json()) as GovernanceOverview;
      setGovernance(data);
    }
  }, []);

  const loadTests = useCallback(async () => {
    const res = await fetch('/api/tests');
    if (res.ok) {
      const data = await res.json();
      setTestResults(data.results ?? []);
    }
  }, []);

  useEffect(() => {
    void loadRuns();
    void loadGovernance();
    void loadTests();
  }, [loadRuns, loadGovernance, loadTests]);

  const fetchRunDetail = useCallback(async (runId: string): Promise<RunDetailResponse | null> => {
    const res = await fetch(`/api/runs/${encodeURIComponent(runId)}`);
    if (!res.ok) return null;
    return (await res.json()) as RunDetailResponse;
  }, []);

  const handleRunAgent = async () => {
    setErrorBanner(null);
    setIsRunning(true);
    try {
      const res = await fetch('/api/runs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          job_description_text: jobDescription,
          job_description_files: jobDescriptionFiles,
          applicant_profile_text: applicantProfile,
          cv_files: cvFiles,
          company_interview_docs: companyInterviewDocs,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorBanner(data.error || 'Failed to execute prep run.');
        return;
      }
      setActiveRun(data.detail);
      setAuditDetail(data.detail);
      await Promise.all([loadRuns(), loadGovernance()]);
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'Network error calling /api/runs.');
    } finally {
      setIsRunning(false);
    }
  };

  const handleApproveRun = async (approvedBy: string) => {
    if (!activeRun) return;
    setErrorBanner(null);
    setIsApproving(true);
    try {
      const res = await fetch(
        `/api/runs/${encodeURIComponent(activeRun.run_record.run_id)}/approve`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ approved_by: approvedBy }),
        },
      );
      const data = await res.json();
      if (!res.ok) {
        setErrorBanner(data.error || 'Approval failed.');
        return;
      }
      setActiveRun(data.detail);
      setAuditDetail(data.detail);
      await Promise.all([loadRuns(), loadGovernance()]);
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'Network error approving run.');
    } finally {
      setIsApproving(false);
    }
  };

  const handleRejectRun = async (reviewerName: string, reason: string) => {
    if (!activeRun) return;
    setErrorBanner(null);
    setIsApproving(true);
    try {
      const res = await fetch(
        `/api/runs/${encodeURIComponent(activeRun.run_record.run_id)}/reject`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ reviewer_name: reviewerName, reason }),
        },
      );
      const data = await res.json();
      if (!res.ok) {
        setErrorBanner(data.error || 'Rejection failed.');
        return;
      }
      setActiveRun(data.detail);
      setAuditDetail(data.detail);
      await Promise.all([loadRuns(), loadGovernance()]);
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'Network error flagging revision.');
    } finally {
      setIsApproving(false);
    }
  };

  const handleSelectAuditRun = async (runId: string) => {
    setIsLoadingAudit(true);
    try {
      const detail = await fetchRunDetail(runId);
      if (detail) setAuditDetail(detail);
    } finally {
      setIsLoadingAudit(false);
    }
  };

  const handleOpenRunInWorkspace = async (runId: string) => {
    const detail = await fetchRunDetail(runId);
    if (!detail) return;
    setActiveRun(detail);
    setAuditDetail(detail);
    if (detail.input_bundle) {
      setJobDescription(detail.input_bundle.job_description_text ?? '');
      setApplicantProfile(detail.input_bundle.applicant_profile_text ?? '');
    }
    setJobDescriptionFiles([]);
    setCvFiles([]);
    setCompanyInterviewDocs([]);
    setErrorBanner(null);
    setActiveTab('workspace');
  };

  const handleInspectRunFromTest = async (runId: string) => {
    setActiveTab('audit');
    await handleSelectAuditRun(runId);
  };

  const handleRunTests = async () => {
    setIsRunningTests(true);
    try {
      const res = await fetch('/api/tests/run', { method: 'POST' });
      const data = await res.json();
      if (res.ok && data.results) {
        setTestResults(data.results);
        await Promise.all([loadRuns(), loadGovernance()]);
      }
    } finally {
      setIsRunningTests(false);
    }
  };

  const handleAcceptHandover = async (payload: {
    client_owner: string;
    h9loop_owner: string;
    accepted_by: string;
    popia_reviewed: boolean;
    notes: string;
  }) => {
    const res = await fetch('/api/governance/accept', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || 'Failed to record acceptance.');
    }
    await loadGovernance();
  };

  const handleNewPrepRun = () => {
    setActiveRun(null);
    setErrorBanner(null);
    setJobDescription('');
    setApplicantProfile('');
    setJobDescriptionFiles([]);
    setCvFiles([]);
    setCompanyInterviewDocs([]);
    setActiveTab('workspace');
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#FFFBF5] text-[#111827]">
      {/* Colourful Studio Top Stripe */}
      <div className="h-1.5 w-full bg-gradient-to-r from-[#2563EB] via-[#F97316] to-[#10B981]" />

      {/* Strict 3-Zone Top Bar Contract */}
      <header className="bg-white/95 backdrop-blur border-b border-slate-200/80 sticky top-0 z-20">
        <div className="max-w-[1440px] mx-auto px-6 h-15 flex items-center justify-between gap-8">
          <button
            type="button"
            onClick={() => setActiveTab('workspace')}
            className="text-lg font-display font-bold tracking-tight text-slate-900 hover:text-[#2563EB] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            InterviewPrepAgent
          </button>

          <nav className="flex items-center gap-7 overflow-x-auto">
            {(
              [
                { id: 'workspace', label: 'Prep Workspace', accent: 'border-[#2563EB] text-[#1D4ED8]' },
                { id: 'audit', label: 'Run Audit', accent: 'border-[#7C3AED] text-[#6D28D9]' },
                { id: 'tests', label: 'Test Suite', accent: 'border-[#0D9488] text-[#0F766E]' },
                { id: 'compliance', label: 'Compliance', accent: 'border-[#EA580C] text-[#C2410C]' },
              ] as const
            ).map((item) => {
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`py-4 text-sm font-semibold border-b-[3px] transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? item.accent
                      : 'border-transparent text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          <div className="shrink-0">
            <button
              type="button"
              onClick={handleNewPrepRun}
              className="px-4 py-2 rounded-xl bg-[#F97316] hover:bg-[#EA580C] active:translate-y-0.5 text-white text-xs font-semibold shadow-[0_2px_0_0_#C2410C] transition-all whitespace-nowrap shrink-0 cursor-pointer"
            >
              New Prep Run
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-[1440px] w-full mx-auto px-6 py-7">
        {activeTab === 'workspace' && (
          <PrepWorkspace
            jobDescription={jobDescription}
            applicantProfile={applicantProfile}
            jobDescriptionFiles={jobDescriptionFiles}
            cvFiles={cvFiles}
            companyInterviewDocs={companyInterviewDocs}
            onChangeJobDescription={setJobDescription}
            onChangeApplicantProfile={setApplicantProfile}
            onChangeJobDescriptionFiles={setJobDescriptionFiles}
            onChangeCvFiles={setCvFiles}
            onChangeCompanyInterviewDocs={setCompanyInterviewDocs}
            activeRun={activeRun}
            isRunning={isRunning}
            isApproving={isApproving}
            errorBanner={errorBanner}
            onRunAgent={handleRunAgent}
            onApproveRun={handleApproveRun}
            onRejectRun={handleRejectRun}
            onLoadSample={() => {
              setErrorBanner(null);
            }}
            onClearInputs={() => {
              setJobDescription('');
              setApplicantProfile('');
              setJobDescriptionFiles([]);
              setCvFiles([]);
              setCompanyInterviewDocs([]);
              setErrorBanner(null);
            }}
          />
        )}

        {activeTab === 'audit' && (
          <RunAuditView
            runs={runs}
            selectedDetail={auditDetail}
            isLoadingDetail={isLoadingAudit}
            onSelectRun={handleSelectAuditRun}
            onOpenInWorkspace={handleOpenRunInWorkspace}
          />
        )}

        {activeTab === 'tests' && (
          <TestSuiteView
            results={testResults}
            isRunningTests={isRunningTests}
            onRunTests={handleRunTests}
            onInspectRun={handleInspectRunFromTest}
          />
        )}

        {activeTab === 'compliance' && (
          <ComplianceHandoverView
            governance={governance}
            onAcceptHandover={handleAcceptHandover}
          />
        )}
      </main>
    </div>
  );
}
