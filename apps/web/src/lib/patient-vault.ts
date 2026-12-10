const storageKey = 'nutriway.patient.vault.v1';
const enc = new TextEncoder(),
  dec = new TextDecoder();
type Envelope = { v: 1; salt: string; iv: string; ciphertext: string };
const b64 = (a: Uint8Array) => {
  let s = '';
  for (let i = 0; i < a.length; i += 8192) s += String.fromCharCode(...a.subarray(i, i + 8192));
  return btoa(s);
};
const bytes = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
async function derive(passphrase: string, salt: Uint8Array<ArrayBuffer>) {
  if (passphrase.length < 12) throw Error('Use pelo menos 12 caracteres.');
  const k = await crypto.subtle.importKey('raw', enc.encode(passphrase), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', hash: 'SHA-256', salt, iterations: 600000 },
    k,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}
export type VaultKey = { key: CryptoKey; salt: Uint8Array<ArrayBuffer> };
export function hasVault() {
  return localStorage.getItem(storageKey) !== null;
}
export function removeVault() {
  localStorage.removeItem(storageKey);
}
export async function newVault(passphrase: string): Promise<VaultKey> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  return { salt, key: await derive(passphrase, salt) };
}
export async function saveVault(v: VaultKey, data: unknown) {
  const plain = enc.encode(JSON.stringify(data));
  if (plain.length > 2000000) throw Error('Cofre cheio. Sincronize e remova registros antigos.');
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const cipher = new Uint8Array(
    await crypto.subtle.encrypt(
      { name: 'AES-GCM', iv, additionalData: enc.encode(storageKey) },
      v.key,
      plain,
    ),
  );
  const e: Envelope = { v: 1, salt: b64(v.salt), iv: b64(iv), ciphertext: b64(cipher) };
  localStorage.setItem(storageKey, JSON.stringify(e));
}
export async function openVault<T>(passphrase: string) {
  const raw = localStorage.getItem(storageKey);
  if (!raw) throw Error('Nenhum cofre neste dispositivo.');
  const e = JSON.parse(raw) as Envelope;
  if (e.v !== 1) throw Error('Versão de cofre incompatível.');
  const salt = bytes(e.salt);
  const key = await derive(passphrase, salt);
  const plain = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: bytes(e.iv), additionalData: enc.encode(storageKey) },
    key,
    bytes(e.ciphertext),
  );
  return { vault: { salt, key }, data: JSON.parse(dec.decode(plain)) as T };
}
export async function fingerprint(code: string) {
  return b64(new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode(code))));
}
