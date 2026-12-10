import { useState } from 'react';
import { SyncSettings } from './SyncSettings';
import { Card, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
export function Settings() {
  const [pass, setPass] = useState(''),
    [busy, setBusy] = useState(false),
    [notice, setNotice] = useState(''),
    [error, setError] = useState('');
  const desktop = window.nutriwayDesktop;
  async function run(mode: 'backup' | 'restore') {
    if (!desktop?.clinicalBackup) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      if (await desktop.clinicalBackup(mode, pass))
        setNotice(
          mode === 'backup' ? 'Backup integral cifrado salvo.' : 'Backup restaurado. Entre novamente.',
        );
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Falha');
    } finally {
      setPass('');
      setBusy(false);
    }
  }
  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-2xl font-bold">Configurações</h1>
      <Card className="gap-3">
        <CardTitle>Backup clínico integral</CardTitle>
        {desktop?.clinicalBackup ? (
          <>
            <p className="text-sm">
              Proprietário local: faça backup de todos os consultórios desta instalação. O arquivo é cifrado;
              guarde a senha separadamente. Restauração substitui o banco e conserva a cópia anterior local,
              que deve permanecer protegida.
            </p>
            <label className="text-sm font-medium">
              Senha do backup (12+ caracteres)
              <Input
                type="password"
                value={pass}
                onChange={(e) => setPass(e.target.value)}
                autoComplete="new-password"
              />
            </label>
            <div className="flex flex-wrap gap-2">
              <Button disabled={busy || pass.length < 12} onClick={() => void run('backup')}>
                Criar backup clínico
              </Button>
              <Button
                variant="outline"
                disabled={busy || pass.length < 12}
                onClick={() => void run('restore')}
              >
                Restaurar backup clínico
              </Button>
            </div>
            {notice && <p role="status">{notice}</p>}
            {error && <p role="alert">{error}</p>}
          </>
        ) : (
          <p>
            Backup do servidor é administrado pelo responsável pela implantação. Este botão está disponível
            apenas no desktop local.
          </p>
        )}
      </Card>
      {desktop?.syncRequest && <SyncSettings />}
    </div>
  );
}
