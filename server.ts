import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import type { GovernanceOverview } from './src/types/agent.ts';
import {
  approvePrepRun,
  computeMonitoringMetrics,
  COST_CAP_USD,
  executePrepRun,
  getRuleSpecifications,
  MODEL_NAME,
  rejectPrepRun,
  runTestSuiteS1ToS8,
} from './server/agentRunner.ts';
import { MAX_FILE_BYTES, MAX_INPUT_CHARS, MIN_INPUT_CHARS } from './server/rulesEngine.ts';
import {
  getHandoverAcceptance,
  getRunDetail,
  getTestSuiteResults,
  listRunRecords,
  saveHandoverAcceptance,
} from './server/workspaceStore.ts';

const PORT = 3000;

async function startServer(): Promise<void> {
  const app = express();
  app.use(express.json({ limit: '45mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, agent: 'InterviewPrepAgent', model: MODEL_NAME });
  });

  app.get('/api/runs', (_req, res) => {
    try {
      const runs = listRunRecords();
      const metrics = computeMonitoringMetrics();
      res.json({ runs, metrics });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to list runs';
      res.status(500).json({ error: message });
    }
  });

  app.post('/api/runs', async (req, res) => {
    try {
      const jobDescriptionText =
        typeof req.body?.job_description_text === 'string'
          ? req.body.job_description_text
          : typeof req.body?.job_description === 'string'
            ? req.body.job_description
            : '';
      const applicantProfileText =
        typeof req.body?.applicant_profile_text === 'string'
          ? req.body.applicant_profile_text
          : typeof req.body?.applicant_profile === 'string'
            ? req.body.applicant_profile
            : '';

      const detail = await executePrepRun({
        job_description_text: jobDescriptionText,
        job_description_files: Array.isArray(req.body?.job_description_files)
          ? req.body.job_description_files
          : [],
        applicant_profile_text: applicantProfileText,
        cv_files: Array.isArray(req.body?.cv_files) ? req.body.cv_files : [],
        company_interview_docs: Array.isArray(req.body?.company_interview_docs)
          ? req.body.company_interview_docs
          : [],
      });
      const metrics = computeMonitoringMetrics();
      res.status(201).json({ detail, metrics });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to execute prep run';
      res.status(500).json({ error: message });
    }
  });

  app.get('/api/runs/:runId', (req, res) => {
    try {
      const detail = getRunDetail(req.params.runId);
      if (!detail) {
        res.status(404).json({ error: `Run "${req.params.runId}" not found.` });
        return;
      }
      res.json(detail);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to inspect run';
      res.status(400).json({ error: message });
    }
  });

  app.post('/api/runs/:runId/approve', (req, res) => {
    try {
      const approvedBy = typeof req.body?.approved_by === 'string' ? req.body.approved_by : '';
      const detail = approvePrepRun(req.params.runId, approvedBy);
      const metrics = computeMonitoringMetrics();
      res.json({ detail, metrics });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Approval failed';
      const status = message.startsWith('Conflict:') ? 409 : 400;
      res.status(status).json({ error: message });
    }
  });

  app.post('/api/runs/:runId/reject', (req, res) => {
    try {
      const reviewerName =
        typeof req.body?.reviewer_name === 'string' ? req.body.reviewer_name : '';
      const reason = typeof req.body?.reason === 'string' ? req.body.reason : '';
      const detail = rejectPrepRun(req.params.runId, reviewerName, reason);
      const metrics = computeMonitoringMetrics();
      res.json({ detail, metrics });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Rejection failed';
      res.status(400).json({ error: message });
    }
  });

  app.get('/api/governance', (_req, res) => {
    try {
      const overview: GovernanceOverview = {
        agent_name: 'InterviewPrepAgent',
        app_name: 'Interview Prep App',
        purpose:
          'Turn a job description (text or screenshot/PDF), an applicant profile (text or CV file), and optional company interview documents into a grounded interview prep pack for a job applicant.',
        pattern:
          'Single task (3-step pipeline: InputAndAttachmentValidator -> PrepPackBuilder -> ApplicantReviewer)',
        model: MODEL_NAME,
        input_constraints: {
          min_chars: MIN_INPUT_CHARS,
          max_chars: MAX_INPUT_CHARS,
          max_file_bytes: MAX_FILE_BYTES,
          fields: [
            'JOB_DESCRIPTION',
            'APPLICANT_PROFILE',
            'JOB_DESCRIPTION_FILES',
            'CV_FILES',
            'COMPANY_INTERVIEW_DOCS',
          ],
          attachment_policies: {
            job_description_files: { formats: ['PNG', 'JPG', 'PDF'], max_files: 1, max_mb: 5 },
            cv_files: { formats: ['PDF', 'DOCX'], max_files: 1, max_mb: 5 },
            company_interview_docs: {
              formats: ['PDF', 'DOCX', 'PNG', 'JPG'],
              max_files: 3,
              max_mb: 5,
            },
          },
        },
        out_of_scope: [
          '0 external sends (no emails, recruiter outreach, or webhook posts)',
          '0 application submissions',
          '0 file overwrites of prior run files',
          '0 file deletes in workspace store',
          '0 fabricated claims, company financials, internal hiring criteria, or outcome guarantees',
        ],
        baseline_and_target: {
          baseline_hallucination_rate_pct: 28,
          target_hallucination_rate_pct: 0,
          baseline_star_compliance_pct: 65,
          target_star_compliance_pct: 100,
          baseline_approval_gate_pct: 0,
          target_approval_gate_pct: 100,
          max_retries_per_step: 2,
        },
        popia_note: {
          responsible_party: 'Client Organization (Accountable Owner: Kerissa Naicker)',
          lawful_basis:
            'Consent & Legitimate Interest of the Applicant preparing their own interview materials (POPIA Section 11(1)(a) & (f)).',
          data_categories:
            'JOB_DESCRIPTION (text or screenshot/PDF), APPLICANT_PROFILE & uploaded CV (PDF/DOCX), and optional COMPANY_INTERVIEW_DOCS (PDF/DOCX/PNG/JPG); may contain personal identifiers.',
          cross_border_transfer_check:
            'POPIA Section 72 checked: Gemini API multimodal extraction & inference process transient input payloads over TLS without training retention; workspace run artifacts persist locally in workspace_runs/.',
          retention_period:
            '30 days active retention in local workspace_runs/ store unless archived by Client Owner; 0 automated deletes or overwrites.',
          secrets_location:
            'Server runtime Secrets store (AI Studio Settings > Secrets / process.env.GEMINI_API_KEY); never written to code, prompts, or workspace files.',
        },
        rules: getRuleSpecifications(),
        metrics: computeMonitoringMetrics(),
        acceptance: getHandoverAcceptance(),
      };
      res.json(overview);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to load governance overview';
      res.status(500).json({ error: message });
    }
  });

  app.post('/api/governance/accept', (req, res) => {
    try {
      const current = getHandoverAcceptance();
      const clientOwner =
        typeof req.body?.client_owner === 'string' && req.body.client_owner.trim()
          ? req.body.client_owner.trim()
          : current.client_owner;
      const h9loopOwner =
        typeof req.body?.h9loop_owner === 'string' && req.body.h9loop_owner.trim()
          ? req.body.h9loop_owner.trim()
          : current.h9loop_owner;
      const acceptedBy =
        typeof req.body?.accepted_by === 'string' && req.body.accepted_by.trim()
          ? req.body.accepted_by.trim()
          : clientOwner;
      const popiaReviewed = Boolean(req.body?.popia_reviewed);
      const notes = typeof req.body?.notes === 'string' ? req.body.notes.trim() : current.notes;

      if (!popiaReviewed) {
        res.status(400).json({
          error: 'POPIA data note review must be confirmed before recording production acceptance (R14).',
        });
        return;
      }

      const saved = saveHandoverAcceptance({
        client_owner: clientOwner,
        h9loop_owner: h9loopOwner,
        popia_reviewed: popiaReviewed,
        popia_reviewed_by: acceptedBy,
        accepted: true,
        accepted_by: acceptedBy,
        accepted_at: new Date().toISOString(),
        notes: notes || `Accepted under $${COST_CAP_USD.toFixed(2)} USD cost cap.`,
      });
      res.json(saved);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to record acceptance';
      res.status(500).json({ error: message });
    }
  });

  app.get('/api/tests', (_req, res) => {
    try {
      res.json({ results: getTestSuiteResults(), metrics: computeMonitoringMetrics() });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to read test suite results';
      res.status(500).json({ error: message });
    }
  });

  app.post('/api/tests/run', async (_req, res) => {
    try {
      const results = await runTestSuiteS1ToS8();
      const metrics = computeMonitoringMetrics();
      res.json({ results, metrics });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to execute test suite';
      res.status(500).json({ error: message });
    }
  });

  const isProd = process.env.NODE_ENV === 'production';
  const distDir = path.resolve(process.cwd(), 'dist');

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else if (fs.existsSync(distDir)) {
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`InterviewPrepAgent server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Fatal server startup error:', err);
  process.exit(1);
});
