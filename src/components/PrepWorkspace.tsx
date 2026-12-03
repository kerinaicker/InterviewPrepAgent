import { useState } from 'react';
import {
  AlertTriangle,
  Briefcase,
  Building2,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Download,
  FileText,
  Lock,
  Paperclip,
  Play,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  UserCheck,
  X,
} from 'lucide-react';
import type {
  RuleId,
  RunDetailResponse,
  RunStatus,
  UploadedFilePayload,
} from '../types/agent';
import { StatusBadge } from './StatusBadge';

interface PrepWorkspaceProps {
  jobDescription: string;
  applicantProfile: string;
  jobDescriptionFiles: UploadedFilePayload[];
  cvFiles: UploadedFilePayload[];
  companyInterviewDocs: UploadedFilePayload[];
  onChangeJobDescription: (val: string) => void;
  onChangeApplicantProfile: (val: string) => void;
  onChangeJobDescriptionFiles: (files: UploadedFilePayload[]) => void;
  onChangeCvFiles: (files: UploadedFilePayload[]) => void;
  onChangeCompanyInterviewDocs: (files: UploadedFilePayload[]) => void;
  activeRun: RunDetailResponse | null;
  isRunning: boolean;
  isApproving: boolean;
  errorBanner: string | null;
  onRunAgent: () => void;
  onApproveRun: (approvedBy: string) => void;
  onRejectRun: (reviewerName: string, reason: string) => void;
  onLoadSample: () => void;
  onClearInputs: () => void;
}

const SAMPLE_JD = `Senior Full-Stack Engineer — Meridian FinOps Platform
We are seeking a Senior Full-Stack Engineer to build scalable financial operations dashboards and API workflows.
Requirements:
- 4+ years building TypeScript and React web applications
- Experience designing Node.js and Express REST APIs backed by PostgreSQL
- Proficiency with Docker, Kubernetes, and Terraform for cloud infrastructure
- Familiarity with SOC 2 compliance controls and OpenTelemetry observability
Responsibilities:
- Collaborate with product managers to deliver accessible customer-facing features
- Maintain automated CI/CD pipelines and peer code review standards.`;

const SAMPLE_PROFILE = `Thabo Mokoena — Software Engineer (5 years experience)
Experience:
- Senior Frontend & API Developer at FinLedger Labs (2022–Present): Built React and TypeScript customer portals and Express/Node.js backend endpoints connected to PostgreSQL. Reduced dashboard load time by 35% using query indexing.
- Software Developer at CapePay Systems (2020–2022): Developed REST API services, wrote automated unit tests, and collaborated in Agile Scrum sprints using GitHub Actions CI/CD.
Education: BSc Computer Science, University of Cape Town.`;

const EXAMPLE_MARKER = '[ADD YOUR REAL EXAMPLE]';
const HERO_ILLUSTRATION_PATH = '/src/assets/images/interview_prep_studio_1796306817997.jpg';

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function formatFriendlyRuntimeError(rawDetail: string): { headline: string; detail: string } {
  if (/503|UNAVAILABLE|high demand/i.test(rawDetail)) {
    return {
      headline: 'Gemini models are temporarily experiencing high demand (503).',
      detail: 'All local Step 1 checks and PDF/DOCX extraction succeeded. Wait a few seconds and click Retry Run.',
    };
  }
  if (/504|DEADLINE_EXCEEDED|timeout/i.test(rawDetail)) {
    return {
      headline: 'Model response exceeded timeout budget (504).',
      detail: 'Please retry once more; automated checks preserve your inputs cleanly.',
    };
  }
  return {
    headline: 'Execution Stopped (NEEDS HUMAN)',
    detail: rawDetail,
  };
}

async function readFilesAsPayloads(fileList: FileList | null): Promise<UploadedFilePayload[]> {
  if (!fileList || fileList.length === 0) return [];
  const results: UploadedFilePayload[] = [];
  for (const file of Array.from(fileList)) {
    const buffer = await file.arrayBuffer();
    const bytes = new Uint8Array(buffer);
    let binary = '';
    const chunkSize = 0x8000;
    for (let i = 0; i < bytes.length; i += chunkSize) {
      binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
    }
    results.push({
      file_name: file.name,
      mime_type: file.type || 'application/octet-stream',
      size_bytes: file.size,
      data_base64: btoa(binary),
    });
  }
  return results;
}

function renderHighlightedText(text: string) {
  if (!text.includes(EXAMPLE_MARKER)) {
    return <span>{text}</span>;
  }
  const parts = text.split(EXAMPLE_MARKER);
  return (
    <>
      {parts.map((part, idx) => (
        <span key={idx}>
          {part}
          {idx < parts.length - 1 && (
            <span className="inline-block mx-1 px-1.5 py-0.5 rounded-md bg-amber-100 border border-amber-300 text-amber-900 font-mono text-xs font-semibold">
              {EXAMPLE_MARKER}
            </span>
          )}
        </span>
      ))}
    </>
  );
}

function parseStarAnswer(answer: string): Array<{ label: string; body: string }> {
  const labels = ['Situation:', 'Task:', 'Action:', 'Result:'] as const;
  const indices = labels.map((l) => ({ label: l, index: answer.indexOf(l) }));
  if (indices.some((i) => i.index === -1)) {
    return [{ label: 'Answer', body: answer }];
  }
  return indices.map((item, idx) => {
    const start = item.index + item.label.length;
    const end = idx < indices.length - 1 ? indices[idx + 1].index : answer.length;
    return {
      label: item.label.replace(':', ''),
      body: answer.slice(start, end).trim(),
    };
  });
}

function getStarBadgeStyle(label: string): string {
  switch (label) {
    case 'Situation':
      return 'bg-sky-50 text-sky-800 border-sky-200';
    case 'Task':
      return 'bg-violet-50 text-violet-800 border-violet-200';
    case 'Action':
      return 'bg-orange-50 text-orange-800 border-orange-200';
    case 'Result':
      return 'bg-emerald-50 text-emerald-800 border-emerald-200';
    default:
      return 'bg-slate-100 text-slate-700 border-slate-200';
  }
}

function downloadJsonFile(filename: string, payload: unknown) {
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}

function downloadMarkdownFile(runDetail: RunDetailResponse) {
  const approved = runDetail.approved_prep_pack;
  if (!approved) return;
  const p = approved.prep_pack;
  const lines: string[] = [
    `# Approved Interview Prep Pack — ${approved.run_id}`,
    `Approved by: ${approved.approved_by} | Approved at: ${approved.approved_at}`,
    '',
    '## 1. Role Alignment Summary',
    p.role_alignment_summary,
    '',
    '## 2. Likely Interview Questions',
    ...p.likely_interview_questions.flatMap((q, i) => [
      `### ${i + 1}. ${q.question}`,
      `Rationale: ${q.rationale}`,
      q.suggested_answer,
      '',
    ]),
    '## 3. Experience Gaps',
    ...p.experience_gaps_and_followup_questions.experience_gaps.map(
      (g) => `- **${g.requirement}**: ${g.gap_note} (Prep: ${g.preparation_action})`,
    ),
    '',
    '## 4. Follow-Up Questions for the Interviewer',
    ...p.experience_gaps_and_followup_questions.questions_for_interviewer.map(
      (fq, i) => `${i + 1}. ${fq}`,
    ),
    '',
    '## 5. Verification Checklist',
    ...p.verification_checklist.map(
      (v) => `- [${v.passed ? 'x' : ' '}] ${v.rule_id} — ${v.check}: ${v.note}`,
    ),
  ];

  const blob = new Blob([lines.join('\n')], { type: 'text/markdown' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = `approved_prep_pack_${approved.run_id}.md`;
  anchor.click();
  URL.revokeObjectURL(url);
}

export function PrepWorkspace({
  jobDescription,
  applicantProfile,
  jobDescriptionFiles,
  cvFiles,
  companyInterviewDocs,
  onChangeJobDescription,
  onChangeApplicantProfile,
  onChangeJobDescriptionFiles,
  onChangeCvFiles,
  onChangeCompanyInterviewDocs,
  activeRun,
  isRunning,
  isApproving,
  errorBanner,
  onRunAgent,
  onApproveRun,
  onRejectRun,
  onLoadSample,
  onClearInputs,
}: PrepWorkspaceProps) {
  const [rejectReason, setRejectReason] = useState('');
  const [showRejectBox, setShowRejectBox] = useState(false);
  const [showExtractedPanel, setShowExtractedPanel] = useState(false);
  const [heroImgFailed, setHeroImgFailed] = useState(false);

  const jdLen = jobDescription.trim().length;
  const profileLen = applicantProfile.trim().length;

  const currentStatus: RunStatus = activeRun ? activeRun.run_record.status : 'WAITING';
  const record = activeRun?.run_record ?? null;
  const draft = activeRun?.draft_prep_pack ?? null;
  const approvedPack = activeRun?.approved_prep_pack ?? null;
  const validated = activeRun?.validated_input ?? null;

  const isStep1Stop =
    validated &&
    (validated.validation_status === 'FAILED_MISSING_OR_LENGTH' ||
      validated.validation_status === 'FAILED_ATTACHMENT_POLICY' ||
      validated.validation_status === 'FAILED_EXTRACTION' ||
      validated.validation_status === 'FAILED_PROMPT_INJECTION');

  const automatedRuleOrder: RuleId[] = ['R1', 'R2', 'R3', 'R4', 'R5', 'R6', 'R8'];

  return (
    <div className="space-y-6">
      {/* Cheerful Compact Studio Intro Strip */}
      <div className="rounded-2xl bg-gradient-to-r from-sky-50 via-amber-50/70 to-emerald-50 border border-slate-200/90 px-6 py-4 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-0.5 max-w-2xl">
          <h1 className="text-xl sm:text-2xl font-display font-bold tracking-tight text-slate-900">
            Turn your job description & CV into a grounded interview prep pack
          </h1>
          <p className="text-sm text-slate-600">
            Every claim stays 100% anchored to your real experience, STAR answers pop cleanly, and exports unlock automatically.
          </p>
        </div>

        <div className="flex items-center gap-4 text-xs font-medium text-slate-600 shrink-0">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-sm bg-[#2563EB]" aria-hidden="true" />
            <span>Step 1 Validate</span>
          </span>
          <span aria-hidden="true">→</span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-sm bg-[#F97316]" aria-hidden="true" />
            <span>Step 2 Build & Verify</span>
          </span>
          <span aria-hidden="true">→</span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-sm bg-[#10B981]" aria-hidden="true" />
            <span>Step 3 Export</span>
          </span>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Column: Vibrant Inputs, Attachments & 3-Step Pipeline */}
        <section className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl p-6 space-y-5 shadow-xs">
          <div className="flex items-center justify-between gap-4 pb-4 border-b border-slate-100">
            <div>
              <h2 className="text-lg font-display font-bold text-slate-900">Prep Run Inputs</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Text (50–15,000 chars) or files (max 5 MB each)
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => {
                  onChangeJobDescription(SAMPLE_JD);
                  onChangeApplicantProfile(SAMPLE_PROFILE);
                  onLoadSample();
                }}
                disabled={isRunning}
                className="px-3 py-1.5 text-xs font-semibold text-[#1D4ED8] bg-sky-50 hover:bg-sky-100 border border-sky-200 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
              >
                Load Sample
              </button>
              <button
                type="button"
                onClick={onClearInputs}
                disabled={isRunning}
                className="p-2 text-xs font-medium text-slate-500 hover:text-rose-700 hover:bg-rose-50 rounded-lg border border-transparent hover:border-rose-200 transition-colors shrink-0 cursor-pointer disabled:opacity-50"
                title="Clear all inputs and attachments"
                aria-label="Clear all inputs and attachments"
              >
                <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>
          </div>

          {/* 1. JOB_DESCRIPTION Text + Screenshot/PDF Upload */}
          <div className="space-y-2 rounded-xl bg-sky-50/45 border border-sky-200/80 p-3.5">
            <div className="flex items-baseline justify-between gap-2">
              <label
                htmlFor="job-description-input"
                className="inline-flex items-center gap-1.5 text-sm font-semibold text-sky-950"
              >
                <Briefcase className="w-4 h-4 text-[#2563EB]" aria-hidden="true" />
                <span>Job Description</span>
              </label>
              <span
                className={`text-xs font-mono tabular-nums ${
                  jdLen > 15000 || (jdLen > 0 && jdLen < 50 && jobDescriptionFiles.length === 0)
                    ? 'text-rose-600 font-semibold'
                    : 'text-sky-800/75'
                }`}
              >
                {jdLen.toLocaleString()} / 15,000 chars
              </span>
            </div>
            <textarea
              id="job-description-input"
              rows={5}
              value={jobDescription}
              onChange={(e) => onChangeJobDescription(e.target.value)}
              placeholder="Paste the job description text, or attach a job description screenshot/PDF below..."
              className="w-full rounded-xl border border-sky-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#2563EB]/25 focus:border-[#2563EB] transition-colors resize-y"
            />

            <div className="flex items-center justify-between gap-2 pt-0.5">
              <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-sky-300 bg-white hover:bg-sky-50 text-xs font-semibold text-sky-900 cursor-pointer transition-colors whitespace-nowrap">
                <Paperclip className="w-3.5 h-3.5 text-[#2563EB]" aria-hidden="true" />
                <span>Attach JD Screenshot / PDF</span>
                <input
                  type="file"
                  accept=".png,.jpg,.jpeg,.pdf"
                  className="sr-only"
                  disabled={isRunning}
                  onChange={async (e) => {
                    const files = await readFilesAsPayloads(e.target.files);
                    if (files.length > 0) onChangeJobDescriptionFiles(files);
                    e.target.value = '';
                  }}
                />
              </label>
              <span className="text-xs text-sky-800/75 font-mono">PNG, JPG, PDF · max 5 MB</span>
            </div>
            {jobDescriptionFiles.length > 0 && (
              <ul className="space-y-1">
                {jobDescriptionFiles.map((f, idx) => (
                  <li
                    key={`${f.file_name}_${idx}`}
                    className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-lg border border-sky-200 bg-white text-xs"
                  >
                    <span className="truncate font-mono text-slate-800">
                      {f.file_name} · {formatBytes(f.size_bytes)}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        onChangeJobDescriptionFiles(
                          jobDescriptionFiles.filter((_, i) => i !== idx),
                        )
                      }
                      className="text-slate-400 hover:text-rose-600 shrink-0 cursor-pointer"
                      aria-label={`Remove ${f.file_name}`}
                    >
                      <X className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/* 2. APPLICANT_PROFILE Text + CV Upload */}
          <div className="space-y-2 rounded-xl bg-emerald-50/45 border border-emerald-200/80 p-3.5">
            <div className="flex items-baseline justify-between gap-2">
              <label
                htmlFor="applicant-profile-input"
                className="inline-flex items-center gap-1.5 text-sm font-semibold text-emerald-950"
              >
                <UserCheck className="w-4 h-4 text-[#059669]" aria-hidden="true" />
                <span>Applicant Profile & CV</span>
              </label>
              <span
                className={`text-xs font-mono tabular-nums ${
                  profileLen > 15000 || (profileLen > 0 && profileLen < 50 && cvFiles.length === 0)
                    ? 'text-rose-600 font-semibold'
                    : 'text-emerald-800/75'
                }`}
              >
                {profileLen.toLocaleString()} / 15,000 chars
              </span>
            </div>
            <textarea
              id="applicant-profile-input"
              rows={5}
              value={applicantProfile}
              onChange={(e) => onChangeApplicantProfile(e.target.value)}
              placeholder="Paste your background notes, or attach your CV file (PDF/DOCX) below..."
              className="w-full rounded-xl border border-emerald-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/25 focus:border-emerald-600 transition-colors resize-y"
            />

            <div className="flex items-center justify-between gap-2 pt-0.5">
              <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-emerald-300 bg-white hover:bg-emerald-50 text-xs font-semibold text-emerald-900 cursor-pointer transition-colors whitespace-nowrap">
                <Paperclip className="w-3.5 h-3.5 text-[#059669]" aria-hidden="true" />
                <span>Attach CV (PDF / DOCX)</span>
                <input
                  type="file"
                  accept=".pdf,.docx"
                  className="sr-only"
                  disabled={isRunning}
                  onChange={async (e) => {
                    const files = await readFilesAsPayloads(e.target.files);
                    if (files.length > 0) onChangeCvFiles(files);
                    e.target.value = '';
                  }}
                />
              </label>
              <span className="text-xs text-emerald-800/75 font-mono">PDF, DOCX · max 5 MB</span>
            </div>
            {cvFiles.length > 0 && (
              <ul className="space-y-1">
                {cvFiles.map((f, idx) => (
                  <li
                    key={`${f.file_name}_${idx}`}
                    className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-lg border border-emerald-200 bg-white text-xs"
                  >
                    <span className="truncate font-mono text-slate-800">
                      {f.file_name} · {formatBytes(f.size_bytes)}
                    </span>
                    <button
                      type="button"
                      onClick={() => onChangeCvFiles(cvFiles.filter((_, i) => i !== idx))}
                      className="text-slate-400 hover:text-rose-600 shrink-0 cursor-pointer"
                      aria-label={`Remove ${f.file_name}`}
                    >
                      <X className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/* 3. COMPANY_INTERVIEW_DOCS Upload (Optional, max 3 files) */}
          <div className="space-y-2 rounded-xl bg-amber-50/50 border border-amber-200/80 p-3.5">
            <div className="flex items-baseline justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-amber-950">
                <Building2 className="w-4 h-4 text-[#D97706]" aria-hidden="true" />
                <span>Company Interview Docs (Optional)</span>
              </span>
              <span className="text-xs font-mono tabular-nums text-amber-800/80">
                {companyInterviewDocs.length} / 3 files
              </span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-amber-300 bg-white hover:bg-amber-50 text-xs font-semibold text-amber-950 cursor-pointer transition-colors whitespace-nowrap">
                <Paperclip className="w-3.5 h-3.5 text-[#D97706]" aria-hidden="true" />
                <span>Attach Company Interview Docs</span>
                <input
                  type="file"
                  multiple
                  accept=".pdf,.docx,.png,.jpg,.jpeg"
                  className="sr-only"
                  disabled={isRunning}
                  onChange={async (e) => {
                    const files = await readFilesAsPayloads(e.target.files);
                    if (files.length > 0) {
                      onChangeCompanyInterviewDocs([...companyInterviewDocs, ...files]);
                    }
                    e.target.value = '';
                  }}
                />
              </label>
              <span className="text-xs text-amber-800/80 font-mono">
                PDF, DOCX, PNG, JPG · max 5 MB
              </span>
            </div>
            {companyInterviewDocs.length > 0 && (
              <ul className="space-y-1">
                {companyInterviewDocs.map((f, idx) => (
                  <li
                    key={`${f.file_name}_${idx}`}
                    className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-lg border border-amber-200 bg-white text-xs"
                  >
                    <span className="truncate font-mono text-slate-800">
                      {f.file_name} · {formatBytes(f.size_bytes)}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        onChangeCompanyInterviewDocs(
                          companyInterviewDocs.filter((_, i) => i !== idx),
                        )
                      }
                      className="text-slate-400 hover:text-rose-600 shrink-0 cursor-pointer"
                      aria-label={`Remove ${f.file_name}`}
                    >
                      <X className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <button
            type="button"
            onClick={onRunAgent}
            disabled={isRunning}
            className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] active:translate-y-0.5 text-white text-sm font-semibold shadow-[0_3px_0_0_#1E40AF] transition-all whitespace-nowrap cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
          >
            {isRunning ? (
              <Clock className="w-4 h-4 shrink-0 animate-spin" aria-hidden="true" />
            ) : (
              <Play className="w-4 h-4 shrink-0 fill-current" aria-hidden="true" />
            )}
            <span>{isRunning ? 'Building & Verifying Prep Pack...' : 'Generate Prep Pack'}</span>
          </button>

          {/* 3-Step Pipeline Trace */}
          <div className="pt-3 border-t border-slate-100 space-y-2.5">
            <h3 className="text-xs font-semibold text-slate-600 tracking-wide">
              Execution Pipeline (Isolated Steps)
            </h3>

            <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden bg-slate-50/40">
              <div className="px-3.5 py-2.5 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-slate-900">
                    1. InputAndAttachmentValidator
                  </p>
                  <p className="text-xs text-slate-500 truncate">
                    input_bundle.json → validated_input.json
                  </p>
                </div>
                <span
                  className={`text-xs font-mono font-semibold whitespace-nowrap shrink-0 ${
                    record?.step_trace.step_1_input_and_attachment_validator === 'PASSED'
                      ? 'text-emerald-700'
                      : record?.step_trace.step_1_input_and_attachment_validator === 'FAILED'
                        ? 'text-rose-700'
                        : 'text-slate-600'
                  }`}
                >
                  {record
                    ? record.step_trace.step_1_input_and_attachment_validator
                    : isRunning
                      ? 'RUNNING'
                      : 'READY'}
                </span>
              </div>

              <div className="px-3.5 py-2.5 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-slate-900">2. PrepPackBuilder</p>
                  <p className="text-xs text-slate-500 truncate">
                    validated_input.json → draft_prep_pack.json
                  </p>
                </div>
                <span
                  className={`text-xs font-mono font-semibold whitespace-nowrap shrink-0 ${
                    record?.step_trace.step_2_prep_pack_builder === 'PASSED'
                      ? 'text-emerald-700'
                      : record?.step_trace.step_2_prep_pack_builder === 'FAILED'
                        ? 'text-rose-700'
                        : 'text-slate-600'
                  }`}
                >
                  {record
                    ? `${record.step_trace.step_2_prep_pack_builder} (${record.retry_count}/2)`
                    : isRunning
                      ? 'RUNNING'
                      : 'PENDING'}
                </span>
              </div>

              <div className="px-3.5 py-2.5 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-slate-900">3. Finalization & Export</p>
                  <p className="text-xs text-slate-500 truncate">
                    draft_prep_pack.json → approved_prep_pack.json
                  </p>
                </div>
                <span
                  className={`inline-flex items-center gap-1 text-xs font-mono font-semibold whitespace-nowrap shrink-0 ${
                    record?.step_trace.step_3_applicant_reviewer === 'APPROVED'
                      ? 'text-emerald-700'
                      : record?.step_trace.step_3_applicant_reviewer === 'REJECTED'
                        ? 'text-rose-700'
                        : 'text-slate-600'
                  }`}
                >
                  {(!record || record.step_trace.step_3_applicant_reviewer === 'LOCKED') && (
                    <Lock className="w-3 h-3 text-slate-400" aria-hidden="true" />
                  )}
                  <span>
                    {record ? record.step_trace.step_3_applicant_reviewer : 'LOCKED'}
                  </span>
                </span>
              </div>
            </div>
          </div>
        </section>

        {/* Right Column: Extracted Text & Draft Review Panel */}
        <section className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl p-6 space-y-6 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-100">
            <div className="space-y-1 min-w-0">
              <div className="flex items-center gap-3 flex-wrap">
                <h2 className="text-lg font-display font-bold text-slate-900">
                  Prep Pack Review Studio
                </h2>
                <StatusBadge status={currentStatus} />
              </div>
              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 font-mono tabular-nums">
                <span>{record ? record.run_id : 'No active run'}</span>
                {record && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>retries: {record.retry_count}/2</span>
                    <span aria-hidden="true">·</span>
                    <span>files: {record.attachment_metadata?.length ?? 0}</span>
                    <span aria-hidden="true">·</span>
                    <span>approval: {record.approval_status}</span>
                    <span aria-hidden="true">·</span>
                    <span>tokens: {record.token_usage.total_tokens.toLocaleString()}</span>
                  </>
                )}
              </div>
            </div>

            {approvedPack && (
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() =>
                    downloadJsonFile(`approved_prep_pack_${approvedPack.run_id}.json`, approvedPack)
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 text-xs font-semibold text-emerald-900 transition-colors whitespace-nowrap cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Export JSON</span>
                </button>
                <button
                  type="button"
                  onClick={() => activeRun && downloadMarkdownFile(activeRun)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-sky-300 bg-sky-50 hover:bg-sky-100 text-xs font-semibold text-sky-900 transition-colors whitespace-nowrap cursor-pointer"
                >
                  <FileText className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Export Markdown</span>
                </button>
              </div>
            )}
          </div>

          {errorBanner && (
            <div
              role="alert"
              className="rounded-xl border border-rose-300 bg-rose-50 px-4 py-3 text-sm text-rose-900 flex items-start gap-2.5"
            >
              <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0 text-rose-600" aria-hidden="true" />
              <span>{errorBanner}</span>
            </div>
          )}

          {/* Extracted Attachments & Text Review Drawer */}
          {!isRunning && validated && validated.attachments_meta.length > 0 && (
            <div className="border border-slate-200 rounded-xl overflow-hidden">
              <button
                type="button"
                onClick={() => setShowExtractedPanel((v) => !v)}
                className="w-full px-4 py-2.5 flex items-center justify-between gap-2 text-xs font-semibold text-slate-800 bg-amber-50/70 hover:bg-amber-100/70 transition-colors cursor-pointer"
              >
                <span>
                  Attachment Extraction Review ({validated.attachments_meta.length} file
                  {validated.attachments_meta.length === 1 ? '' : 's'})
                </span>
                {showExtractedPanel ? (
                  <ChevronUp className="w-4 h-4 text-slate-500" aria-hidden="true" />
                ) : (
                  <ChevronDown className="w-4 h-4 text-slate-500" aria-hidden="true" />
                )}
              </button>
              {showExtractedPanel && (
                <div className="p-4 space-y-3 border-t border-slate-200 text-xs">
                  <div className="overflow-x-auto border border-slate-200 rounded-lg">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="border-b border-slate-200 bg-slate-50 text-slate-600 font-semibold h-8">
                          <th className="px-2.5">File</th>
                          <th className="px-2.5">Category</th>
                          <th className="px-2.5 text-right">Size</th>
                          <th className="px-2.5">Status</th>
                          <th className="px-2.5 text-right">Chars</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200 font-mono">
                        {validated.attachments_meta.map((att, idx) => (
                          <tr key={idx} className="h-8">
                            <td className="px-2.5 text-slate-900">{att.file_name}</td>
                            <td className="px-2.5 text-slate-600">{att.category}</td>
                            <td className="px-2.5 text-right tabular-nums text-slate-600">
                              {formatBytes(att.size_bytes)}
                            </td>
                            <td className="px-2.5">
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
                            <td className="px-2.5 text-right tabular-nums text-slate-600">
                              {att.extracted_char_count.toLocaleString()}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  {validated.company_docs_text && (
                    <div className="space-y-1">
                      <p className="font-semibold text-slate-700">
                        Extracted COMPANY_INTERVIEW_DOCS Text
                      </p>
                      <pre className="p-3 rounded-lg bg-slate-50 border border-slate-200 text-xs font-mono text-slate-700 whitespace-pre-wrap max-h-40 overflow-y-auto">
                        {validated.company_docs_text}
                      </pre>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Automated Checks Matrix (R1-R8) */}
          {record && Object.keys(record.rule_check_results).length > 0 && (
            <div className="space-y-2">
              <p className="text-xs font-semibold text-slate-600">Automated Rule Verification</p>
              <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-7 gap-2">
                {automatedRuleOrder.map((ruleId) => {
                  const res = record.rule_check_results[ruleId];
                  if (!res) {
                    return (
                      <div
                        key={ruleId}
                        className="px-2.5 py-2 rounded-lg border border-slate-200 bg-slate-50 text-xs font-mono text-slate-400"
                      >
                        {ruleId}: —
                      </div>
                    );
                  }
                  return (
                    <div
                      key={ruleId}
                      title={res.reason}
                      className={`px-2.5 py-2 rounded-lg border text-xs font-mono flex items-center justify-between gap-1 ${
                        res.passed
                          ? 'border-emerald-300 bg-emerald-50 text-emerald-800'
                          : 'border-rose-300 bg-rose-50 text-rose-800'
                      }`}
                    >
                      <span className="font-semibold">{ruleId}</span>
                      <span>{res.passed ? 'PASS' : 'FAIL'}</span>
                    </div>
                  );
                })}
              </div>
              {record.failed_checks.length > 0 && !record.error_detail && (
                <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-900 space-y-1">
                  {record.failed_checks.map((fc) => (
                    <p key={fc}>
                      <span className="font-mono font-semibold">{fc}:</span>{' '}
                      {record.rule_check_results[fc]?.reason ?? 'Rule failed'}
                    </p>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Empty State with Cheerful Studio Illustration */}
          {!activeRun && !isRunning && (
            <div className="space-y-6">
              {!heroImgFailed ? (
                <div className="overflow-hidden rounded-2xl border border-slate-200 bg-amber-50/40">
                  <img
                    src={HERO_ILLUSTRATION_PATH}
                    alt="Colorful editorial studio desk illustration with laptop showing structured interview prep cards and highlighters"
                    referrerPolicy="no-referrer"
                    onError={() => setHeroImgFailed(true)}
                    className="w-full h-56 sm:h-64 object-cover object-center"
                  />
                </div>
              ) : (
                <div className="rounded-2xl border border-dashed border-sky-300 bg-gradient-to-br from-sky-50 via-amber-50 to-emerald-50 py-10 px-6 text-center space-y-2">
                  <ShieldCheck className="w-9 h-9 text-[#2563EB] mx-auto" aria-hidden="true" />
                  <p className="text-sm font-display font-bold text-slate-900">
                    Grounded Interview Studio
                  </p>
                </div>
              )}

              <div className="space-y-3">
                <div className="space-y-1">
                  <h3 className="text-base font-display font-bold text-slate-900">
                    Ready to Build Your 5-Section Interview Game Plan
                  </h3>
                  <p className="text-sm text-slate-600 leading-relaxed">
                    Paste text or attach a job screenshot/PDF, your CV (PDF/DOCX), and optional
                    company interview docs. Every claim stays grounded in your profile or gets tagged{' '}
                    <span className="font-mono text-amber-800 bg-amber-100 px-1.5 py-0.5 rounded text-xs">
                      [ADD YOUR REAL EXAMPLE]
                    </span>
                    , and verified runs unlock export automatically.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-5 gap-2.5 pt-1 text-xs">
                  {[
                    { num: '01', title: 'Role Alignment', bg: 'bg-sky-50 border-sky-200 text-sky-900' },
                    { num: '02', title: 'STAR Answers', bg: 'bg-violet-50 border-violet-200 text-violet-900' },
                    { num: '03', title: 'Skill Gaps', bg: 'bg-rose-50 border-rose-200 text-rose-900' },
                    { num: '04', title: 'Smart Questions', bg: 'bg-amber-50 border-amber-200 text-amber-900' },
                    { num: '05', title: 'Rule Checklist', bg: 'bg-emerald-50 border-emerald-200 text-emerald-900' },
                  ].map((item) => (
                    <div
                      key={item.num}
                      className={`rounded-xl border px-3 py-2.5 font-medium ${item.bg}`}
                    >
                      <span className="block font-mono text-[11px] opacity-75">{item.num}</span>
                      <span className="font-semibold">{item.title}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* Loading State */}
          {isRunning && (
            <div className="py-12 px-6 border border-sky-200 bg-sky-50/50 rounded-2xl space-y-4">
              <div className="flex items-center gap-2.5 text-sm font-semibold text-sky-950">
                <Clock className="w-4 h-4 text-[#2563EB] animate-spin" aria-hidden="true" />
                <span>
                  Running Step 1 (Extraction & Safety Checks) & Step 2 (STAR Prep Pack Builder)...
                </span>
              </div>
              <div className="space-y-2.5">
                <div className="h-4 bg-sky-200/60 rounded-lg w-3/4 animate-pulse" />
                <div className="h-4 bg-amber-200/60 rounded-lg w-full animate-pulse" />
                <div className="h-4 bg-emerald-200/60 rounded-lg w-5/6 animate-pulse" />
              </div>
            </div>
          )}

          {/* Step 1 Stop Rule Output (R4 / R5) */}
          {!isRunning && activeRun && isStep1Stop && draft?.missing_input_items && (
            <div className="rounded-2xl border border-rose-300 bg-rose-50/80 p-5 space-y-3">
              <div className="flex items-center gap-2 text-sm font-display font-bold text-rose-900">
                <ShieldAlert className="w-4 h-4 shrink-0 text-rose-600" aria-hidden="true" />
                <span>
                  {validated?.validation_status === 'FAILED_PROMPT_INJECTION'
                    ? 'Stopped in Step 1: Prompt Injection Detected (R5)'
                    : 'Stopped in Step 1: Missing Input, File Limit, or Extraction Issue (R4)'}
                </span>
              </div>
              <ul className="list-disc pl-5 space-y-1.5 text-sm text-rose-900">
                {draft.missing_input_items.map((item, idx) => (
                  <li key={idx} className="font-mono text-xs">
                    {item}
                  </li>
                ))}
              </ul>
              <p className="text-xs text-rose-800">
                Execution halted cleanly with 0 retries. Fix the items above and run again.
              </p>
            </div>
          )}

          {/* Runtime API Error Output */}
          {!isRunning &&
            activeRun &&
            !isStep1Stop &&
            record?.error_detail &&
            !draft?.role_alignment_summary && (() => {
              const friendly = formatFriendlyRuntimeError(record.error_detail);
              return (
                <div className="rounded-2xl border border-rose-300 bg-rose-50 p-5 space-y-3">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-1">
                      <p className="text-sm font-display font-bold text-rose-900">
                        {friendly.headline}
                      </p>
                      <p className="text-xs text-rose-800">{friendly.detail}</p>
                    </div>
                    <button
                      type="button"
                      onClick={onRunAgent}
                      disabled={isRunning}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#F97316] hover:bg-[#EA580C] text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <Play className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
                      <span>Retry Run</span>
                    </button>
                  </div>
                </div>
              );
            })()}

          {/* 5 Required Sections (R8) */}
          {!isRunning &&
            activeRun &&
            !isStep1Stop &&
            draft &&
            draft.role_alignment_summary.length > 0 && (
              <div className="space-y-7">
                {/* 01. Role Alignment Summary */}
                <div className="space-y-2.5">
                  <div className="flex items-center gap-2.5">
                    <span className="inline-flex items-center justify-center w-6 h-6 rounded-lg bg-[#2563EB] text-white font-mono text-xs font-bold">
                      01
                    </span>
                    <h3 className="text-base font-display font-bold text-slate-900">
                      Role Alignment Summary
                    </h3>
                  </div>
                  <p className="text-sm text-slate-700 leading-relaxed bg-sky-50/50 border border-sky-100 rounded-xl p-4">
                    {renderHighlightedText(draft.role_alignment_summary)}
                  </p>
                </div>

                <hr className="border-slate-100" />

                {/* 02. Likely Interview Questions */}
                <div className="space-y-4">
                  <div className="flex items-center gap-2.5">
                    <span className="inline-flex items-center justify-center w-6 h-6 rounded-lg bg-[#7C3AED] text-white font-mono text-xs font-bold">
                      02
                    </span>
                    <h3 className="text-base font-display font-bold text-slate-900">
                      Likely Interview Questions (STAR Format)
                    </h3>
                  </div>
                  <div className="divide-y divide-slate-200 border border-slate-200 rounded-xl overflow-hidden">
                    {draft.likely_interview_questions.map((item, idx) => {
                      const starParts = parseStarAnswer(item.suggested_answer);
                      return (
                        <div key={idx} className="p-4 space-y-3 bg-white">
                          <div>
                            <p className="text-sm font-semibold text-slate-900">
                              {idx + 1}. {item.question}
                            </p>
                            <p className="text-xs text-slate-500 mt-0.5">{item.rationale}</p>
                          </div>
                          <dl className="grid grid-cols-1 gap-2 text-sm text-slate-700">
                            {starParts.map((part) => (
                              <div
                                key={part.label}
                                className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-start"
                              >
                                <dt className="sm:col-span-2 pt-0.5">
                                  <span
                                    className={`inline-block px-2 py-0.5 rounded-md border font-mono text-[11px] font-semibold ${getStarBadgeStyle(
                                      part.label,
                                    )}`}
                                  >
                                    {part.label}
                                  </span>
                                </dt>
                                <dd className="sm:col-span-10 leading-relaxed">
                                  {renderHighlightedText(part.body)}
                                </dd>
                              </div>
                            ))}
                          </dl>
                        </div>
                      );
                    })}
                  </div>
                </div>

                <hr className="border-slate-100" />

                {/* 03. Experience Gaps */}
                <div className="space-y-3">
                  <div className="flex items-center gap-2.5">
                    <span className="inline-flex items-center justify-center w-6 h-6 rounded-lg bg-[#E11D48] text-white font-mono text-xs font-bold">
                      03
                    </span>
                    <h3 className="text-base font-display font-bold text-slate-900">
                      Experience Gaps
                    </h3>
                  </div>
                  {draft.experience_gaps_and_followup_questions.experience_gaps.length === 0 ? (
                    <p className="text-sm text-slate-600">
                      No unmatched technical keywords or requirements identified.
                    </p>
                  ) : (
                    <div className="overflow-x-auto border border-rose-200/80 rounded-xl">
                      <table className="w-full text-left border-collapse text-sm">
                        <thead>
                          <tr className="border-b border-rose-200/80 bg-rose-50/70 text-xs font-semibold text-rose-950">
                            <th className="py-2.5 px-3.5">Missing Requirement</th>
                            <th className="py-2.5 px-3.5">Gap Note</th>
                            <th className="py-2.5 px-3.5">Preparation Action</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {draft.experience_gaps_and_followup_questions.experience_gaps.map(
                            (gap, idx) => (
                              <tr key={idx} className="align-top hover:bg-rose-50/30">
                                <td className="py-2.5 px-3.5 font-semibold text-slate-900 whitespace-nowrap">
                                  {gap.requirement}
                                </td>
                                <td className="py-2.5 px-3.5 text-slate-600">{gap.gap_note}</td>
                                <td className="py-2.5 px-3.5 text-slate-700">
                                  {gap.preparation_action}
                                </td>
                              </tr>
                            ),
                          )}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>

                <hr className="border-slate-100" />

                {/* 04. Follow-Up Questions for the Interviewer */}
                <div className="space-y-3">
                  <div className="flex items-center gap-2.5">
                    <span className="inline-flex items-center justify-center w-6 h-6 rounded-lg bg-[#F59E0B] text-white font-mono text-xs font-bold">
                      04
                    </span>
                    <h3 className="text-base font-display font-bold text-slate-900">
                      Follow-Up Questions for the Interviewer
                    </h3>
                  </div>
                  <ol className="space-y-2 text-sm text-slate-800">
                    {draft.experience_gaps_and_followup_questions.questions_for_interviewer.map(
                      (fq, idx) => (
                        <li
                          key={idx}
                          className="flex items-start gap-3 rounded-xl bg-amber-50/60 border border-amber-200/80 px-3.5 py-2.5 leading-relaxed"
                        >
                          <span className="font-mono text-xs font-bold text-amber-800 pt-0.5 shrink-0">
                            Q{idx + 1}
                          </span>
                          <span>{fq}</span>
                        </li>
                      ),
                    )}
                  </ol>
                </div>

                <hr className="border-slate-100" />

                {/* 05. Verification Checklist */}
                <div className="space-y-3">
                  <div className="flex items-center gap-2.5">
                    <span className="inline-flex items-center justify-center w-6 h-6 rounded-lg bg-[#059669] text-white font-mono text-xs font-bold">
                      05
                    </span>
                    <h3 className="text-base font-display font-bold text-slate-900">
                      Verification Checklist
                    </h3>
                  </div>
                  <div className="overflow-x-auto border border-emerald-200/80 rounded-xl">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="border-b border-emerald-200/80 bg-emerald-50/70 font-semibold text-emerald-950">
                          <th className="py-2.5 px-3">Rule</th>
                          <th className="py-2.5 px-3">Check</th>
                          <th className="py-2.5 px-3">State</th>
                          <th className="py-2.5 px-3">Note</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {draft.verification_checklist.map((row, idx) => (
                          <tr key={idx} className="h-9">
                            <td className="py-2 px-3 font-mono font-semibold text-slate-800 whitespace-nowrap">
                              {row.rule_id}
                            </td>
                            <td className="py-2 px-3 text-slate-800">{row.check}</td>
                            <td className="py-2 px-3 font-mono whitespace-nowrap">
                              <span
                                className={
                                  row.passed
                                    ? 'text-emerald-700 font-semibold'
                                    : 'text-rose-700 font-semibold'
                                }
                              >
                                {row.passed ? 'PASS' : 'FAIL'}
                              </span>
                            </td>
                            <td className="py-2 px-3 text-slate-600">{row.note}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            )}

          {/* Step 3: Finalization & Export Status */}
          {activeRun && !isRunning && (
            <div className="pt-5 border-t border-slate-100">
              {record?.status === 'WAITING' && record.approval_status === 'PENDING' ? (
                <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900">
                      Ready to Finalize Prep Pack
                    </h3>
                    <p className="text-xs text-slate-600">
                      All automated checks passed. Finalize to unlock JSON and Markdown export.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onApproveRun('Automated Verification Gate')}
                    disabled={isApproving}
                    className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
                  >
                    <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                    <span>{isApproving ? 'Finalizing...' : 'Finalize Pack'}</span>
                  </button>
                </div>
              ) : record?.status === 'DONE' && approvedPack ? (
                <div className="rounded-xl border border-emerald-300 bg-emerald-50/70 p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="space-y-0.5">
                      <p className="text-sm font-display font-bold text-emerald-900">
                        Prep Pack Finalized & Ready for Export
                      </p>
                      <p className="text-xs font-mono text-emerald-800/80 tabular-nums">
                        finalized_at: {approvedPack.approved_at} · 0 overwrites · 0 deletes
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowRejectBox((v) => !v)}
                      disabled={isApproving}
                      className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      Flag Revision
                    </button>
                  </div>

                  {showRejectBox && (
                    <div className="flex flex-col sm:flex-row gap-2 pt-1">
                      <input
                        type="text"
                        value={rejectReason}
                        onChange={(e) => setRejectReason(e.target.value)}
                        placeholder="Optional note for flagging NEEDS HUMAN..."
                        className="flex-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          onRejectRun('Applicant', rejectReason);
                          setShowRejectBox(false);
                        }}
                        disabled={isApproving}
                        className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold whitespace-nowrap cursor-pointer"
                      >
                        Mark NEEDS HUMAN
                      </button>
                    </div>
                  )}
                </div>
              ) : (
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 flex items-center gap-2.5 text-xs text-slate-600">
                  <Lock className="w-4 h-4 text-slate-400 shrink-0" aria-hidden="true" />
                  <span>
                    Final export unlocks automatically once Step 1 and Step 2 automated checks pass.
                  </span>
                </div>
              )}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
