export type PasswordPolicy = { iterations: 100000 | 600000; pepper?: string };
export const LOCAL_PASSWORD_POLICY: PasswordPolicy = { iterations: 600000 };
const hex = (v: Uint8Array) => Array.from(v, (n) => n.toString(16).padStart(2, '0')).join('');
const enc = new TextEncoder();
const safeEqual = (a: string, b: string) => {
  if (a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
};
function validate(p: PasswordPolicy) {
  if (p.iterations !== 100000 && p.iterations !== 600000) throw new Error('Política inválida');
  if (p.iterations === 100000 && (!p.pepper || p.pepper.length < 32))
    throw new Error('Pepper do Worker obrigatório');
  if (p.iterations === 600000 && p.pepper) throw new Error('Política local inválida');
}
async function derive(password: string, salt: string, p: PasswordPolicy) {
  validate(p);
  let input: Uint8Array<ArrayBuffer> = enc.encode(password);
  if (p.pepper) {
    const h = await crypto.subtle.importKey(
      'raw',
      enc.encode(p.pepper),
      { name: 'HMAC', hash: 'SHA-256' },
      false,
      ['sign'],
    );
    input = new Uint8Array(await crypto.subtle.sign('HMAC', h, input));
  }
  const key = await crypto.subtle.importKey('raw', input, 'PBKDF2', false, ['deriveBits']);
  return hex(
    new Uint8Array(
      await crypto.subtle.deriveBits(
        { name: 'PBKDF2', hash: 'SHA-256', salt: enc.encode(salt), iterations: p.iterations },
        key,
        256,
      ),
    ),
  );
}
export async function hashCredential(password: string, p: PasswordPolicy = LOCAL_PASSWORD_POLICY) {
  validate(p);
  const salt = hex(crypto.getRandomValues(new Uint8Array(32)));
  return 'pbkdf2-sha256$' + p.iterations + '$' + salt + '$' + (await derive(password, salt, p));
}
export async function verifyCredential(
  password: string,
  stored: string | undefined,
  p: PasswordPolicy = LOCAL_PASSWORD_POLICY,
) {
  validate(p);
  const m = stored?.match(/^pbkdf2-sha256\$(100000|600000)\$([a-f0-9]{64})\$([a-f0-9]{64})$/);
  const legacy = p.iterations === 600000 ? stored?.match(/^([a-f0-9]{64}):([a-f0-9]{64})$/) : undefined;
  const valid = Boolean((m && Number(m[1]) === p.iterations) || legacy);
  const salt = valid ? (m?.[2] ?? legacy![1]) : '0'.repeat(64),
    expected = valid ? (m?.[3] ?? legacy![2]) : '0'.repeat(64);
  const derived = await derive(password, salt, p);
  return valid && safeEqual(derived, expected);
}
