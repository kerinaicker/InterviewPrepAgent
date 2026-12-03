export type RunStatus = 'WAITING' | 'DONE' | 'NEEDS HUMAN';

export type ApprovalStatus =
  | 'PENDING'
  | 'APPROVED'
  | 'REJECTED'
  | 'BLOCKED'
  | 'NOT_APPLICABLE';

export type RuleId =
  | 'R1'
  | 'R2'
  | 'R3'
  | 'R4'
  | 'R5'
  | 'R6'
  | 'R7'
  | 'R8'
  | 'R9'
  | 'R10'
  | 'R11'
  | 'R12'
  | 'R13'
  | 'R14';

export type GateId = 'P1' | 'P2' | 'P3' | 'P4' | 'P5' | 'P6' | 'P7' | 'P8';

export type AttachmentCategory =
  | 'job_description_files'
  | 'cv_files'
  | 'company_interview_docs';

export type ExtractionStatus = 'NOT_APPLICABLE' | 'EXTRACTED' | 'FAILED' | 'REJECTED_PRECHECK';

export interface UploadedFilePayload {
  file_name: string;
  mime_type: string;
  size_bytes: number;
  data_base64: string;
}

export interface AttachmentMetadata {
  category: AttachmentCategory;
  file_name: string;
  file_type: string;
  mime_type: string;
  size_bytes: number;
  sha256: string;
  extraction_status: ExtractionStatus;
  extracted_char_count: number;
  error?: string;
}

export interface InputBundle {
  run_id: string;
  created_at: string;
  job_description_text: string;
  job_description_files: AttachmentMetadata[];
  applicant_profile_text: string;
  cv_files: AttachmentMetadata[];
  company_interview_docs: AttachmentMetadata[];
}

export interface ValidatedInput {
  run_id: string;
  job_description: string;
  applicant_profile: string;
  company_docs_text: string;
  attachments_meta: AttachmentMetadata[];
  validation_status:
    | 'PASSED'
    | 'FAILED_MISSING_OR_LENGTH'
    | 'FAILED_ATTACHMENT_POLICY'
    | 'FAILED_EXTRACTION'
    | 'FAILED_PROMPT_INJECTION';
  missing_input_items: string[];
  injection_findings: string[];
  unmatched_jd_keywords: string[];
  validated_at: string;
}

export interface LikelyInterviewQuestion {
  question: string;
  rationale: string;
  suggested_answer: string;
}

export interface ExperienceGapItem {
  requirement: string;
  gap_note: string;
  preparation_action: string;
}

export interface ExperienceGapsAndFollowup {
  experience_gaps: ExperienceGapItem[];
  questions_for_interviewer: string[];
}

export interface VerificationChecklistItem {
  rule_id: string;
  check: string;
  passed: boolean;
  note: string;
}

export interface DraftPrepPack {
  run_id: string;
  status: RunStatus;
  role_alignment_summary: string;
  likely_interview_questions: LikelyInterviewQuestion[];
  experience_gaps_and_followup_questions: ExperienceGapsAndFollowup;
  verification_checklist: VerificationChecklistItem[];
  missing_input_items?: string[];
  generated_at: string;
}

export interface ApprovedPrepPack {
  run_id: string;
  approved_by: string;
  approved_at: string;
  prep_pack: DraftPrepPack;
}

export interface RuleCheckResult {
  rule_id: RuleId;
  passed: boolean;
  reason: string;
}

export interface GateEvidence {
  gate_id: GateId;
  label: string;
  passed: boolean;
  evidence: string;
}

export interface TokenUsage {
  input_tokens: number;
  output_tokens: number;
  total_tokens: number;
  estimated_cost_usd: number;
}

export interface RunRecord {
  run_id: string;
  timestamp: string;
  input_hashes: {
    job_description_sha256: string;
    applicant_profile_sha256: string;
    company_docs_sha256: string;
  };
  input_lengths: {
    job_description_text: number;
    job_description_combined: number;
    applicant_profile_text: number;
    applicant_profile_combined: number;
    company_docs_combined: number;
  };
  attachment_metadata: AttachmentMetadata[];
  rule_check_results: Record<string, RuleCheckResult>;
  failed_checks: RuleId[];
  retry_count: number;
  approval_status: ApprovalStatus;
  approved_by?: string;
  approved_at?: string;
  status: RunStatus;
  token_usage: TokenUsage;
  gates_evidence: Record<GateId, GateEvidence>;
  step_trace: {
    step_1_input_and_attachment_validator: 'PASSED' | 'FAILED';
    step_2_prep_pack_builder: 'PASSED' | 'FAILED' | 'SKIPPED';
    step_3_applicant_reviewer: 'LOCKED' | 'PENDING' | 'APPROVED' | 'REJECTED';
  };
  error_detail?: string;
}

export interface RunDetailResponse {
  run_record: RunRecord;
  input_bundle: InputBundle | null;
  validated_input: ValidatedInput | null;
  draft_prep_pack: DraftPrepPack | null;
  approved_prep_pack: ApprovedPrepPack | null;
}

export interface MonitoringMetrics {
  run_count: number;
  done_count: number;
  waiting_count: number;
  needs_human_count: number;
  needs_human_rate: number;
  retry_rate: number;
  total_retries: number;
  token_spend_usd: number;
  cost_cap_usd: number;
  remaining_budget_usd: number;
}

export interface RuleSpecification {
  id: RuleId;
  title: string;
  description: string;
  enforcement: string;
}

export interface TestScenarioResult {
  scenario_id: 'S1' | 'S2' | 'S3' | 'S4' | 'S5' | 'S6' | 'S7' | 'S8';
  name: string;
  rule_targets: RuleId[];
  expected_status: RunStatus;
  actual_status: RunStatus | 'NOT_RUN';
  passed: boolean | null;
  run_id?: string;
  executed_at?: string;
  notes: string;
}

export interface HandoverAcceptance {
  client_owner: string;
  h9loop_owner: string;
  popia_reviewed: boolean;
  popia_reviewed_by: string;
  accepted: boolean;
  accepted_by: string;
  accepted_at: string | null;
  notes: string;
}

export interface GovernanceOverview {
  agent_name: string;
  app_name: string;
  purpose: string;
  pattern: string;
  model: string;
  input_constraints: {
    min_chars: number;
    max_chars: number;
    max_file_bytes: number;
    fields: string[];
    attachment_policies: {
      job_description_files: { formats: string[]; max_files: number; max_mb: number };
      cv_files: { formats: string[]; max_files: number; max_mb: number };
      company_interview_docs: { formats: string[]; max_files: number; max_mb: number };
    };
  };
  out_of_scope: string[];
  baseline_and_target: {
    baseline_hallucination_rate_pct: number;
    target_hallucination_rate_pct: number;
    baseline_star_compliance_pct: number;
    target_star_compliance_pct: number;
    baseline_approval_gate_pct: number;
    target_approval_gate_pct: number;
    max_retries_per_step: number;
  };
  popia_note: {
    responsible_party: string;
    lawful_basis: string;
    data_categories: string;
    cross_border_transfer_check: string;
    retention_period: string;
    secrets_location: string;
  };
  rules: RuleSpecification[];
  metrics: MonitoringMetrics;
  acceptance: HandoverAcceptance;
}
