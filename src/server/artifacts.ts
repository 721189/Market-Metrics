/**
 * Raw artifact persistence boundary.
 *
 * Large fetched artifacts (raw HTML, raw PDF bytes, normalized text) should
 * live in object storage, not in Firestore. Firestore holds the structured
 * research graph and a lightweight reference + metadata for each artifact.
 *
 * This module defines the interface and a no-op / in-memory implementation
 * suitable for local development and tests. Production should plug in a real
 * object storage backend (S3, GCS, etc.).
 */

import { adminDb } from '../lib/firebase-admin.js';
import { getStorageInstance, getStorageBucket } from '../lib/firebase-admin.js';
import { createHash, createHmac } from 'node:crypto';
export interface RetrievalArtifact {
  source_id: string;
  job_id: string;
  url: string;
  retrieved_at: string;
  parser_version: string;
  normalizer_version: string;
  content_type: string;
  content_hash: string;
  raw_size_bytes: number;
  normalized_text_size_bytes: number;
  storage_ref: string; // provider-specific key / URI for the raw blob
  /** Storage reference for normalized text used by citation offsets. */
  normalized_text_ref?: string;
  raw_available: boolean;
  normalized_text_available: boolean;
}

export interface ArtifactStorage {
  /**
   * Store the raw bytes for a fetched document. Returns a storage reference
   * (key/URI) that can be used to retrieve it later.
   */
  putRaw(source_id: string, job_id: string, url: string, contentType: string, bytes: Buffer): Promise<string>;

  /**
   * Store normalized text for a fetched document.
   */
  putNormalizedText(source_id: string, job_id: string, text: string): Promise<string>;

  /**
   * Retrieve raw bytes by storage reference.
   */
  getRaw(storageRef: string): Promise<Buffer | null>;

  /**
   * Retrieve normalized text by storage reference.
   */
  getNormalizedText(storageRef: string): Promise<string | null>;

  /**
   * Delete an artifact (for cleanup / retention policies).
   */
  delete(source_id: string, job_id: string): Promise<void>;

  /** Delete every raw and normalized object belonging to a job. */
  deleteJob(job_id: string): Promise<void>;
}

/**
 * In-memory artifact store for local development and tests.
 *
 * Not suitable for production durability or capacity, but it lets the
 * pipeline and tests exercise the artifact boundary without requiring a
 * real object storage provider.
 */
export class InMemoryArtifactStorage implements ArtifactStorage {
  private readonly store = new Map<string, Buffer>();
  private readonly textStore = new Map<string, string>();

  putRaw(source_id: string, job_id: string, url: string, contentType: string, bytes: Buffer): Promise<string> {
    const ref = artifactRef(source_id, job_id, 'raw');
    this.store.set(ref, bytes);
    return Promise.resolve(ref);
  }

  putNormalizedText(source_id: string, job_id: string, text: string): Promise<string> {
    const ref = artifactRef(source_id, job_id, 'normalized');
    this.textStore.set(ref, text);
    return Promise.resolve(ref);
  }

  getRaw(storageRef: string): Promise<Buffer | null> {
    return Promise.resolve(this.store.get(storageRef) || null);
  }

  getNormalizedText(storageRef: string): Promise<string | null> {
    return Promise.resolve(this.textStore.get(storageRef) || null);
  }

  delete(source_id: string, job_id: string): Promise<void> {
    const rawRef = artifactRef(source_id, job_id, 'raw');
    const textRef = artifactRef(source_id, job_id, 'normalized');
    this.store.delete(rawRef);
    this.textStore.delete(textRef);
    return Promise.resolve();
  }

  async deleteJob(job_id: string): Promise<void> {
    const prefix = `artifacts/${job_id}/`;
    for (const ref of this.store.keys()) {
      if (ref.startsWith(prefix)) this.store.delete(ref);
    }
    for (const ref of this.textStore.keys()) {
      if (ref.startsWith(prefix)) this.textStore.delete(ref);
    }
  }
}

export function artifactRef(source_id: string, job_id: string, kind: 'raw' | 'normalized'): string {
  return `artifacts/${job_id}/${source_id}/${kind}`;
}



// ---------------------------------------------------------------------------
// Firebase and Backblaze B2 artifact stores (production)
// ---------------------------------------------------------------------------

export class FirestoreArtifactStorage implements ArtifactStorage {
  readonly kind = 'firebase-storage';

  constructor() {
    getStorageBucket();
  }

  async putBlob(storageRef: string, contentType: string, bytes: Buffer): Promise<void> {
    const bucket = getStorageInstance();
    await bucket.file(storageRef).save(bytes, {
      contentType,
      metadata: {
        cacheControl: 'no-cache',
        metadata: {
          job_id: storageRef.split('/')[1] || 'unknown',
          source_id: storageRef.split('/')[2] || 'unknown',
          kind: storageRef.split('/').slice(-1)[0] || 'unknown',
        },
      },
    });
  }

  async putRaw(source_id: string, job_id: string, url: string, contentType: string, bytes: Buffer): Promise<string> {
    const ref = artifactRef(source_id, job_id, 'raw');
    await this.putBlob(ref, contentType, bytes);
    return ref;
  }

  async putNormalizedText(source_id: string, job_id: string, text: string): Promise<string> {
    const ref = artifactRef(source_id, job_id, 'normalized');
    await this.putBlob(ref, 'text/plain; charset=utf-8', Buffer.from(text, 'utf8'));
    return ref;
  }

  async getRaw(storageRef: string): Promise<Buffer | null> {
    try {
      const bucket = getStorageInstance();
      const file = bucket.file(storageRef);
      const [exists] = await file.exists();
      if (!exists) return null;
      const [data] = await file.download();
      return Buffer.from(data);
    } catch (error) {
      if ((error as { code?: number })?.code === 404) return null;
      throw error;
    }
  }

  async getNormalizedText(storageRef: string): Promise<string | null> {
    const raw = await this.getRaw(storageRef);
    return raw === null ? null : raw.toString('utf8');
  }

  async delete(source_id: string, job_id: string): Promise<void> {
    const bucket = getStorageInstance();
    const refs = [artifactRef(source_id, job_id, 'raw'), artifactRef(source_id, job_id, 'normalized')];
    await Promise.all(refs.map(async (ref) => {
      try {
        await bucket.file(ref).delete();
      } catch (error) {
        if ((error as { code?: number })?.code !== 404) throw error;
      }
    }));
  }

  async deleteJob(job_id: string): Promise<void> {
    const bucket = getStorageInstance();
    const [files] = await bucket.getFiles({ prefix: 'artifacts/' + job_id + '/' });
    await Promise.all(files.map(async (file) => {
      try {
        await file.delete();
      } catch (error) {
        if ((error as { code?: number })?.code !== 404) throw error;
      }
    }));
  }
}

type FetchLike = typeof fetch;

function sha256(value: Buffer | string): string {
  return createHash('sha256').update(value).digest('hex');
}

function hmac(key: Buffer | string, value: string): Buffer {
  return createHmac('sha256', key).update(value).digest();
}

function encodeObjectKey(key: string): string {
  return key.split('/').map((part) => encodeURIComponent(part)).join('/');
}

function decodeXml(value: string): string {
  return value
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#x([0-9a-f]+);/gi, (_match, hex) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#([0-9]+);/g, (_match, dec) => String.fromCodePoint(parseInt(dec, 10)));
}

/**
 * S3-compatible Backblaze B2 artifact store using AWS Signature Version 4.
 * Uses Node's built-in crypto/fetch APIs and requires no additional dependency.
 */
export class BackblazeArtifactStorage implements ArtifactStorage {
  readonly kind = 'backblaze-b2';
  private readonly endpoint: URL;
  private readonly bucket: string;
  private readonly region: string;
  private readonly keyId: string;
  private readonly applicationKey: string;
  private readonly fetchImpl: FetchLike;

  constructor(options: {
    endpoint?: string;
    bucket?: string;
    region?: string;
    keyId?: string;
    applicationKey?: string;
    fetchImpl?: FetchLike;
  } = {}) {
    const endpoint = (options.endpoint || process.env.B2_ENDPOINT || '').trim();
    this.bucket = (options.bucket || process.env.B2_BUCKET_NAME || '').trim();
    this.region = (options.region || process.env.B2_REGION || '').trim();
    this.keyId = (options.keyId || process.env.B2_KEY_ID || '').trim();
    this.applicationKey = (options.applicationKey || process.env.B2_APPLICATION_KEY || '').trim();
    this.fetchImpl = options.fetchImpl || fetch;

    if (!endpoint || !this.bucket || !this.region || !this.keyId || !this.applicationKey) {
      throw new Error('Backblaze B2 storage requires B2_ENDPOINT, B2_BUCKET_NAME, B2_REGION, B2_KEY_ID and B2_APPLICATION_KEY.');
    }
    this.endpoint = new URL(endpoint.startsWith('http') ? endpoint : 'https://' + endpoint);
    if (this.endpoint.protocol !== 'https:') throw new Error('Backblaze B2 endpoint must use HTTPS.');
    if (this.endpoint.pathname !== '/' && this.endpoint.pathname !== '') {
      throw new Error('Backblaze B2 endpoint must be an origin without a path.');
    }
  }

  private async request(method: string, key?: string, query?: Record<string, string>, body?: Buffer, contentType?: string): Promise<Response> {
    const url = new URL(this.endpoint.toString());
    url.pathname = '/' + encodeURIComponent(this.bucket) + (key ? '/' + encodeObjectKey(key) : '');
    if (query) {
      for (const [name, value] of Object.entries(query).sort(([a], [b]) => a.localeCompare(b))) {
        url.searchParams.set(name, value);
      }
    }

    const payloadHash = sha256(body || Buffer.alloc(0));
    const now = new Date().toISOString().replace(/[:-]|\.\d{3}/g, '');
    const date = now.slice(0, 8);
    const headers: Record<string, string> = {
      'x-amz-content-sha256': payloadHash,
      'x-amz-date': now,
    };
    if (contentType) headers['content-type'] = contentType;

    const canonicalHeaderNames = [...Object.keys(headers), 'host'].sort();
    const canonicalHeaders = canonicalHeaderNames.map((name) =>
      name === 'host' ? 'host:' + url.host + '\n' : name + ':' + headers[name].trim() + '\n'
    ).join('');
    const signedHeaders = canonicalHeaderNames.join(';');
    const canonicalQuery = [...url.searchParams.entries()]
      .sort(([a, av], [b, bv]) => a.localeCompare(b) || av.localeCompare(bv))
      .map(([name, value]) => encodeURIComponent(name) + '=' + encodeURIComponent(value).replace(/[!'()*]/g, (char) => '%' + char.charCodeAt(0).toString(16).toUpperCase()))
      .join('&');
    url.search = canonicalQuery ? '?' + canonicalQuery : '';
    const canonicalRequest = [method, url.pathname, canonicalQuery, canonicalHeaders, signedHeaders, payloadHash].join('\n');
    const scope = date + '/' + this.region + '/s3/aws4_request';
    const stringToSign = ['AWS4-HMAC-SHA256', now, scope, sha256(canonicalRequest)].join('\n');
    const dateKey = hmac('AWS4' + this.applicationKey, date);
    const regionKey = hmac(dateKey, this.region);
    const serviceKey = hmac(regionKey, 's3');
    const signingKey = hmac(serviceKey, 'aws4_request');
    const signature = createHmac('sha256', signingKey).update(stringToSign).digest('hex');
    headers.authorization = 'AWS4-HMAC-SHA256 Credential=' + this.keyId + '/' + scope
      + ', SignedHeaders=' + signedHeaders + ', Signature=' + signature;

    return this.fetchImpl(url, {
      method,
      headers,
      body: body ? body as unknown as BodyInit : undefined,
    });
  }

  private async ensureSuccess(response: Response, operation: string, allowMissing = false): Promise<boolean> {
    if (allowMissing && response.status === 404) return false;
    if (!response.ok) {
      const detail = (await response.text()).slice(0, 500);
      throw new Error('Backblaze B2 ' + operation + ' failed (' + response.status + '): ' + detail);
    }
    return true;
  }

  async putRaw(source_id: string, job_id: string, url: string, contentType: string, bytes: Buffer): Promise<string> {
    const ref = artifactRef(source_id, job_id, 'raw');
    const response = await this.request('PUT', ref, undefined, bytes, contentType || 'application/octet-stream');
    await this.ensureSuccess(response, 'upload');
    return ref;
  }

  async putNormalizedText(source_id: string, job_id: string, text: string): Promise<string> {
    const ref = artifactRef(source_id, job_id, 'normalized');
    const response = await this.request('PUT', ref, undefined, Buffer.from(text, 'utf8'), 'text/plain; charset=utf-8');
    await this.ensureSuccess(response, 'normalized-text upload');
    return ref;
  }

  async getRaw(storageRef: string): Promise<Buffer | null> {
    const response = await this.request('GET', storageRef);
    if (!(await this.ensureSuccess(response, 'download', true))) return null;
    return Buffer.from(await response.arrayBuffer());
  }

  async getNormalizedText(storageRef: string): Promise<string | null> {
    const raw = await this.getRaw(storageRef);
    return raw === null ? null : raw.toString('utf8');
  }

  private async deleteAllVersions(prefix: string): Promise<void> {
    let keyMarker: string | undefined;
    let versionIdMarker: string | undefined;
    let truncated = false;
    do {
      const query: Record<string, string> = { versions: 'null', prefix };
      if (keyMarker) query['key-marker'] = keyMarker;
      if (versionIdMarker) query['version-id-marker'] = versionIdMarker;
      const response = await this.request('GET', undefined, query);
      await this.ensureSuccess(response, 'list artifact versions');
      const xml = await response.text();
      const versions: Array<{ key: string; versionId: string }> = [];
      for (const match of xml.matchAll(/<(Version|DeleteMarker)>([\s\S]*?)<\/\1>/g)) {
        const keyMatch = match[2].match(/<Key>([\s\S]*?)<\/Key>/);
        const versionMatch = match[2].match(/<VersionId>([\s\S]*?)<\/VersionId>/);
        if (keyMatch && versionMatch) {
          versions.push({ key: decodeXml(keyMatch[1]), versionId: decodeXml(versionMatch[1]) });
        }
      }
      for (const version of versions) {
        const deleted = await this.request('DELETE', version.key, { versionId: version.versionId });
        await this.ensureSuccess(deleted, 'permanently delete artifact version', true);
      }
      truncated = /<IsTruncated>true<\/IsTruncated>/i.test(xml);
      const nextKey = xml.match(/<NextKeyMarker>([\s\S]*?)<\/NextKeyMarker>/);
      const nextVersion = xml.match(/<NextVersionIdMarker>([\s\S]*?)<\/NextVersionIdMarker>/);
      keyMarker = nextKey ? decodeXml(nextKey[1]) : undefined;
      versionIdMarker = nextVersion ? decodeXml(nextVersion[1]) : undefined;
      if (truncated && !keyMarker) {
        throw new Error('Backblaze B2 returned a truncated version listing without a next key marker.');
      }
    } while (truncated);
  }

  async delete(source_id: string, job_id: string): Promise<void> {
    await this.deleteAllVersions('artifacts/' + job_id + '/' + source_id + '/');
  }

  async deleteJob(job_id: string): Promise<void> {
    await this.deleteAllVersions('artifacts/' + job_id + '/');
  }
}

/** Select the configured durable production artifact backend. */
export function createArtifactStorage(): ArtifactStorage {
  const provider = (process.env.ARTIFACT_STORAGE_PROVIDER || 'firebase').trim().toLowerCase();
  if (['backblaze', 'backblaze-b2', 'b2'].includes(provider)) return new BackblazeArtifactStorage();
  if (['firebase', 'firebase-storage'].includes(provider)) return new FirestoreArtifactStorage();
  throw new Error("Unsupported ARTIFACT_STORAGE_PROVIDER '" + provider + "'.");
}

export function parseArtifactRef(ref: string): { job_id: string; source_id: string; kind: string } | null {
  // artifacts/{job_id}/{source_id}/{kind}
  const parts = ref.split('/');
  if (parts.length >= 4 && parts[0] === 'artifacts') {
    return {
      job_id: parts[1],
      source_id: parts[2],
      kind: parts[3],
    };
  }
  return null;
}
