export const attachmentLimit = 1048576;
export async function parseAttachment(raw: Record<string, unknown>) {
  const { name, mime, data } = raw;
  if (
    typeof name !== 'string' ||
    !name.trim() ||
    name.length > 160 ||
    /[\\/]/.test(name) ||
    Array.from(name).some((c) => c.charCodeAt(0) < 32 || c.charCodeAt(0) === 127) ||
    name === '.' ||
    name === '..' ||
    typeof data !== 'string' ||
    data.length > 1398104 ||
    !/^[A-Za-z0-9+/]+={0,2}$/.test(data)
  )
    throw Error('Anexo inválido ou acima de 1 MiB');
  let binary: string;
  try {
    binary = atob(data);
  } catch {
    throw Error('Base64 inválido');
  }
  if (!binary.length || binary.length > attachmentLimit || btoa(binary) !== data)
    throw Error('Anexo inválido ou acima de 1 MiB');
  const valid =
    (mime === 'application/pdf' && /\.pdf$/i.test(name) && binary.startsWith('%PDF-')) ||
    (mime === 'image/jpeg' &&
      /\.jpe?g$/i.test(name) &&
      binary.startsWith('\xff\xd8\xff') &&
      binary.endsWith('\xff\xd9')) ||
    (mime === 'image/png' && /\.png$/i.test(name) && binary.startsWith('\x89PNG\r\n\x1a\n'));
  if (!valid) throw Error('Formato de anexo inválido');
  const bytes = Uint8Array.from(binary, (v) => v.charCodeAt(0));
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  const sha256 = Array.from(new Uint8Array(digest), (v) => v.toString(16).padStart(2, '0')).join('');
  return { name, mime: String(mime), data, size: bytes.length, sha256 };
}
