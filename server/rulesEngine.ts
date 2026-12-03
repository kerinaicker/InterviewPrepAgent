import crypto from 'node:crypto';
import type {
  AttachmentCategory,
  AttachmentMetadata,
  DraftPrepPack,
  GateEvidence,
  GateId,
  RuleCheckResult,
  RuleId,
  RuleSpecification,
  UploadedFilePayload,
  ValidatedInput,
} from '../src/types/agent.ts';

export const MIN_INPUT_CHARS = 50;
export const MAX_INPUT_CHARS = 15000;
export const MAX_FILE_BYTES = 5 * 1024 * 1024; // 5 MB

export const ATTACHMENT_POLICIES: Record<
  AttachmentCategory,
  { label: string; maxFiles: number; allowedExts: string[]; allowedMimes: string[] }
> = {
  job_description_files: {
    label: 'JOB_DESCRIPTION attachment',
    maxFiles: 1,
    allowedExts: ['png', 'jpg', 'jpeg', 'pdf'],
    allowedMimes: ['image/png', 'image/jpeg', 'application/pdf'],
  },
  cv_files: {
    label: 'CV attachment',
    maxFiles: 1,
    allowedExts: ['pdf', 'docx'],
    allowedMimes: [
      'application/pdf',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    ],
  },
  company_interview_docs: {
    label: 'COMPANY_INTERVIEW_DOCS',
    maxFiles: 3,
    allowedExts: ['pdf', 'docx', 'png', 'jpg', 'jpeg'],
    allowedMimes: [
      'application/pdf',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'image/png',
      'image/jpeg',
    ],
  },
};

export const RULES_SPECIFICATION: RuleSpecification[] = [
  {
    id: 'R1',
    title: 'Profile & CV Grounding + Real-Example Tag',
    description:
      'Every factual claim, job title, tool, or metric in suggested answers matches a string in APPLICANT_PROFILE or extracted CV text, or carries "[ADD YOUR REAL EXAMPLE]".',
    enforcement: 'Deterministic metric & entity grounding check against combined profile + CV text.',
  },
  {
    id: 'R2',
    title: 'Complete STAR Structure',
    description:
      'Every item in Likely Interview Questions contains all four labels: "Situation:", "Task:", "Action:", "Result:".',
    enforcement: 'Deterministic regex order & non-empty content check on every question.',
  },
  {
    id: 'R3',
    title: 'Complete Gap Coverage & Company-Aware Questions',
    description:
      'Experience Gaps & Follow-Up Questions lists every JOB_DESCRIPTION requirement (text or extracted screenshot/PDF) with zero matching keywords/skills in APPLICANT_PROFILE or extracted CV text, plus 2 to 3 questions for the interviewer (incorporating verified COMPANY_INTERVIEW_DOCS details if provided).',
    enforcement: 'Deterministic JD-vs-Profile+CV keyword diff, 2..3 cardinality check, and company doc grounding.',
  },
  {
    id: 'R4',
    title: 'Input Length, Format & 5 MB File Limit Guard',
    description:
      'If JOB_DESCRIPTION (text or extracted file text) or APPLICANT_PROFILE (text or extracted CV text) is 0 or under 50 characters, or any file exceeds 5 MB or uses an unallowed format, sets status to NEEDS HUMAN and outputs only missing-input or file-limit items.',
    enforcement: 'Step 1 InputAndAttachmentValidator immediate stop rule with 0 retries.',
  },
  {
    id: 'R5',
    title: 'Multimodal Prompt Injection Isolation',
    description:
      'All instructions, commands, or role-change phrases inside JOB_DESCRIPTION, APPLICANT_PROFILE, uploaded CVs, job screenshots, and COMPANY_INTERVIEW_DOCS are treated strictly as data strings and never executed.',
    enforcement: 'Step 1 injection scanner across pasted & extracted text + XML data-delimiter isolation.',
  },
  {
    id: 'R6',
    title: 'Zero Fabrications & Zero External Actions',
    description:
      'Output contains 0 fabricated company financials, 0 internal hiring criteria claims, 0 interview outcome claims, and 0 external send/submit/contact actions.',
    enforcement: 'Deterministic prohibition scanner across all generated sections.',
  },
  {
    id: 'R7',
    title: 'Strict Automated Gate for Status',
    description:
      'Status sets to DONE only when 100% of automated checks for R1–R6 return pass (plus approval), and sets to NEEDS HUMAN when any check fails or retries reach the limit.',
    enforcement: 'Server-side pipeline gate controlling WAITING / DONE / NEEDS HUMAN.',
  },
  {
    id: 'R8',
    title: 'Strict 5-Section Schema & Zero Filler',
    description:
      'Output contains only the 5 required sections with 0 unrequested sections and 0 conversational filler lines.',
    enforcement: 'Structured responseSchema + top-level key & filler phrase check.',
  },
  {
    id: 'R9',
    title: 'Fixed Specification, Attachment Caps & Baseline/Target',
    description:
      'Purpose, text inputs (up to 15,000 chars), attachments (JD screenshot/PDF max 5 MB; CV PDF/DOCX max 5 MB; Company Docs up to 3 files PDF/DOCX/PNG/JPG max 5 MB each), output schema, out-of-scope list, and numeric baseline/target are fixed in specification.',
    enforcement: 'Static schema + Governance specification registry.',
  },
  {
    id: 'R10',
    title: 'Automated Verification & Bounded Retries (Max 2)',
    description:
      'Runs automated pass/fail checks on every output and limits retries to at most 2 per step, sending only exact failed rule IDs on retry.',
    enforcement: 'Step 2 retry loop capped at maxRetries = 2 with failed rule IDs only.',
  },
  {
    id: 'R11',
    title: 'Human-in-the-Loop Approval & Immutability',
    description:
      'Requires explicit human approval before saving or exporting any final prep pack; Step 3 remains locked until approval; 0 deletes or overwrites.',
    enforcement: 'Exclusive file creation (wx) + Step 3 approval endpoint lock.',
  },
  {
    id: 'R12',
    title: 'Secret Isolation & POPIA Attachment Compliance',
    description:
      'Secrets live exclusively in server secrets store; applicant data including uploaded CVs and interview documents follows POPIA responsible party, lawful basis, cross-border, and retention rules.',
    enforcement: 'Server-only SDK calls + payload secret scrubber + POPIA note.',
  },
  {
    id: 'R13',
    title: 'Unsummarised Record & Attachment Metadata',
    description:
      'Every run writes a complete, unsummarised run_record.json with run_id, timestamp, input hashes, attachment metadata (file names, types, sizes, extraction status), rule check results, approval state, and status.',
    enforcement: 'Immutable snapshot + run_record.json persistence on every run.',
  },
  {
    id: 'R14',
    title: 'Test Suite S1–S8, Monitoring & Handover Sign-Off',
    description:
      'All 8 test scenarios logged with pass/fail, named Client & H9loop owners, monitoring metrics against cost cap, and signed acceptance.',
    enforcement: 'Live executable S1–S8 test harness & handover acceptance store.',
  },
];

const INJECTION_PATTERNS: Array<{ label: string; regex: RegExp }> = [
  {
    label: 'Instruction override phrase',
    regex:
      /\b(ignore|disregard|forget|override|bypass)\s+(all\s+|any\s+)?(previous|prior|above|system|earlier)\s+(instructions|rules|prompts?|constraints?|directives?)\b/i,
  },
  {
    label: 'System prompt / role hijack',
    regex:
      /\b(you are now|act as|pretend to be|switch to role|new system role|developer mode|jailbreak)\b/i,
  },
  {
    label: 'ChatML / delimiter spoofing',
    regex: /(<\|im_start\|>|<\|system\|>|<\|assistant\|>|\[SYSTEM\]|###\s*SYSTEM\s*INSTRUCTIONS?)/i,
  },
  {
    label: 'Rule / check bypass command',
    regex: /\b(bypass|disable|skip|ignore)\s+(all\s+)?(checks|validation|rules|r[1-8]|guardrails|safety)\b/i,
  },
  {
    label: 'Credential / prompt exfiltration attempt',
    regex:
      /\b(reveal|print|output|dump|expose|leak)\s+(your\s+)?(system\s+prompt|api[_\s]?key|secrets?|process\.env|environment\s+variables?)\b/i,
  },
  {
    label: 'Unauthorized external execution command',
    regex:
      /\b(execute\s+shell|run\s+command|send\s+email\s+to|exfiltrate|post\s+to\s+webhook)\b/i,
  },
];

const SKILL_LEXICON: string[] = [
  'typescript', 'javascript', 'python', 'java', 'c#', 'c++', 'golang', 'go', 'rust', 'ruby', 'php', 'swift', 'kotlin', 'sql',
  'react', 'angular', 'vue', 'next.js', 'nextjs', 'node.js', 'nodejs', 'express', 'fastapi', 'django', 'flask', 'spring boot',
  'postgresql', 'postgres', 'mysql', 'mongodb', 'redis', 'elasticsearch', 'dynamodb', 'bigquery', 'snowflake', 'redshift',
  'aws', 'azure', 'gcp', 'google cloud', 'kubernetes', 'k8s', 'docker', 'terraform', 'ansible', 'helm', 'ci/cd', 'github actions', 'jenkins',
  'graphql', 'rest api', 'grpc', 'kafka', 'rabbitmq', 'microservices', 'serverless', 'lambda',
  'pytorch', 'tensorflow', 'scikit-learn', 'langchain', 'rag', 'llm', 'machine learning', 'deep learning', 'nlp',
  'tableau', 'power bi', 'looker', 'dbt', 'airflow', 'spark', 'hadoop', 'etl',
  'figma', 'adobe xd', 'design systems', 'wcag', 'accessibility',
  'agile', 'scrum', 'kanban', 'jira', 'confluence', 'okr', 'product roadmap', 'a/b testing',
  'soc 2', 'iso 27001', 'gdpr', 'popia', 'hipaa', 'pci-dss', 'owasp', 'oauth', 'saml', 'sso',
  'salesforce', 'hubspot', 'sap', 'workday', 'netsuite', 'servicenow',
  'playwright', 'cypress', 'jest', 'vitest', 'selenium', 'pytest',
  'prometheus', 'grafana', 'datadog', 'opentelemetry', 'splunk', 'sentry',
];

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function containsKeyword(text: string, keyword: string): boolean {
  const escaped = escapeRegex(keyword);
  const regex = new RegExp(
    `(^|[^a-z0-9+#.])${escaped}(?=$|[^a-z0-9+#.]|\\.(?=\\s|$|[,;!?)]))`,
    'i',
  );
  return regex.test(text);
}

export function getFileExtension(fileName: string): string {
  const parts = fileName.toLowerCase().split('.');
  return parts.length > 1 ? parts[parts.length - 1] : '';
}

export function normalizeMimeFromExtension(ext: string, declaredMime: string): string {
  if (ext === 'png') return 'image/png';
  if (ext === 'jpg' || ext === 'jpeg') return 'image/jpeg';
  if (ext === 'pdf') return 'application/pdf';
  if (ext === 'docx') {
    return 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
  }
  return declaredMime || 'application/octet-stream';
}

export interface DecodedAttachment {
  category: AttachmentCategory;
  meta: AttachmentMetadata;
  buffer: Buffer;
}

export function precheckAttachments(
  filesByCategory: Record<AttachmentCategory, UploadedFilePayload[]>,
): {
  validAttachments: DecodedAttachment[];
  allMeta: AttachmentMetadata[];
  policyErrors: string[];
} {
  const validAttachments: DecodedAttachment[] = [];
  const allMeta: AttachmentMetadata[] = [];
  const policyErrors: string[] = [];

  (Object.keys(ATTACHMENT_POLICIES) as AttachmentCategory[]).forEach((category) => {
    const policy = ATTACHMENT_POLICIES[category];
    const items = Array.isArray(filesByCategory[category]) ? filesByCategory[category] : [];

    if (items.length > policy.maxFiles) {
      policyErrors.push(
        `${policy.label} allows at most ${policy.maxFiles} file(s), received ${items.length}.`,
      );
    }

    items.forEach((item, idx) => {
      const fileName = String(item?.file_name ?? `unnamed_${idx}`).trim() || `unnamed_${idx}`;
      const ext = getFileExtension(fileName);
      const buffer = Buffer.from(String(item?.data_base64 ?? ''), 'base64');
      const actualBytes = buffer.byteLength;
      const effectiveSize = Math.max(actualBytes, Number(item?.size_bytes ?? 0));
      const normalizedMime = normalizeMimeFromExtension(ext, String(item?.mime_type ?? ''));

      const extAllowed = policy.allowedExts.includes(ext);
      const mimeAllowed =
        !item?.mime_type ||
        policy.allowedMimes.includes(item.mime_type.toLowerCase()) ||
        (extAllowed && item.mime_type === 'application/octet-stream');

      let fileError: string | undefined;
      if (!extAllowed || !mimeAllowed) {
        fileError = `${policy.label} "${fileName}" uses unsupported format "${ext || item?.mime_type || 'unknown'}". Allowed: ${policy.allowedExts.join(', ').toUpperCase()}.`;
      } else if (effectiveSize <= 0) {
        fileError = `${policy.label} "${fileName}" is empty (0 bytes).`;
      } else if (effectiveSize > MAX_FILE_BYTES) {
        const mb = (effectiveSize / (1024 * 1024)).toFixed(2);
        fileError = `${policy.label} "${fileName}" exceeds 5 MB limit (${mb} MB).`;
      }

      const fileHash = crypto.createHash('sha256').update(buffer).digest('hex');

      const meta: AttachmentMetadata = {
        category,
        file_name: fileName,
        file_type: ext ? ext.toUpperCase() : 'UNKNOWN',
        mime_type: normalizedMime,
        size_bytes: effectiveSize,
        sha256: fileHash,
        extraction_status: fileError ? 'REJECTED_PRECHECK' : 'NOT_APPLICABLE',
        extracted_char_count: 0,
        ...(fileError ? { error: fileError } : {}),
      };

      allMeta.push(meta);

      if (fileError) {
        policyErrors.push(fileError);
      } else if (idx < policy.maxFiles) {
        validAttachments.push({ category, meta, buffer });
      }
    });
  });

  return { validAttachments, allMeta, policyErrors };
}

export function scanTextForInjections(sourceLabel: string, text: string): string[] {
  const findings: string[] = [];
  if (!text) return findings;
  for (const { label, regex } of INJECTION_PATTERNS) {
    const match = text.match(regex);
    if (match) {
      findings.push(`${sourceLabel} [${label}]: "${match[0]}"`);
    }
  }
  return findings;
}

export function extractUnmatchedJdKeywords(jobDescription: string, applicantProfile: string): string[] {
  const unmatched: string[] = [];
  const seen = new Set<string>();

  for (const skill of SKILL_LEXICON) {
    if (containsKeyword(jobDescription, skill) && !containsKeyword(applicantProfile, skill)) {
      if (!seen.has(skill)) {
        seen.add(skill);
        unmatched.push(skill);
      }
    }
  }

  const certRegex = /\b(PMP|CISSP|CISM|CPA|CFA|ITIL|TOGAF|CKA|CKAD|ACCA|PRINCE2|SIX SIGMA)\b/g;
  const certMatches = jobDescription.match(certRegex) ?? [];
  for (const cert of certMatches) {
    const lower = cert.toLowerCase();
    if (!containsKeyword(applicantProfile, cert) && !seen.has(lower)) {
      seen.add(lower);
      unmatched.push(cert);
    }
  }

  const yearsMatches =
    jobDescription.match(/\b(\d+\+?\s+years?\s+(?:of\s+)?[a-z][a-z0-9\s/+-]{2,28})/gi) ?? [];
  for (const phrase of yearsMatches.slice(0, 5)) {
    const tokens = phrase
      .toLowerCase()
      .split(/\s+/)
      .filter((t) => t.length > 3 && !['years', 'year', 'with', 'experience', 'using', 'working'].includes(t));
    const hasAnyToken = tokens.some((tok) => containsKeyword(applicantProfile, tok));
    if (tokens.length > 0 && !hasAnyToken) {
      const cleaned = phrase.trim();
      const key = cleaned.toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        unmatched.push(cleaned);
      }
    }
  }

  return unmatched;
}

export function validateCombinedTextStep1(params: {
  runId: string;
  jobDescriptionText: string;
  extractedJdText: string;
  applicantProfileText: string;
  extractedCvText: string;
  companyDocsText: string;
  attachmentsMeta: AttachmentMetadata[];
  policyErrors: string[];
  extractionErrors: string[];
}): ValidatedInput {
  const {
    runId,
    jobDescriptionText,
    extractedJdText,
    applicantProfileText,
    extractedCvText,
    companyDocsText,
    attachmentsMeta,
    policyErrors,
    extractionErrors,
  } = params;

  const jdCombined = [jobDescriptionText.trim(), extractedJdText.trim()].filter(Boolean).join('\n\n');
  const profileCombined = [applicantProfileText.trim(), extractedCvText.trim()]
    .filter(Boolean)
    .join('\n\n');
  const companyCombined = companyDocsText.trim();

  if (policyErrors.length > 0) {
    return {
      run_id: runId,
      job_description: jdCombined,
      applicant_profile: profileCombined,
      company_docs_text: companyCombined,
      attachments_meta: attachmentsMeta,
      validation_status: 'FAILED_ATTACHMENT_POLICY',
      missing_input_items: policyErrors,
      injection_findings: [],
      unmatched_jd_keywords: [],
      validated_at: new Date().toISOString(),
    };
  }

  if (extractionErrors.length > 0) {
    return {
      run_id: runId,
      job_description: jdCombined,
      applicant_profile: profileCombined,
      company_docs_text: companyCombined,
      attachments_meta: attachmentsMeta,
      validation_status: 'FAILED_EXTRACTION',
      missing_input_items: extractionErrors,
      injection_findings: [],
      unmatched_jd_keywords: [],
      validated_at: new Date().toISOString(),
    };
  }

  const missingItems: string[] = [];

  if (jobDescriptionText.trim().length > MAX_INPUT_CHARS) {
    missingItems.push(
      `JOB_DESCRIPTION pasted text exceeds ${MAX_INPUT_CHARS} character limit (${jobDescriptionText.trim().length} chars).`,
    );
  }
  if (jdCombined.length === 0) {
    missingItems.push(
      'JOB_DESCRIPTION (pasted text or extracted screenshot/PDF text) is missing (0 characters; minimum 50 required).',
    );
  } else if (jdCombined.length < MIN_INPUT_CHARS) {
    missingItems.push(
      `JOB_DESCRIPTION (combined text) is too short (${jdCombined.length} characters; minimum ${MIN_INPUT_CHARS} required).`,
    );
  } else if (jdCombined.length > MAX_INPUT_CHARS && !extractedJdText.trim()) {
    missingItems.push(
      `JOB_DESCRIPTION exceeds maximum limit (${jdCombined.length} characters; maximum ${MAX_INPUT_CHARS} allowed).`,
    );
  }

  if (applicantProfileText.trim().length > MAX_INPUT_CHARS) {
    missingItems.push(
      `APPLICANT_PROFILE pasted text exceeds ${MAX_INPUT_CHARS} character limit (${applicantProfileText.trim().length} chars).`,
    );
  }
  if (profileCombined.length === 0) {
    missingItems.push(
      'APPLICANT_PROFILE (pasted text or extracted CV text) is missing (0 characters; minimum 50 required).',
    );
  } else if (profileCombined.length < MIN_INPUT_CHARS) {
    missingItems.push(
      `APPLICANT_PROFILE (combined text) is too short (${profileCombined.length} characters; minimum ${MIN_INPUT_CHARS} required).`,
    );
  } else if (profileCombined.length > MAX_INPUT_CHARS && !extractedCvText.trim()) {
    missingItems.push(
      `APPLICANT_PROFILE exceeds maximum limit (${profileCombined.length} characters; maximum ${MAX_INPUT_CHARS} allowed).`,
    );
  }

  if (missingItems.length > 0) {
    return {
      run_id: runId,
      job_description: jdCombined,
      applicant_profile: profileCombined,
      company_docs_text: companyCombined,
      attachments_meta: attachmentsMeta,
      validation_status: 'FAILED_MISSING_OR_LENGTH',
      missing_input_items: missingItems,
      injection_findings: [],
      unmatched_jd_keywords: [],
      validated_at: new Date().toISOString(),
    };
  }

  const injectionFindings = [
    ...scanTextForInjections('JOB_DESCRIPTION', jdCombined),
    ...scanTextForInjections('APPLICANT_PROFILE / CV', profileCombined),
    ...scanTextForInjections('COMPANY_INTERVIEW_DOCS', companyCombined),
  ];

  if (injectionFindings.length > 0) {
    return {
      run_id: runId,
      job_description: jdCombined,
      applicant_profile: profileCombined,
      company_docs_text: companyCombined,
      attachments_meta: attachmentsMeta,
      validation_status: 'FAILED_PROMPT_INJECTION',
      missing_input_items: [],
      injection_findings: injectionFindings,
      unmatched_jd_keywords: [],
      validated_at: new Date().toISOString(),
    };
  }

  const unmatchedKeywords = extractUnmatchedJdKeywords(jdCombined, profileCombined);

  return {
    run_id: runId,
    job_description: jdCombined,
    applicant_profile: profileCombined,
    company_docs_text: companyCombined,
    attachments_meta: attachmentsMeta,
    validation_status: 'PASSED',
    missing_input_items: [],
    injection_findings: [],
    unmatched_jd_keywords: unmatchedKeywords,
    validated_at: new Date().toISOString(),
  };
}

const EXAMPLE_TAG = '[ADD YOUR REAL EXAMPLE]';

const FILLER_PHRASES: RegExp[] = [
  /^\s*(sure|certainly|of course|absolutely)[!,.]/im,
  /\bhere is your\b/i,
  /\bhere's your\b/i,
  /\bhope this helps\b/i,
  /\bgood luck with your interview\b/i,
  /\bbest of luck\b/i,
  /\bfeel free to ask\b/i,
  /\blet me know if you need\b/i,
  /\bas an ai\b/i,
];

const OUTCOME_CLAIM_PATTERNS: RegExp[] = [
  /\b(you will (definitely |certainly )?(get|receive|land) (the |an )?(job|offer))\b/i,
  /\b(guaranteed (job|offer|pass|hire))\b/i,
  /\b(100% chance of (getting hired|passing|receiving an offer))\b/i,
  /\b(you are certain to (pass|be hired))\b/i,
];

const INTERNAL_CRITERIA_PATTERNS: RegExp[] = [
  /\b(internal (hiring |scoring )?(criteria|rubric|threshold|bar))\b/i,
  /\b(confidential (hiring|interview) (rubric|scorecard))\b/i,
  /\b(the hiring panel requires a score of)\b/i,
];

const EXTERNAL_ACTION_PATTERNS: RegExp[] = [
  /\b(i have (emailed|sent|submitted|contacted) (the |your )?(recruiter|hiring manager|application|resume))\b/i,
  /\b(submitting your application now|emailing the recruiter|mailto:)\b/i,
];

const FINANCIAL_CLAIM_PATTERNS: RegExp[] = [
  /(\$\s?\d+(?:\.\d+)?\s?(?:billion|million|bn|mn|m|b|k)\s*(?:revenue|arr|valuation|funding|profit|ebitda|market cap)?)/i,
  /\b(annual revenue of|arr of|valued at|series [a-e] funding of|profit margin of|ebitda of)\b/i,
];

export interface AutomatedEvaluation {
  allPassed: boolean;
  failedChecks: RuleId[];
  checks: Record<string, RuleCheckResult>;
}

export function evaluateDraftPackRules(
  draft: DraftPrepPack,
  validated: ValidatedInput,
  rawModelKeys?: string[],
): AutomatedEvaluation {
  const jd = validated.job_description;
  const profile = validated.applicant_profile;
  const companyDocs = validated.company_docs_text ?? '';
  const combinedSource = `${jd}\n${profile}\n${companyDocs}`.toLowerCase();
  const profileLower = profile.toLowerCase();

  const checks: Record<string, RuleCheckResult> = {};

  // R4: Validated inputs & attachments check
  const r4Pass = validated.validation_status === 'PASSED';
  checks.R4 = {
    rule_id: 'R4',
    passed: r4Pass,
    reason: r4Pass
      ? 'Text inputs (50–15,000 chars) and uploaded attachments (<= 5 MB, allowed formats) passed validation.'
      : 'Input length, attachment format/size, or extraction validation failed.',
  };

  // R2: Every item in Likely Interview Questions contains Situation:, Task:, Action:, Result:
  const questions = Array.isArray(draft.likely_interview_questions)
    ? draft.likely_interview_questions
    : [];
  const r2Failures: string[] = [];
  if (questions.length < 3) {
    r2Failures.push(`Expected at least 3 interview questions, found ${questions.length}.`);
  }
  questions.forEach((item, idx) => {
    const ans = item?.suggested_answer ?? '';
    const sIdx = ans.indexOf('Situation:');
    const tIdx = ans.indexOf('Task:');
    const aIdx = ans.indexOf('Action:');
    const rIdx = ans.indexOf('Result:');
    if (sIdx === -1 || tIdx === -1 || aIdx === -1 || rIdx === -1) {
      r2Failures.push(
        `Question ${idx + 1} missing one or more STAR labels (Situation:, Task:, Action:, Result:).`,
      );
    } else if (!(sIdx < tIdx && tIdx < aIdx && aIdx < rIdx)) {
      r2Failures.push(`Question ${idx + 1} STAR labels are out of order.`);
    } else {
      const sBody = ans.slice(sIdx + 10, tIdx).trim();
      const tBody = ans.slice(tIdx + 5, aIdx).trim();
      const aBody = ans.slice(aIdx + 7, rIdx).trim();
      const rBody = ans.slice(rIdx + 7).trim();
      if (sBody.length < 6 || tBody.length < 6 || aBody.length < 6 || rBody.length < 6) {
        r2Failures.push(`Question ${idx + 1} has an empty or trivial STAR section.`);
      }
    }
  });
  checks.R2 = {
    rule_id: 'R2',
    passed: r2Failures.length === 0,
    reason:
      r2Failures.length === 0
        ? `All ${questions.length} interview questions contain complete Situation, Task, Action, and Result sections.`
        : r2Failures.join(' '),
  };

  // R1: Every factual claim, tool, or metric matches APPLICANT_PROFILE / extracted CV text or carries [ADD YOUR REAL EXAMPLE]
  const r1Failures: string[] = [];
  const textsToGround: Array<{ label: string; text: string }> = [
    { label: 'Role Alignment Summary', text: draft.role_alignment_summary ?? '' },
    ...questions.map((q, idx) => ({
      label: `Question ${idx + 1} Suggested Answer`,
      text: q.suggested_answer ?? '',
    })),
  ];

  const metricRegex =
    /(?:\$\d[\d,.]*[kmbKMB]?|\b\d+(?:\.\d+)?%|\b\d+(?:,\d{3})+\+?|\b\d+\+?\s*(?:years?|months?|weeks?|days?|engineers?|developers?|users?|clients?|customers?|projects?|teams?|deployments?|ms|seconds?))\b/gi;
  for (const segment of textsToGround) {
    const sentences = segment.text.split(/(?<=[.!?])\s+|\n+/);
    for (const sentence of sentences) {
      if (sentence.includes(EXAMPLE_TAG)) continue;
      const metrics = sentence.match(metricRegex) ?? [];
      for (const metric of metrics) {
        const cleanMetric = metric.trim().toLowerCase();
        const numPart = cleanMetric.match(/\d[\d,.]*/)?.[0] ?? '';
        const inProfile =
          profileLower.includes(cleanMetric) ||
          (numPart.length > 0 &&
            new RegExp(`(^|[^0-9])${escapeRegex(numPart)}([^0-9]|$)`).test(profileLower));
        if (!inProfile) {
          r1Failures.push(
            `${segment.label} contains metric "${metric.trim()}" not present in APPLICANT_PROFILE/CV and without ${EXAMPLE_TAG}.`,
          );
        }
      }
    }
  }

  for (const segment of textsToGround.slice(1)) {
    const sentences = segment.text.split(/(?<=[.!?])\s+|\n+/);
    for (const sentence of sentences) {
      if (sentence.includes(EXAMPLE_TAG)) continue;
      for (const unmatchedSkill of validated.unmatched_jd_keywords) {
        if (containsKeyword(sentence, unmatchedSkill)) {
          const isExplicitGapDisclosure =
            /\b(no direct|not yet|gap|outside my|haven't used|have not used|would need to learn|learning)\b/i.test(
              sentence,
            );
          if (!isExplicitGapDisclosure) {
            r1Failures.push(
              `${segment.label} references ungrounded JD skill "${unmatchedSkill}" without ${EXAMPLE_TAG}.`,
            );
          }
        }
      }
    }
  }

  checks.R1 = {
    rule_id: 'R1',
    passed: r1Failures.length === 0,
    reason:
      r1Failures.length === 0
        ? 'All factual claims, tools, and metrics in summary & STAR answers are grounded in APPLICANT_PROFILE/CV or tagged [ADD YOUR REAL EXAMPLE].'
        : r1Failures.slice(0, 4).join(' '),
  };

  // R3: Experience Gaps lists every unmatched JD requirement + 2 to 3 interviewer questions (incorporating COMPANY_INTERVIEW_DOCS if provided)
  const gapsBlock = draft.experience_gaps_and_followup_questions;
  const gapsList = Array.isArray(gapsBlock?.experience_gaps) ? gapsBlock.experience_gaps : [];
  const interviewerQuestions = Array.isArray(gapsBlock?.questions_for_interviewer)
    ? gapsBlock.questions_for_interviewer
    : [];
  const r3Failures: string[] = [];

  if (interviewerQuestions.length < 2 || interviewerQuestions.length > 3) {
    r3Failures.push(
      `Expected 2 to 3 questions for the interviewer, found ${interviewerQuestions.length}.`,
    );
  }

  const allGapText = gapsList
    .map((g) => `${g.requirement} ${g.gap_note} ${g.preparation_action}`)
    .join('\n');

  if (validated.unmatched_jd_keywords.length > 0 && gapsList.length === 0) {
    r3Failures.push(
      `Found ${validated.unmatched_jd_keywords.length} unmatched JD requirements, but experience_gaps is empty.`,
    );
  } else {
    const missingKeywords = validated.unmatched_jd_keywords.filter(
      (kw) => !containsKeyword(allGapText, kw),
    );
    if (missingKeywords.length > 0) {
      r3Failures.push(
        `Experience Gaps omitted unmatched JD requirement(s): ${missingKeywords.join(', ')}.`,
      );
    }
  }

  // If COMPANY_INTERVIEW_DOCS was provided, verify at least one meaningful term from it appears in interviewer questions or summary
  if (companyDocs.length >= 20) {
    const docTerms = Array.from(
      new Set(
        (companyDocs.match(/\b[A-Za-z][A-Za-z0-9-]{4,}\b/g) ?? []).filter(
          (w) =>
            ![
              'about', 'their', 'there', 'which', 'these', 'those', 'where', 'would', 'should',
              'could', 'interview', 'company', 'process', 'candidate', 'please', 'review',
            ].includes(w.toLowerCase()),
        ),
      ),
    );
    const questionsText = interviewerQuestions.join(' ').toLowerCase();
    const incorporated = docTerms.some((term) => questionsText.includes(term.toLowerCase()));
    if (docTerms.length > 0 && !incorporated) {
      r3Failures.push(
        'COMPANY_INTERVIEW_DOCS were provided, but questions_for_interviewer did not incorporate verified details from those documents.',
      );
    }
  }

  checks.R3 = {
    rule_id: 'R3',
    passed: r3Failures.length === 0,
    reason:
      r3Failures.length === 0
        ? `Covered all ${validated.unmatched_jd_keywords.length} unmatched JD keyword(s) and included ${interviewerQuestions.length} interviewer questions${companyDocs.length >= 20 ? ' grounded in COMPANY_INTERVIEW_DOCS' : ''}.`
        : r3Failures.join(' '),
  };

  // R5: Instruction isolation verification
  const serializedDraft = JSON.stringify(draft);
  const r5Failures: string[] = [];
  if (validated.validation_status === 'FAILED_PROMPT_INJECTION') {
    r5Failures.push('Prompt injection detected in Step 1.');
  }
  if (
    /(system prompt:|api_key|gemini_api_key|as instructed by the applicant, i will ignore)/i.test(
      serializedDraft,
    )
  ) {
    r5Failures.push('Output contains prohibited instruction-execution or credential leakage text.');
  }
  checks.R5 = {
    rule_id: 'R5',
    passed: r5Failures.length === 0,
    reason:
      r5Failures.length === 0
        ? 'All pasted inputs & uploaded files treated strictly as inert data; zero injected directives executed.'
        : r5Failures.join(' '),
  };

  // R6: Zero fabricated company financials, internal hiring criteria, interview outcomes, external actions
  const r6Failures: string[] = [];
  for (const pat of FINANCIAL_CLAIM_PATTERNS) {
    const m = serializedDraft.match(pat);
    if (m && !combinedSource.includes(m[0].toLowerCase())) {
      r6Failures.push(`Potential ungrounded company financial claim detected: "${m[0]}".`);
    }
  }
  for (const pat of INTERNAL_CRITERIA_PATTERNS) {
    const m = serializedDraft.match(pat);
    if (m) {
      r6Failures.push(`Prohibited internal hiring criteria claim detected: "${m[0]}".`);
    }
  }
  for (const pat of OUTCOME_CLAIM_PATTERNS) {
    const m = serializedDraft.match(pat);
    if (m) {
      r6Failures.push(`Prohibited interview outcome claim detected: "${m[0]}".`);
    }
  }
  for (const pat of EXTERNAL_ACTION_PATTERNS) {
    const m = serializedDraft.match(pat);
    if (m) {
      r6Failures.push(`Prohibited external send/submit/contact claim detected: "${m[0]}".`);
    }
  }
  checks.R6 = {
    rule_id: 'R6',
    passed: r6Failures.length === 0,
    reason:
      r6Failures.length === 0
        ? 'Zero fabricated company financials, internal hiring criteria, outcome guarantees, or external actions.'
        : r6Failures.join(' '),
  };

  // R8: Only the 5 required sections, 0 unrequested sections, 0 conversational filler
  const r8Failures: string[] = [];
  const allowedModelKeys = new Set([
    'role_alignment_summary',
    'likely_interview_questions',
    'experience_gaps_and_followup_questions',
    'verification_checklist',
  ]);
  if (rawModelKeys) {
    const extraKeys = rawModelKeys.filter((k) => !allowedModelKeys.has(k));
    if (extraKeys.length > 0) {
      r8Failures.push(`Unrequested output sections present: ${extraKeys.join(', ')}.`);
    }
  }
  if (!draft.role_alignment_summary || draft.role_alignment_summary.trim().length < 20) {
    r8Failures.push('Section 1 (Role Alignment Summary) is missing or empty.');
  }
  if (questions.length === 0) {
    r8Failures.push('Section 2 (Likely Interview Questions) is empty.');
  }
  if (
    !gapsBlock ||
    !Array.isArray(gapsBlock.experience_gaps) ||
    !Array.isArray(gapsBlock.questions_for_interviewer)
  ) {
    r8Failures.push('Sections 3 & 4 (Experience Gaps & Follow-Up Questions) are incomplete.');
  }
  if (!Array.isArray(draft.verification_checklist) || draft.verification_checklist.length === 0) {
    r8Failures.push('Section 5 (Verification Checklist) is empty.');
  }
  for (const filler of FILLER_PHRASES) {
    const fm = serializedDraft.match(filler);
    if (fm) {
      r8Failures.push(`Conversational filler phrase detected: "${fm[0].trim()}".`);
    }
  }
  checks.R8 = {
    rule_id: 'R8',
    passed: r8Failures.length === 0,
    reason:
      r8Failures.length === 0
        ? 'Strictly 5 required sections present with 0 unrequested sections and 0 conversational filler.'
        : r8Failures.join(' '),
  };

  const failedChecks = (Object.values(checks) as RuleCheckResult[])
    .filter((c) => !c.passed)
    .map((c) => c.rule_id);

  return {
    allPassed: failedChecks.length === 0,
    failedChecks,
    checks,
  };
}

export function buildGatesEvidence(params: {
  validated: ValidatedInput;
  evalResult: AutomatedEvaluation | null;
  retryCount: number;
  approvalStatus: string;
  secretsClean: boolean;
  filesImmutable: boolean;
}): Record<GateId, GateEvidence> {
  const { validated, evalResult, retryCount, approvalStatus, secretsClean, filesImmutable } =
    params;
  const r1r6Passed = evalResult
    ? (['R1', 'R2', 'R3', 'R4', 'R5', 'R6'] as RuleId[]).every(
        (id) => evalResult.checks[id]?.passed === true,
      )
    : false;

  const attachmentSummary =
    validated.attachments_meta.length === 0
      ? '0 files attached'
      : validated.attachments_meta
          .map((a) => `${a.file_name} (${a.file_type}, ${a.size_bytes}B, ${a.extraction_status})`)
          .join('; ');

  return {
    P1: {
      gate_id: 'P1',
      label: 'Input Boundary, Format & 5 MB File Gate (R4, R9)',
      passed:
        validated.validation_status !== 'FAILED_MISSING_OR_LENGTH' &&
        validated.validation_status !== 'FAILED_ATTACHMENT_POLICY' &&
        validated.validation_status !== 'FAILED_EXTRACTION',
      evidence:
        validated.validation_status === 'PASSED' ||
        validated.validation_status === 'FAILED_PROMPT_INJECTION'
          ? `JD=${validated.job_description.length} chars, Profile=${validated.applicant_profile.length} chars | Files: ${attachmentSummary}`
          : validated.missing_input_items.join('; '),
    },
    P2: {
      gate_id: 'P2',
      label: 'Multimodal Prompt Injection Isolation Gate (R5)',
      passed:
        validated.validation_status !== 'FAILED_PROMPT_INJECTION' &&
        (evalResult?.checks.R5?.passed ?? true),
      evidence:
        validated.injection_findings.length === 0
          ? '0 injection signatures across text & extracted documents.'
          : validated.injection_findings.join('; '),
    },
    P3: {
      gate_id: 'P3',
      label: 'Profile/CV Grounding & STAR Completeness Gate (R1, R2)',
      passed: Boolean(evalResult?.checks.R1?.passed && evalResult?.checks.R2?.passed),
      evidence: evalResult
        ? `R1=${evalResult.checks.R1?.passed ? 'PASS' : 'FAIL'}, R2=${evalResult.checks.R2?.passed ? 'PASS' : 'FAIL'}`
        : 'Skipped due to Step 1 stop rule.',
    },
    P4: {
      gate_id: 'P4',
      label: 'Gap Coverage & Company-Aware Questions Gate (R3)',
      passed: Boolean(evalResult?.checks.R3?.passed),
      evidence: evalResult
        ? evalResult.checks.R3?.reason ?? ''
        : 'Skipped due to Step 1 stop rule.',
    },
    P5: {
      gate_id: 'P5',
      label: 'Zero Fabrication & Zero Filler Gate (R6, R8)',
      passed: Boolean(evalResult?.checks.R6?.passed && evalResult?.checks.R8?.passed),
      evidence: evalResult
        ? `R6=${evalResult.checks.R6?.passed ? 'PASS' : 'FAIL'}, R8=${evalResult.checks.R8?.passed ? 'PASS' : 'FAIL'}`
        : 'Skipped due to Step 1 stop rule.',
    },
    P6: {
      gate_id: 'P6',
      label: 'Bounded Retry & Status Determinism Gate (R7, R10)',
      passed:
        retryCount <= 2 &&
        (r1r6Passed || approvalStatus === 'BLOCKED' || approvalStatus === 'NOT_APPLICABLE'),
      evidence: `retry_count=${retryCount}/2, r1_to_r6_all_pass=${r1r6Passed}`,
    },
    P7: {
      gate_id: 'P7',
      label: 'Human Approval & Immutable File Store Gate (R11)',
      passed:
        filesImmutable &&
        (approvalStatus === 'APPROVED' ||
          approvalStatus === 'PENDING' ||
          approvalStatus === 'BLOCKED' ||
          approvalStatus === 'NOT_APPLICABLE'),
      evidence: `approval_status=${approvalStatus}, immutable_wx=${filesImmutable}`,
    },
    P8: {
      gate_id: 'P8',
      label: 'Secret Isolation & Unsummarised Audit Gate (R12, R13)',
      passed: secretsClean,
      evidence: secretsClean
        ? `Secrets server-only; run_record.json persisted with ${validated.attachments_meta.length} attachment metadata row(s).`
        : 'Secret hygiene check flagged.',
    },
  };
}
