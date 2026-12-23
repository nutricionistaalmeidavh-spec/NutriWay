import { displayDate } from '@/lib/journey';
import { localInstant } from '@/lib/instant';
import { useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { attachmentLimit, parseAttachment } from '../../../../packages/shared/src/attachments';

type Attachment = {
  id: string;
  name: string;
  mime: string;
  size: number;
  sha256: string;
  created_at: string;
};
export function PatientAttachments({
  path,
  write,
  onState,
}: {
  path: string;
  write: boolean;
  onState: (value: 'clean' | 'pending' | 'busy') => void;
}) {
  const [items, setItems] = useState<Attachment[]>([]);
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    onState(busy ? 'busy' : file ? 'pending' : 'clean');
  }, [busy, file, onState]);
  const [message, setMessage] = useState('');
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    let active = true;
    api<{ items: Attachment[] }>(path)
      .then((r) => {
        if (active) setItems(r.items);
      })
      .catch((e) => {
        if (active) setMessage(e.message);
      });
    return () => {
      active = false;
    };
  }, [path, revision]);
  async function upload() {
    if (!file || !write || busy) return;
    setBusy(true);
    setMessage('');
    try {
      if (file.size > attachmentLimit) throw Error('Anexo acima de 1 MiB');
      const bytes = new Uint8Array(await file.arrayBuffer());
      let binary = '';
      for (let i = 0; i < bytes.length; i += 8192) {
        binary += String.fromCharCode(...bytes.subarray(i, i + 8192));
      }
      const value = await parseAttachment({ name: file.name, mime: file.type, data: btoa(binary) });
      await api(path, 'POST', value);
      setFile(null);
      setRevision((n) => n + 1);
      setMessage('Anexo salvo.');
    } catch (e) {
      setMessage(e instanceof Error ? e.message : 'Falha ao salvar');
    } finally {
      setBusy(false);
    }
  }
  async function download(id: string) {
    setBusy(true);
    setMessage('');
    try {
      const result = await api<Attachment & { data: string }>(path + '/' + id);
      const verified = await parseAttachment(result);
      if (verified.sha256 !== result.sha256 || verified.size !== result.size)
        throw Error('Integridade do anexo inválida');
      const bytes = Uint8Array.from(atob(result.data), (c) => c.charCodeAt(0));
      if (window.nutriwayDesktop?.exportDocument) {
        const format =
          result.mime === 'application/pdf' ? 'pdf' : result.mime === 'image/png' ? 'png' : 'jpg';
        await window.nutriwayDesktop.exportDocument(format, bytes);
      } else {
        const url = URL.createObjectURL(new Blob([bytes], { type: 'application/octet-stream' }));
        const link = document.createElement('a');
        link.href = url;
        link.download = result.name;
        link.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      }
    } catch (e) {
      setMessage(e instanceof Error ? e.message : 'Falha ao baixar');
    } finally {
      setBusy(false);
    }
  }
  return (
    <Card className="gap-3">
      <h3 className="font-semibold">Anexos do prontuário</h3>
      <p className="text-sm">
        PDF, JPG e PNG até 1 MiB. Arquivos importados acompanham o backup e a réplica.
      </p>
      {write && (
        <>
          <label className="text-sm">
            Selecionar arquivo
            <Input
              key={revision}
              type="file"
              accept=".pdf,.jpg,.jpeg,.png"
              disabled={busy}
              onChange={(e) => setFile(e.target.files?.[0] ?? null)}
            />
          </label>
          <Button disabled={!file || busy} onClick={() => void upload()}>
            Salvar anexo
          </Button>
        </>
      )}
      {items.length === 0 && <p className="text-sm">Nenhum anexo registrado.</p>}
      {items.map((item) => (
        <div className="flex flex-wrap items-center justify-between gap-2 border-t pt-2" key={item.id}>
          <div className="min-w-0 break-words">
            <p className="font-medium">{item.name}</p>
            <p className="text-xs">
              {Math.ceil(item.size / 1024)} KiB · {displayDate(localInstant(item.created_at))}
            </p>
          </div>
          <Button variant="outline" disabled={busy} onClick={() => void download(item.id)}>
            Baixar anexo
          </Button>
        </div>
      ))}
      {message && <p role="status">{message}</p>}
    </Card>
  );
}
