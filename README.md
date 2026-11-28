# TalentLens

See the candidate, not the keywords.

TalentLens is a recruiter workspace for defining a role, approving a versioned rubric, importing resumes, and reviewing evidence before recording a hiring decision. The web app owns PostgreSQL through Prisma. FastAPI queues work in Redis, and Celery workers post signed events back to the web app.

## Start with Docker

1. Install Docker with Compose v2. Copy `.env.example` to `.env`.
2. Set distinct random values for `NEXTAUTH_SECRET`, `AGENT_API_KEY`, and `WEBHOOK_SECRET`. Set `DEMO_PASSWORD` to a password of 12–256 characters.
3. For live generation and screening, set the model API keys in the agent environment. With both keys configured, TalentLens uses Gemini first. A Gemini HTTP 429 switches that call to the configured free OpenRouter models. Set `AI_PROVIDER=openrouter` to use OpenRouter directly. Ling handles generation and assessment, ERNIE handles independent review, and Dots is the fallback. OpenRouter requests require structured outputs and exclude endpoints that collect data. The demo workspace and manual rubric editor work without model credentials.
4. Run the commands below. The first build downloads the NLP model and OCR tooling. The web container applies Prisma migrations on startup.

```sh
docker compose up --build -d
docker compose exec web pnpm db:seed
```

Open [TalentLens](http://localhost:3000) and sign in as `demo@talentlens.example` with your demo password. The seed creates the demo recruiter account or updates its password. Create a job in the workspace to start screening.

## Recruiter workflow

- **Jobs** shows open roles, candidate counts, and reviews awaiting decisions. Create a job with a pasted or uploaded description.
- **Rubric** lets you edit skills, weights, thresholds and criteria, and accept suggested rewrites. Approval creates a version. Every run retains its rubric ID.
- **Intake** accepts PDF, DOCX, ZIP, CSV and XLSX. For spreadsheets, select the Drive link and optional reported CGPA columns. Replace the placeholder link in [the sample sheet](docs/sample-drive-import.csv) with a shared PDF or DOCX. Sheet values are source metadata. The evaluation uses verified resume evidence.
- **Candidates** includes scores, flags, criteria outcomes and recruiter decisions. Filter the table to control CSV and PDF exports. Select candidates for bulk decisions or comparison.
- **Candidate detail** provides the redacted document, verified evidence, model activity, interview questions, a decision note and an editable invite draft. Sensitivity review requests a fresh evaluation with synthetic identity variants and records score deltas.
- **Audit trail** records rubric approvals, evaluations, decisions, exports and deletions. Set `MODEL_PRICES_JSON` to a JSON object mapping model IDs to input/output USD rates per million tokens for cost estimates. Absent rates contribute zero to the displayed estimate.

## Storage and operation

Compose binds public ports to loopback. Without Supabase configuration, uploaded originals use the shared named volume. To enable Supabase Storage, create a private bucket named `talentlens-resumes` with a 10 MB file limit and PDF and DOCX MIME types. Set `SUPABASE_URL` to the HTTPS project URL, `SUPABASE_SECRET_KEY` to a server-side secret key, and `SUPABASE_STORAGE_BUCKET` if you chose a different name. Only the web service has the secret. The worker receives a temporary signed URL and accepts downloads only from the configured project and bucket.

If an earlier deployment stored originals in S3, copy them to `resumes/<existing UUID>` in the private bucket and verify the copies before migrating those candidate references from `s3:<UUID>` to `supabase:<UUID>`. Locally stored originals continue to use the shared volume.

The worker's embedded Celery Beat scheduler checks original-file retention daily. `RETENTION_DAYS` defaults to 30. Run a single scheduler when scaling workers. Deleting a candidate removes its stored original and cascades review rows. Drive source files remain under their owner's control. `GEMINI_MAX_CONCURRENCY` bounds concurrent model requests across processes using Redis leases.

Service requests require `X-Api-Key`. Callbacks sign the Unix timestamp, a period, and the raw body with HMAC-SHA256. The handler accepts five minutes of clock skew, deduplicates event IDs transactionally, and checks the candidate's run ID before applying changes.

## Verification

```sh
pnpm install --frozen-lockfile
pnpm --filter @talentlens/web exec prisma generate
pnpm lint
pnpm typecheck
pnpm test
pnpm build
```

In `apps/agent-service`, use Python 3.12 with `pip install -r requirements-dev.txt`, install the English NER model with `python -m spacy download en_core_web_sm`, then run `ruff check`, `mypy app tests` and `pytest -q`. The suite includes document parsing, signed callbacks, Drive host restrictions, evidence removal, missing criteria, disagreement, injection regression checks and 60 synthetic labeled decision cases. These fixtures exercise scoring rules with mocked model outputs. Measuring accuracy on real hiring reviews requires independently labeled data.

The browser test runs against a seeded development database, a running production web build, and the loopback test API `uvicorn tests.e2e_service:app --host 127.0.0.1 --port 8000`. Set matching environment values for both services, including `UPLOAD_DIR`, `CALLBACK_URL`, `AGENT_SERVICE_URL`, `AUTH_URL`, `NEXTAUTH_URL` and the secrets above. Use `pnpm --filter @talentlens/web exec playwright install chromium`, then `pnpm --filter @talentlens/web exec playwright test`. Set `BROWSER_PATH` to use an existing Chromium browser. The test fixture processes synthetic resumes synchronously and substitutes deterministic AI and redaction responses. Production imports `app.main:app`.

The original [build specification](docs/SPEC.md) is retained for reference.

### Implementation details

The workspace uses custom Tailwind styling with TanStack Table, SWR, Lucide, and React Dropzone. Gemini structured calls handle extraction and parallel assessment. CrewAI runs the lead synthesis. The rubric stores screening criteria and thresholds as JSON alongside each version.

Docker Compose, live Gemini, live Drive and optional Supabase Storage and Langfuse require validation in the configured environment. The browser suite substitutes synthetic model and Drive responses and runs callbacks against PostgreSQL.
`SHOW_DEMO_CREDENTIALS=true` shows the Fill demo credentials button on the sign-in page. Use this setting only for a local demo because visitors can use the demo password to sign in.

## UI component registries

The web app's `components.json` configures the React Bits and Aceternity registries. shadcn installs component source into the app, where it can be reviewed and styled. MCP lets Codex discover the same registry entries and recommend which ones to install.

After restarting Codex, open a session in `D:\talentlens\apps\web` and run `/mcp` in the interactive CLI to check the shadcn server. From that directory, try asking Codex to find a React Bits component with reduced-motion support. Review a registry item with `pnpm dlx shadcn@latest view @aceternity/card-spotlight` before installing it.
