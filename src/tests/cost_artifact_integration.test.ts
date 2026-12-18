/**
 * P1 integration tests for cost governor + artifact persistence wiring.
 *
 * These exercises are deterministic and do not require a real object storage
 * provider: InMemoryArtifactStorage is used by default.
 */

import { CostGovernor, resolveCostStoreKind, __setCostStoreForTests } from '../server/cost_governor.js';
import { InMemoryCostStore } from '../server/stores.js';
import { InMemoryArtifactStorage, artifactRef, RetrievalArtifact } from '../server/artifacts.js';
import { logEnvelope } from '../server/rate_limits.js';
import { RealDocumentFetcher } from '../server/fetcher.js';

function approxEqual(a: number, b: number, tol = 0.01): boolean {
  return Math.abs(a - b) <= tol;
}

async function runCostGovernorTests(): Promise<{ passed: boolean; message: string }> {
  console.log('[Cost/Artifact Integration] Running cost governor + artifact persistence tests...');

  // Production budget accounting must be durable across process restarts.
  if (resolveCostStoreKind({ APP_ENV: 'production' }) !== 'firestore') {
    return { passed: false, message: 'Production must default to the Firestore cost store' };
  }
  if (resolveCostStoreKind({ NODE_ENV: 'test' }) !== 'memory') {
    return { passed: false, message: 'Tests must retain the in-memory cost store default' };
  }
  if (resolveCostStoreKind({ APP_ENV: 'production', COST_STORE: 'memory' }) !== 'memory') {
    return { passed: false, message: 'An explicit COST_STORE selection must override the production default' };
  }

  // The pre-job gate and post-job writer must share the same durable bucket.
  const testCostStore = new InMemoryCostStore();
  __setCostStoreForTests(testCostStore);
  try {
    await new CostGovernor().recordJobCost('budget-user', 'budget-job', 11);
    const blocked = await new CostGovernor({ userDailyBudgetUsd: 10 }).canStartJob('budget-user');
    if (!blocked?.startsWith('BUDGET_EXCEEDED')) {
      return { passed: false, message: 'Recorded job spend must block the next job after the daily budget is reached' };
    }
  } finally {
    __setCostStoreForTests(null);
  }

  // --- Cost governor: cap enforcement ---
  const governor = new CostGovernor({ maxSources: 3, maxDocumentSizeBytes: 1000 });
  if (governor.allowFetch(500) !== null) {
    return { passed: false, message: 'allowFetch should allow a small document' };
  }
  if (governor.allowFetch(2000) !== 'Document too large: 2000 bytes exceeds 1000 bytes') {
    return { passed: false, message: 'allowFetch should reject an oversized document' };
  }

  // Exhaust the source cap.
  governor.recordFetch(100, 0.01);
  governor.recordFetch(100, 0.01);
  governor.recordFetch(100, 0.01);
  if (governor.allowFetch(50) !== 'Source cap exceeded: 3 sources per request') {
    return { passed: false, message: 'allowFetch should reject after maxSources exhausted' };
  }

  // --- Cost governor: budget enforcement ---
  const budgetGov = new CostGovernor({ requestBudgetUsd: 0.05 });
  budgetGov.recordFetch(100, 0.02);
  budgetGov.recordFetch(100, 0.02);
  budgetGov.recordFetch(100, 0.02);
  if (budgetGov.checkRequestBudget() !== 'Request budget exceeded: $0.05 per request') {
    return { passed: false, message: 'checkRequestBudget should fire when estimated cost exceeds budget' };
  }

  // --- Artifact persistence ---
  const storage = new InMemoryArtifactStorage();
  const ref = await storage.putRaw('src-1', 'job-1', 'https://example.test/src-1', 'text/plain', Buffer.from('hello world'));
  if (ref !== artifactRef('src-1', 'job-1', 'raw')) {
    return { passed: false, message: 'putRaw should return the expected artifactRef' };
  }
  const got = await storage.getRaw(ref);
  if (!got || got.toString() !== 'hello world') {
    return { passed: false, message: 'getRaw should return the stored bytes' };
  }

  const textRef = await storage.putNormalizedText('src-1', 'job-1', 'normalized text here');
  if ((await storage.getNormalizedText(textRef)) !== 'normalized text here') {
    return { passed: false, message: 'getNormalizedText should return the stored text' };
  }

  // delete
  await storage.delete('src-1', 'job-1');
  if (await storage.getRaw(ref) !== null) {
    return { passed: false, message: 'delete should remove the raw artifact' };
  }

  // --- Backblaze B2 S3-compatible adapter (mocked transport) ---
  const b2Requests: Array<{ url: string; method: string; authorization: string }> = [];
  let b2Stored = Buffer.from('b2 artifact payload');
  const b2Fetch: typeof fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    const requestUrl = String(input);
    const method = init?.method || 'GET';
    const headers = new Headers(init?.headers);
    b2Requests.push({
      url: requestUrl,
      method,
      authorization: headers.get('authorization') || '',
    });
    if (method === 'PUT') {
      b2Stored = Buffer.from((init?.body || new Uint8Array()) as ArrayBuffer);
      return new Response(null, { status: 200 });
    }
    if (method === 'GET' && requestUrl.includes('list-type=2')) {
      return new Response(
        '<ListBucketResult><Contents><Key>artifacts/job-b2/src-1/raw</Key></Contents><Contents><Key>artifacts/job-b2/src-1/normalized</Key></Contents><IsTruncated>false</IsTruncated></ListBucketResult>',
        { status: 200 },
      );
    }
    if (method === 'GET') return new Response(b2Stored, { status: 200 });
    if (method === 'DELETE') return new Response(null, { status: 204 });
    return new Response('unexpected request', { status: 400 });
  };
  const b2 = new (await import('../server/artifacts.js')).BackblazeArtifactStorage({
    endpoint: 'https://s3.ca-east-006.backblazeb2.com',
    bucket: 'market-metrics-artifacts-721189',
    region: 'ca-east-006',
    keyId: 'test-key-id',
    applicationKey: 'test-application-secret',
    fetchImpl: b2Fetch,
  });
  const b2Ref = await b2.putRaw('src-1', 'job-b2', 'https://example.test', 'text/plain', Buffer.from('b2 artifact payload'));
  if (b2Ref !== artifactRef('src-1', 'job-b2', 'raw')) {
    return { passed: false, message: 'Backblaze upload should preserve the existing artifact reference format' };
  }
  const b2Read = await b2.getRaw(b2Ref);
  if (!b2Read || b2Read.toString() !== 'b2 artifact payload') {
    return { passed: false, message: 'Backblaze download should return the uploaded bytes' };
  }
  await b2.delete('src-1', 'job-b2');
  await b2.deleteJob('job-b2');
  if (b2Requests.some((request) => !request.authorization.startsWith('AWS4-HMAC-SHA256 '))) {
    return { passed: false, message: 'Backblaze requests must be signed with AWS Signature Version 4' };
  }
  const deleteRequests = b2Requests.filter((request) => request.method === 'DELETE');
  if (deleteRequests.length !== 4 ||
      deleteRequests.some((request) => request.url.includes('versionId=')) ||
      !deleteRequests.some((request) => request.url.includes('artifacts/job-b2/src-1/raw')) ||
      !deleteRequests.some((request) => request.url.includes('artifacts/job-b2/src-1/normalized'))) {
    return { passed: false, message: 'Backblaze cleanup must delete raw and normalized objects by key without requiring version-delete permissions' };
  }
  if (!b2Requests.some((request) => request.method === 'GET' && request.url.includes('list-type=2') && request.url.includes('prefix=artifacts%2Fjob-b2%2F'))) {
    return { passed: false, message: 'Backblaze job cleanup must list objects by job prefix before deleting them' };
  }

  // --- RetrievalArtifact shape ---
  const artifact: RetrievalArtifact = {
    source_id: 'src-1',
    job_id: 'job-1',
    url: 'https://example.test/src-1',
    retrieved_at: new Date().toISOString(),
    parser_version: '1.0.0',
    normalizer_version: '1.0.0',
    content_type: 'text/plain',
    content_hash: 'sha256-of-empty',
    raw_size_bytes: 0,
    normalized_text_size_bytes: 0,
    storage_ref: ref,
    raw_available: true,
    normalized_text_available: true,
  };
  if (artifact.source_id !== 'src-1' || artifact.storage_ref !== ref) {
    return { passed: false, message: 'RetrievalArtifact should preserve identity fields' };
  }

    // --- Structured log envelope shape (production stdout-JSON path) ---
  // logEnvelope routes through logger.info -> emit() -> JSON-lines on stdout
  // ONLY when NODE_ENV=production (the real deployment path). This test must
  // exercise that production path, not the human-readable dev formatter, so we
  // force NODE_ENV=production locally, run the assertion, then restore it.
  const savedNodeEnv = process.env.NODE_ENV;
  process.env.NODE_ENV = 'production';
  const written: string[] = [];
  // In production mode emit() writes non-error levels (info/debug/warn) to
  // process.stdout. Capture it to validate the structured JSON path.
  const stream = process.stdout;
  const origWrite = stream.write.bind(stream);
  const capture = (chunk: any): boolean => {
    written.push(String(chunk));
    return true;
  };
  (stream as any).write = capture;
  try {
    logEnvelope(
      'stage',
      {
        request_id: 'req-1',
        user_id: 'usr-1',
        job_id: 'job-1',
        stage: 'PLANNING',
        status: 'success',
        duration_ms: 8,
      },
      'Planning stage completed',
    );
  } finally {
    (stream as any).write = origWrite;
    process.env.NODE_ENV = savedNodeEnv;
  }

  const raw = written.join('');
  // Production JSON-lines: one trimmed line per emit() call.
  const line = raw.trim().split('\n').pop();
  if (!line) {
    return { passed: false, message: 'logEnvelope should emit a line' };
  }
  const envelope = JSON.parse(line); // { timestamp, level, service, environment, event, message, ... }

  if (
    envelope.event !== 'stage' ||
    envelope.request_id !== 'req-1' ||
    envelope.user_id !== 'usr-1' ||
    envelope.job_id !== 'job-1' ||
    envelope.stage !== 'PLANNING' ||
    envelope.status !== 'success' ||
    envelope.duration_ms !== 8 ||
    envelope.message !== 'Planning stage completed'
  ) {
    return { passed: false, message: 'logEnvelope should preserve structured fields' };
  }

  console.log('[Cost/Artifact Integration] Cost governor + artifact persistence tests passed.');
  return { passed: true, message: 'Cost governor + artifact persistence integration tests passed.' };
}

async function run(): Promise<void> {
  const result = await runCostGovernorTests();
  if (!result.passed) {
    console.error('FAIL:', result.message);
    process.exit(1);
  }
}

run().catch(err => {
  console.error('Unexpected error:', err);
  process.exit(1);
});

export const runCostArtifactTest = run;
