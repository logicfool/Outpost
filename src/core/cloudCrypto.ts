import { Buffer } from 'buffer';
import { hmac } from '@noble/hashes/hmac';
import { pbkdf2Async } from '@noble/hashes/pbkdf2';
import { sha256 } from '@noble/hashes/sha256';
import { utf8ToBytes } from '@noble/hashes/utils';
import { AppError, uuid } from './validation';

const PBKDF2_ITERATIONS = 210000;
const TOKEN_PREFIX = 'outpost-cloud-v1';

export interface CloudIdentity {
  key: Uint8Array;
  keyBase64: string;
  backupId: string;
  readToken: string;
  writeToken: string;
  publicProfileId: string;
  publicProfileSecret: string;
}

const base64url = (bytes: Uint8Array) =>
  Buffer.from(bytes).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
const token = (key: Uint8Array, purpose: string) =>
  base64url(hmac(sha256, key, utf8ToBytes(`${TOKEN_PREFIX}:${purpose}`)));

/** Reconstructs opaque cloud identifiers from a saved client-side encryption key. */
export function cloudIdentityFromKey(key: Uint8Array, accountId: string): CloudIdentity {
  if (key.length !== 32) throw new AppError('CLOUD_KEY', 'The saved cloud key is invalid.');
  const id = uuid(accountId);
  return {
    key,
    keyBase64: Buffer.from(key).toString('base64'),
    backupId: token(key, `backup-id:${id}`),
    readToken: token(key, `backup-read:${id}`),
    writeToken: token(key, `backup-write:${id}`),
    publicProfileId: token(key, `public-profile-id:${id}`).slice(0, 24),
    publicProfileSecret: token(key, `public-profile-owner:${id}`),
  };
}

/** Derives the client-side encryption key and opaque cloud identifiers from a user passphrase. */
export async function deriveCloudIdentity(passphrase: string, accountId: string): Promise<CloudIdentity> {
  const normalized = passphrase.normalize('NFKC');
  if (normalized.length < 12)
    throw new AppError(
      'CLOUD_PASSPHRASE',
      'Use a cloud backup passphrase of at least 12 characters.',
    );
  const id = uuid(accountId);
  const key = await pbkdf2Async(
    sha256,
    normalized,
    utf8ToBytes(`${TOKEN_PREFIX}:key:${id}`),
    { c: PBKDF2_ITERATIONS, dkLen: 32, asyncTick: 2000 },
  );
  return cloudIdentityFromKey(key, id);
}
export function cloudKeyFromBase64(encoded: string): Uint8Array {
  const key = new Uint8Array(Buffer.from(encoded, 'base64'));
  if (key.length !== 32) throw new AppError('CLOUD_KEY', 'The saved cloud key is invalid.');
  return key;
}
