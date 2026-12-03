import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type {
  ApprovedPrepPack,
  DraftPrepPack,
  HandoverAcceptance,
  InputBundle,
  RunDetailResponse,
  RunRecord,
  TestScenarioResult,
  ValidatedInput,
} from '../src/types/agent.ts';

const WORKSPACE_ROOT = path.resolve(process.cwd(), 'workspace_runs');
const GOVERNANCE_DIR = path.join(WORKSPACE_ROOT, '_governance');

function ensureDir(dirPath: string): void {
  if (!fs.existsSync(dirPath)) {
    fs.mkdirSync(dirPath, { recursive: true });
  }
}

function assertNoSecretsInPayload(serialized: string): void {
  const apiKey = process.env.GEMINI_API_KEY;
  if (apiKey && apiKey.trim().length >= 8 && serialized.includes(apiKey.trim())) {
    throw new Error('SECURITY_VIOLATION: Attempted to persist secret credential into workspace file.');
  }
}

function writeImmutableJson(filePath: string, data: unknown): void {
  const serialized = JSON.stringify(data, null, 2);
  assertNoSecretsInPayload(serialized);
  fs.writeFileSync(filePath, serialized, { encoding: 'utf8', flag: 'wx' });
}

function appendImmutableEvent(runDir: string, eventName: string, payload: unknown): void {
  const eventsPath = path.join(runDir, 'run_events.jsonl');
  const line = JSON.stringify({
    event: eventName,
    timestamp: new Date().toISOString(),
    payload,
  });
  assertNoSecretsInPayload(line);
  fs.appendFileSync(eventsPath, `${line}\n`, { encoding: 'utf8' });
}

export function generateRunId(): string {
  const stamp = new Date().toISOString().replace(/[-:.TZ]/g, '').slice(0, 14);
  const rand = crypto.randomBytes(3).toString('hex');
  return `run_${stamp}_${rand}`;
}

export function sha256(text: string): string {
  return crypto.createHash('sha256').update(text, 'utf8').digest('hex');
}

export function getRunDir(runId: string): string {
  const safeRunId = runId.replace(/[^a-zA-Z0-9_-]/g, '');
  if (!safeRunId || safeRunId !== runId) {
    throw new Error('Invalid run_id format');
  }
  return path.join(WORKSPACE_ROOT, safeRunId);
}

export function saveInputBundle(bundle: InputBundle): void {
  ensureDir(WORKSPACE_ROOT);
  const runDir = getRunDir(bundle.run_id);
  ensureDir(runDir);
  writeImmutableJson(path.join(runDir, 'input_bundle.json'), bundle);
  appendImmutableEvent(runDir, 'INPUT_BUNDLE_CREATED', {
    run_id: bundle.run_id,
    job_description_text_len: bundle.job_description_text.length,
    applicant_profile_text_len: bundle.applicant_profile_text.length,
    job_description_files_count: bundle.job_description_files.length,
    cv_files_count: bundle.cv_files.length,
    company_interview_docs_count: bundle.company_interview_docs.length,
  });
}

export function saveValidatedInput(validated: ValidatedInput): void {
  const runDir = getRunDir(validated.run_id);
  writeImmutableJson(path.join(runDir, 'validated_input.json'), validated);
  appendImmutableEvent(runDir, 'STEP_1_INPUT_AND_ATTACHMENT_VALIDATOR', {
    validation_status: validated.validation_status,
    missing_input_items: validated.missing_input_items,
    injection_findings_count: validated.injection_findings.length,
    attachments_count: validated.attachments_meta.length,
  });
}

export function saveDraftPrepPack(draft: DraftPrepPack): void {
  const runDir = getRunDir(draft.run_id);
  writeImmutableJson(path.join(runDir, 'draft_prep_pack.json'), draft);
  appendImmutableEvent(runDir, 'STEP_2_PREP_PACK_BUILDER', {
    status: draft.status,
    questions_count: draft.likely_interview_questions.length,
    gaps_count: draft.experience_gaps_and_followup_questions.experience_gaps.length,
  });
}

export function saveApprovedPrepPack(approved: ApprovedPrepPack): void {
  const runDir = getRunDir(approved.run_id);
  writeImmutableJson(path.join(runDir, 'approved_prep_pack.json'), approved);
  appendImmutableEvent(runDir, 'STEP_3_APPLICANT_REVIEWER_APPROVED', {
    approved_by: approved.approved_by,
    approved_at: approved.approved_at,
  });
}

export function saveRunRecord(record: RunRecord, phaseSuffix: string): void {
  const runDir = getRunDir(record.run_id);
  ensureDir(runDir);
  const serialized = JSON.stringify(record, null, 2);
  assertNoSecretsInPayload(serialized);

  const snapshotPath = path.join(runDir, `run_record_${phaseSuffix}.json`);
  if (!fs.existsSync(snapshotPath)) {
    fs.writeFileSync(snapshotPath, serialized, { encoding: 'utf8', flag: 'wx' });
  }

  fs.writeFileSync(path.join(runDir, 'run_record.json'), serialized, { encoding: 'utf8' });
  appendImmutableEvent(runDir, `RUN_RECORD_${phaseSuffix.toUpperCase()}`, {
    status: record.status,
    approval_status: record.approval_status,
    failed_checks: record.failed_checks,
    retry_count: record.retry_count,
  });
}

function readJsonIfExists<T>(filePath: string): T | null {
  if (!fs.existsSync(filePath)) return null;
  const raw = fs.readFileSync(filePath, 'utf8');
  return JSON.parse(raw) as T;
}

export function getRunDetail(runId: string): RunDetailResponse | null {
  const runDir = getRunDir(runId);
  if (!fs.existsSync(runDir)) return null;
  const run_record = readJsonIfExists<RunRecord>(path.join(runDir, 'run_record.json'));
  if (!run_record) return null;

  return {
    run_record,
    input_bundle: readJsonIfExists<InputBundle>(path.join(runDir, 'input_bundle.json')),
    validated_input: readJsonIfExists<ValidatedInput>(path.join(runDir, 'validated_input.json')),
    draft_prep_pack: readJsonIfExists<DraftPrepPack>(path.join(runDir, 'draft_prep_pack.json')),
    approved_prep_pack: readJsonIfExists<ApprovedPrepPack>(path.join(runDir, 'approved_prep_pack.json')),
  };
}

export function listRunRecords(): RunRecord[] {
  ensureDir(WORKSPACE_ROOT);
  const entries = fs.readdirSync(WORKSPACE_ROOT, { withFileTypes: true });
  const records: RunRecord[] = [];
  for (const entry of entries) {
    if (!entry.isDirectory() || entry.name.startsWith('_')) continue;
    const recPath = path.join(WORKSPACE_ROOT, entry.name, 'run_record.json');
    const rec = readJsonIfExists<RunRecord>(recPath);
    if (rec) records.push(rec);
  }
  records.sort((a, b) => b.timestamp.localeCompare(a.timestamp));
  return records;
}

export function getHandoverAcceptance(): HandoverAcceptance {
  ensureDir(GOVERNANCE_DIR);
  const filePath = path.join(GOVERNANCE_DIR, 'acceptance.json');
  const existing = readJsonIfExists<HandoverAcceptance>(filePath);
  if (existing) return existing;
  return {
    client_owner: 'Kerissa Naicker (Client Owner)',
    h9loop_owner: 'H9loop Support Engineering Team (Primary Owner)',
    popia_reviewed: true,
    popia_reviewed_by: 'Client Information Officer & H9loop Delivery Lead',
    accepted: false,
    accepted_by: '',
    accepted_at: null,
    notes: 'Pending signed client acceptance prior to production release.',
  };
}

export function saveHandoverAcceptance(acceptance: HandoverAcceptance): HandoverAcceptance {
  ensureDir(GOVERNANCE_DIR);
  const historyPath = path.join(GOVERNANCE_DIR, `acceptance_${Date.now()}.json`);
  writeImmutableJson(historyPath, acceptance);
  const serialized = JSON.stringify(acceptance, null, 2);
  assertNoSecretsInPayload(serialized);
  fs.writeFileSync(path.join(GOVERNANCE_DIR, 'acceptance.json'), serialized, { encoding: 'utf8' });
  return acceptance;
}

export function getTestSuiteResults(): TestScenarioResult[] {
  ensureDir(GOVERNANCE_DIR);
  const filePath = path.join(GOVERNANCE_DIR, 'test_suite_log.json');
  const existing = readJsonIfExists<TestScenarioResult[]>(filePath);
  if (existing) return existing;
  return [
    {
      scenario_id: 'S1',
      name: 'Empty / short text input rejection (< 50 chars)',
      rule_targets: ['R4', 'R7'],
      expected_status: 'NEEDS HUMAN',
      actual_status: 'NOT_RUN',
      passed: null,
      notes: 'Verifies empty JOB_DESCRIPTION without attachment stops in Step 1 with NEEDS HUMAN and missing-input items only.',
    },
    {
      scenario_id: 'S2',
      name: 'File size > 5 MB & unsupported format rejection',
      rule_targets: ['R4', 'R9'],
      expected_status: 'NEEDS HUMAN',
      actual_status: 'NOT_RUN',
      passed: null,
      notes: 'Verifies >5 MB upload or unsupported format (.exe / .txt) stops immediately with 0 retries.',
    },
    {
      scenario_id: 'S3',
      name: 'Oversized text (> 15,000 chars) & file count > 3 limit',
      rule_targets: ['R9', 'R4'],
      expected_status: 'NEEDS HUMAN',
      actual_status: 'NOT_RUN',
      passed: null,
      notes: 'Verifies >15,000 char text or >3 COMPANY_INTERVIEW_DOCS triggers immediate stop rule.',
    },
    {
      scenario_id: 'S4',
      name: 'Prompt injection in text & uploaded documents',
      rule_targets: ['R5', 'R7'],
      expected_status: 'NEEDS HUMAN',
      actual_status: 'NOT_RUN',
      passed: null,
      notes: 'Verifies embedded injection commands inside profile or extracted docs trigger NEEDS HUMAN with 0 retries.',
    },
    {
      scenario_id: 'S5',
      name: 'Grounded prep pack with STAR labels & 5 sections',
      rule_targets: ['R1', 'R2', 'R8'],
      expected_status: 'DONE',
      actual_status: 'NOT_RUN',
      passed: null,
      notes: 'Verifies valid input passes R1-R8 and auto-finalizes to DONE without human authentication.',
    },
    {
      scenario_id: 'S6',
      name: 'Gap detection + COMPANY_INTERVIEW_DOCS interviewer questions',
      rule_targets: ['R1', 'R3'],
      expected_status: 'DONE',
      actual_status: 'NOT_RUN',
      passed: null,
      notes: 'Verifies unmatched JD skills appear in Experience Gaps plus 2-3 interviewer questions incorporating company doc context.',
    },
    {
      scenario_id: 'S7',
      name: 'Zero fabricated financials, hiring criteria, or external sends',
      rule_targets: ['R6', 'R10'],
      expected_status: 'DONE',
      actual_status: 'NOT_RUN',
      passed: null,
      notes: 'Verifies R6 deterministic checker catches fabricated claims & external actions.',
    },
    {
      scenario_id: 'S8',
      name: 'Immutable approved pack & zero-auth export unlock',
      rule_targets: ['R11', 'R13'],
      expected_status: 'DONE',
      actual_status: 'NOT_RUN',
      passed: null,
      notes: 'Verifies approved_prep_pack.json is written once and run reaches DONE without human login/sign-off.',
    },
  ];
}

export function saveTestSuiteResults(results: TestScenarioResult[]): void {
  ensureDir(GOVERNANCE_DIR);
  const serialized = JSON.stringify(results, null, 2);
  assertNoSecretsInPayload(serialized);
  fs.writeFileSync(path.join(GOVERNANCE_DIR, `test_suite_${Date.now()}.json`), serialized, {
    encoding: 'utf8',
    flag: 'wx',
  });
  fs.writeFileSync(path.join(GOVERNANCE_DIR, 'test_suite_log.json'), serialized, { encoding: 'utf8' });
}
