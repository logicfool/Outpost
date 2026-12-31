import Constants from 'expo-constants';
import * as SecureStore from 'expo-secure-store';
import {
  AESEncryptionKey,
  AESSealedData,
  aesDecryptAsync,
  aesEncryptAsync,
} from 'expo-crypto';
import { Platform } from 'react-native';
import { cloudKeyFromBase64, type CloudIdentity } from '../core/cloudCrypto';
import type { PublicProfilePrivacy } from '../core/publicProfile';
import { AppError } from '../core/validation';

export interface CloudBackupEnvelope {
  id: string;
  revision?: string;
  updatedAt?: number;
  payload?: string;
}
const secureOptions: SecureStore.SecureStoreOptions = {
  keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
};
const keyName = (accountId: string) => `outpost.cloudkey.${accountId}`;

export function cloudEndpoint(): string | undefined {
  const value = Constants.expoConfig?.extra?.cloudUrl;
  return typeof value === 'string' && /^https:\/\//.test(value) ? value.replace(/\/+$/g, '') : undefined;
}
export function cloudFeatureEnabled(): boolean {
  return Constants.expoConfig?.extra?.cloudEnabled === true;
}
export function cloudAvailable(): boolean {
  return cloudFeatureEnabled() && ['ios', 'android'].includes(Platform.OS) && !!cloudEndpoint();
}
export async function savedCloudKey(accountId: string): Promise<Uint8Array | undefined> {
  const encoded = await SecureStore.getItemAsync(keyName(accountId), secureOptions).catch(() => null);
  return encoded ? cloudKeyFromBase64(encoded) : undefined;
}
export async function saveCloudKey(accountId: string, identity: CloudIdentity): Promise<void> {
  await SecureStore.setItemAsync(keyName(accountId), identity.keyBase64, secureOptions);
}
export async function removeCloudKey(accountId: string): Promise<void> {
  await SecureStore.deleteItemAsync(keyName(accountId), secureOptions).catch(() => {});
}
async function request<T>(
  path: string,
  options: { method?: string; token?: string; body?: unknown } = {},
): Promise<T> {
  const endpoint = cloudEndpoint();
  if (!endpoint)
    throw new AppError(
      'CLOUD_UNCONFIGURED',
      'Cloud sync is not configured in this build yet.',
    );
  const controller = new AbortController(),
    timeout = setTimeout(() => controller.abort(), 20000);
  let response: Response;
  try {
    response = await fetch(endpoint + path, {
      method: options.method ?? 'GET',
      signal: controller.signal,
      headers: {
        ...(options.token ? { authorization: `Bearer ${options.token}` } : {}),
        ...(options.body !== undefined ? { 'content-type': 'application/json' } : {}),
      },
      ...(options.body !== undefined ? { body: JSON.stringify(options.body) } : {}),
    });
  } catch (error) {
    if ((error as Error).name === 'AbortError')
      throw new AppError('CLOUD_TIMEOUT', 'The cloud service did not respond in time.');
    throw error;
  } finally {
    clearTimeout(timeout);
  }
  let data: any = null;
  try {
    data = await response.json();
  } catch {}
  if (!response.ok)
    throw new AppError(
      data?.error?.code ?? `HTTP_${response.status}`,
      data?.error?.message ?? 'The cloud service could not complete the request.',
    );
  return data as T;
}
async function encryptJson(value: unknown, key: Uint8Array): Promise<string> {
  const encryptionKey = await AESEncryptionKey.import(key);
  const plaintext = new TextEncoder().encode(JSON.stringify(value));
  const sealed = await aesEncryptAsync(plaintext, encryptionKey, { nonce: { length: 12 } });
  return sealed.combined('base64');
}
async function decryptJson<T>(payload: string, key: Uint8Array): Promise<T> {
  const encryptionKey = await AESEncryptionKey.import(key);
  const sealed = AESSealedData.fromCombined(payload);
  const plaintext = await aesDecryptAsync(sealed, encryptionKey, { output: 'bytes' });
  return JSON.parse(new TextDecoder().decode(plaintext)) as T;
}
export async function encryptCloudBackup(value: unknown, key: Uint8Array): Promise<string> {
  return encryptJson(value, key);
}
export async function decryptCloudBackup<T>(payload: string, key: Uint8Array): Promise<T> {
  return decryptJson<T>(payload, key);
}

export interface StoredPublicProfile {
  privacy: PublicProfilePrivacy;
  published: boolean;
}
const profileKey = (accountId: string) => `outpost.publicprofile.${accountId}`;
export async function loadPublicProfile(accountId: string): Promise<StoredPublicProfile | undefined> {
  const raw = await SecureStore.getItemAsync(profileKey(accountId), secureOptions).catch(() => null);
  if (!raw) return undefined;
  try {
    const parsed = JSON.parse(raw);
    if (parsed?.privacy && typeof parsed.privacy === 'object')
      return { privacy: parsed.privacy, published: parsed.published === true };
  } catch {}
  return undefined;
}
export async function savePublicProfile(accountId: string, profile: StoredPublicProfile): Promise<void> {
  await SecureStore.setItemAsync(profileKey(accountId), JSON.stringify(profile), secureOptions);
}
export async function removeStoredPublicProfile(accountId: string): Promise<void> {
  await SecureStore.deleteItemAsync(profileKey(accountId), secureOptions).catch(() => {});
}

export async function readPublicProfile(id: string): Promise<unknown | undefined> {
  try {
    const result = await request<{ data: unknown }>(`/v1/public-profiles/${id}`);
    return result.data;
  } catch (error) {
    if ((error as AppError).code === 'NOT_FOUND') return undefined;
    throw error;
  }
}

export async function createPublicProfile(
  secret: string,
  data: unknown,
  id?: string,
): Promise<{ id: string; url: string }> {
  const result = await request<{ id: string; path: string }>('/v1/public-profiles', {
    method: 'POST',
    body: { secret, data, ...(id ? { id } : {}) },
  });
  return { id: result.id, url: `${cloudEndpoint()}${result.path}` };
}
export async function updatePublicProfile(
  id: string,
  secret: string,
  data: unknown,
): Promise<void> {
  await request(`/v1/public-profiles/${id}`, { method: 'PUT', token: secret, body: { data } });
}
export async function deletePublicProfile(id: string, secret: string): Promise<void> {
  try {
    await request(`/v1/public-profiles/${id}`, { method: 'DELETE', token: secret });
  } catch (error) {
    if ((error as AppError).code !== 'NOT_FOUND') throw error;
  }
}

export async function downloadCloudBackup(
  identity: CloudIdentity,
): Promise<CloudBackupEnvelope | undefined> {
  try {
    return await request<CloudBackupEnvelope>(`/v1/backups/${identity.backupId}`, {
      token: identity.readToken,
    });
  } catch (error) {
    if ((error as AppError).code === 'NOT_FOUND') return undefined;
    throw error;
  }
}
export async function uploadCloudBackup(
  identity: CloudIdentity,
  encryptedPayload: string,
  baseRevision?: string,
  options: { recreate?: boolean } = {},
): Promise<CloudBackupEnvelope> {
  return request<CloudBackupEnvelope>(`/v1/backups/${identity.backupId}`, {
    method: 'PUT',
    token: identity.writeToken,
    body: {
      format: 'outpost-cloud-backup',
      version: 1,
      readToken: identity.readToken,
      payload: encryptedPayload,
      ...(baseRevision ? { baseRevision } : {}),
      ...(options.recreate ? { recreate: true } : {}),
    },
  });
}
export async function deleteCloudBackup(identity: CloudIdentity): Promise<void> {
  try {
    await request(`/v1/backups/${identity.backupId}`, {
      method: 'DELETE',
      token: identity.writeToken,
    });
  } catch (error) {
    if ((error as AppError).code !== 'NOT_FOUND') throw error;
  }
}
