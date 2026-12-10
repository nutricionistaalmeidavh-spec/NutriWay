/** Optional self-hosted delivery. No paid service or third-party runtime dependency. */
export function resetMailer(url?: string, token?: string) {
  if (!url || !token || token.length < 32) return undefined;
  const endpoint = new URL(url);
  if (endpoint.protocol !== 'https:' || endpoint.username || endpoint.password || endpoint.hash)
    throw new Error('Configure HTTPS para o relay');
  return async (recipient: string, code: string) => {
    const r = await fetch(endpoint, {
      method: 'POST',
      headers: { authorization: 'Bearer ' + token, 'content-type': 'application/json' },
      body: JSON.stringify({ recipient, code }),
      redirect: 'error',
      signal: AbortSignal.timeout(8000),
    });
    if (!r.ok) throw new Error('Relay de e-mail indisponível');
  };
}

/** Native Cloudflare Email Service, optional; core and local recovery never depend on it. */
export type EmailBinding = {
  send(message: { from: string; to: string; subject: string; text: string }): Promise<unknown>;
};
export function nativeResetMailer(binding?: EmailBinding, from?: string) {
  if (!binding || !from || !/^\S+@\S+\.\S+$/.test(from)) return undefined;
  return async (recipient: string, code: string) => {
    if (!/^[a-f0-9]{64}$/.test(code)) throw Error('Código inválido');
    await binding.send({
      from,
      to: recipient,
      subject: 'NutriWay — recuperação de acesso',
      text:
        'Seu código de recuperação NutriWay é: ' +
        code +
        '\n\nVálido por 15 minutos. Se você não solicitou a recuperação, ignore este e-mail.',
    });
  };
}
