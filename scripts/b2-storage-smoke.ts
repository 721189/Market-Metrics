import 'dotenv/config';

import { randomUUID } from 'node:crypto';
import { BackblazeArtifactStorage } from '../src/server/artifacts.js';

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

async function runB2StorageSmokeTest(): Promise<void> {
  const required = [
    'B2_ENDPOINT',
    'B2_BUCKET_NAME',
    'B2_REGION',
    'B2_KEY_ID',
    'B2_APPLICATION_KEY',
  ];
  const missing = required.filter((name) => !process.env[name]?.trim());
  assert(missing.length === 0, 'Missing required environment variables: ' + missing.join(', '));

  const storage = new BackblazeArtifactStorage();
  const jobId = 'b2-smoke-' + randomUUID();
  const sourceId = 'source-' + randomUUID();
  const payload = Buffer.from('market-metrics-b2-smoke:' + randomUUID(), 'utf8');
  const normalizedText = 'B2 normalized-text smoke test:' + randomUUID();
  let uploadStarted = false;

  try {
    const rawRef = await storage.putRaw(
      sourceId,
      jobId,
      'https://example.invalid/market-metrics-b2-smoke',
      'application/octet-stream',
      payload,
    );
    uploadStarted = true;

    const downloaded = await storage.getRaw(rawRef);
    assert(downloaded !== null && downloaded.equals(payload), 'Raw upload/download integrity check failed.');

    const normalizedRef = await storage.putNormalizedText(sourceId, jobId, normalizedText);
    const downloadedText = await storage.getNormalizedText(normalizedRef);
    assert(downloadedText === normalizedText, 'Normalized-text upload/download integrity check failed.');

    console.log('[B2 smoke] Raw and normalized upload/download passed.');

    await storage.deleteJob(jobId);
    const rawAfterDelete = await storage.getRaw(rawRef);
    const textAfterDelete = await storage.getNormalizedText(normalizedRef);
    assert(rawAfterDelete === null, 'Raw object still exists after deleteJob().');
    assert(textAfterDelete === null, 'Normalized object still exists after deleteJob().');

    console.log('[B2 smoke] Job-prefix listing/cleanup passed.');

    // Also verify per-source deletion is safe to repeat for already-missing keys.
    await storage.delete(sourceId, jobId);
    console.log('[B2 smoke] Per-source idempotent deletion passed.');
    uploadStarted = false;
  } catch (error) {
    if (uploadStarted) {
      try {
        await storage.delete(sourceId, jobId);
      } catch {
        console.error('[B2 smoke] Cleanup attempt failed; inspect the unique b2-smoke job prefix in the bucket.');
      }
    }
    throw error;
  }
}

runB2StorageSmokeTest().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : 'Unknown B2 smoke-test failure.';
  console.error('[B2 smoke] FAILED:', message);
  process.exitCode = 1;
});
