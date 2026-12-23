import { preference, setDark } from '@/lib/appearance';
import { api } from '@/lib/api';
import { useEffect, useState } from 'react';
import { SyncSettings } from './SyncSettings';
import { PageTitle } from '@/components/ui/tone-icon';
import { Card, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
export function Settings() {
  const [pass, setPass] = useState(''),
    [busy, setBusy] = useState(false),
    [notice, setNotice] = useState(''),
    [error, setError] = useState('');
  const desktop = window.nutriwayDesktop;
  const [enabled, setEnabled] = useState(false);
  const [sessionNotice, setSessionNotice] = useState('');
  useEffect(() => {
    if (!desktop?.clinicalBackup) return;
    let live = true;
    const refresh = () =>
      void desktop
        .clinicalBackup?.('status', '')
        .then((v) => {
          if (live) setEnabled(v);
        })
        .catch(() => {});
    refresh();
    const timer = setInterval(refresh, 15000);
    return () => {
      live = false;
      clearInterval(timer);
    };
  }, [desktop]);
  async function run(mode: 'backup' | 'restore' | 'schedule' | 'stop') {
    if (!desktop?.clinicalBackup) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      if (await desktop.clinicalBackup(mode, mode === 'stop' ? '' : pass)) {
        if (mode === 'schedule' || mode === 'stop') {
          setEnabled(mode === 'schedule');
          setNotice(
            mode === 'schedule'
              ? 'Primeira cópia salva. Backup horário ativo.'
              : 'Backup automático desativado.',
          );
          return;
        }
        setNotice(
          mode === 'backup' ? 'Backup integral cifrado salvo.' : 'Backup restaurado. Entre novamente.',
        );
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Falha');
    } finally {
      setPass('');
      setBusy(false);
    }
  }
  return (
    <div className="flex flex-col gap-4">
      <PageTitle area="/config">Configurações</PageTitle>
      <Card className="gap-3">
        <CardTitle>Status do consultório</CardTitle>
        <dl className="nw-status-list">
          <div>
            <dt>Acesso</dt>
            <dd>
              {document.documentElement.hasAttribute('data-artisys')
                ? 'Licença ArtiSys ativa'
                : desktop
                  ? 'Desktop local'
                  : 'Servidor web'}
            </dd>
          </div>
          <div>
            <dt>Backup</dt>
            <dd>
              {desktop?.clinicalBackup
                ? enabled
                  ? 'Horário nesta sessão'
                  : 'Manual'
                : 'Gerenciado pelo servidor'}
            </dd>
          </div>
          <div>
            <dt>Sincronização</dt>
            <dd>
              {desktop?.syncRequest ? (
                <button
                  type="button"
                  onClick={() => document.getElementById('nw-sync')?.scrollIntoView()}
                  className="underline"
                >
                  Ver conexão e pendências
                </button>
              ) : (
                'Acesso direto ao servidor'
              )}
            </dd>
          </div>
        </dl>
      </Card>
      <Card>
        <CardTitle>Aparência</CardTitle>
        <label className="flex items-center gap-2.5">
          <input
            type="checkbox"
            defaultChecked={preference('dark')}
            onChange={(e) => setDark(e.target.checked)}
          />
          Usar tema escuro neste dispositivo
        </label>
      </Card>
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
            <p className="text-sm">
              O backup automático cria uma cópia agora e outra a cada hora enquanto a sessão estiver aberta. A
              senha fica na memória da sessão. As cópias antigas permanecem na pasta escolhida. Monitore o
              espaço livre.
            </p>
            <Button
              variant="outline"
              disabled={busy || (!enabled && pass.length < 12)}
              onClick={() => void run(enabled ? 'stop' : 'schedule')}
            >
              {enabled ? 'Desativar backup horário' : 'Ativar backup horário nesta sessão'}
            </Button>
            {notice && (
              <p role="status" data-tone="success">
                {notice}
              </p>
            )}
            {error && <p role="alert">{error}</p>}
          </>
        ) : (
          <p>
            Backup do servidor é administrado pelo responsável pela implantação. A criação de cópias pela
            interface está disponível apenas no desktop local.
          </p>
        )}
      </Card>
      {!document.documentElement.hasAttribute('data-artisys') && (
        <Card className="gap-3">
          <CardTitle>Sessões da conta</CardTitle>
          <p className="text-sm">
            Encerra as outras sessões da sua conta neste banco. Esta sessão permanece aberta.
          </p>
          <Button
            variant="outline"
            onClick={() => {
              if (window.confirm('Encerrar as outras sessões desta conta?'))
                void api('/logout-others', 'POST', {})
                  .then(() => setSessionNotice('Outras sessões encerradas.'))
                  .catch(() => setSessionNotice('Não foi possível encerrar as sessões. Confira seu acesso.'));
            }}
          >
            Encerrar outras sessões
          </Button>
          <p role="status">{sessionNotice}</p>
        </Card>
      )}
      {desktop?.syncRequest && (
        <div id="nw-sync">
          <SyncSettings />
        </div>
      )}
    </div>
  );
}
