/** Número no formato do wa.me. Sem DDI, considera Brasil; formato desconhecido fica vazio e o WhatsApp pede o contato. */
export function whatsappNumber(phone: string | null | undefined) {
  const text = phone?.trim() ?? '';
  const digits = text.replace(/\D/g, '').replace(/^0+/, '');
  if (text.startsWith('+')) return digits.length >= 8 && digits.length <= 15 ? digits : '';
  if (digits.length === 10 || digits.length === 11) return '55' + digits;
  return digits.startsWith('55') && (digits.length === 12 || digits.length === 13) ? digits : '';
}

export function portalMessage(patient: string, portal: string, code: string) {
  const name = patient.trim().split(/\s+/)[0];
  return [
    (name ? 'Olá, ' + name + '!' : 'Olá!') + ' Seu plano alimentar está no portal NutriWay.',
    '',
    '1. Abra: ' + portal,
    '2. Cole este código de acesso:',
    code,
    '',
    'O código vale por 30 dias e é só seu. Não compartilhe.',
  ].join('\n');
}

export const whatsappLink = (phone: string | null | undefined, message: string) =>
  'https://wa.me/' + whatsappNumber(phone) + '?text=' + encodeURIComponent(message);
