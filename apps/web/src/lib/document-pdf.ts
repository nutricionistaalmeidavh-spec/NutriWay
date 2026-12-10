import { taggedDocumentPdf } from '../../../../packages/shared/src/tagged-pdf';
import type { DocumentData } from '../../../../packages/shared/src/documents';
export async function brandedPdf(doc: DocumentData) {
  if (!doc.logo) return taggedDocumentPdf(doc);
  const logo = await new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(Error('Logotipo inválido'));
    img.src = doc.logo!;
  });
  const canvas = document.createElement('canvas');
  canvas.width = logo.naturalWidth;
  canvas.height = logo.naturalHeight;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw Error('Canvas indisponível');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(logo, 0, 0);
  const jpeg = Uint8Array.from(atob(canvas.toDataURL('image/jpeg', 0.92).split(',')[1]), (c) =>
    c.charCodeAt(0),
  );
  return taggedDocumentPdf(doc, { width: canvas.width, height: canvas.height, jpeg });
}
