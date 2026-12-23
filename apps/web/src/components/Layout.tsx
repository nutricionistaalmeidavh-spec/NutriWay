import { Suspense, useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation, useBlocker, Link } from 'react-router-dom';
import {
  BookOpen,
  Menu,
  Search,
  CircleHelp,
  X,
  CalendarRange,
  ClipboardList,
  FileText,
  CalendarDays,
  House,
  Settings,
  Users,
  Utensils,
  PanelLeftClose,
  PanelLeftOpen,
  type LucideIcon,
  PlayCircle,
} from 'lucide-react';
import { preference, remember } from '@/lib/appearance';
import { mayLeave, forgetFilters } from '@/lib/journey';
import { ClinicalDialog } from '@/components/ui/clinical-surfaces';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import { api, ApiError, type Workspace } from '@/lib/api';
import { preferredWorkspace, rememberWorkspace, WORKSPACES_CHANGED } from '@/lib/workspace-preference';

const itens: { to: string; label: string; icon: LucideIcon }[] = [
  { to: '/', label: 'Hoje', icon: House },
  { to: '/agenda', label: 'Agenda', icon: CalendarDays },
  { to: '/clinica', label: 'Pacientes e consultas', icon: Users },
  { to: '/dietas', label: 'Planos', icon: Utensils },
  { to: '/alimentos', label: 'Alimentos e receitas', icon: BookOpen },
  { to: '/planejamento', label: 'Planejamento', icon: CalendarRange },
  { to: '/apoio', label: 'Apoio clínico', icon: ClipboardList },
  { to: '/documentos', label: 'Documentos', icon: FileText },
  { to: '/config', label: 'Configurações', icon: Settings },
  { to: '/demo', label: 'Demonstração', icon: PlayCircle },
];

const guidance: Record<string, string> = {
  '/': 'Abra o próximo atendimento ou escolha um horário na agenda. Os indicadores levam às listas filtradas. Use Ctrl K para localizar pacientes.',
  '/clinica':
    'Cadastre ou escolha um paciente. Durante uma consulta, use Ver prontuário para ler o histórico. Registre as medidas antes de concluir.',
  '/agenda':
    'Escolha o período e a data. Abra o nome do paciente para atender ou use Reagendar consulta para trocar o horário.',
  '/dietas':
    'Confira o paciente antes de montar o plano. Use as setas para reordenar itens, salve o rascunho e revise as restrições antes de publicar.',
  '/alimentos':
    'Pesquise por nome ou grupo. Confira a origem e a unidade do alimento. Para receitas, indique o rendimento após o preparo.',
  '/planejamento':
    'Escolha o paciente, compare versões no laboratório e revise as propostas de custo. No portal, libere apenas a versão publicada.',
  '/apoio':
    'Confira as informações do paciente, registre os objetivos e salve o acompanhamento antes de trocar de paciente.',
  '/documentos':
    'Selecione o paciente e o tipo de documento, informe sua identificação e confira a prévia antes de exportar.',
  '/config':
    'Confira o modo de acesso, a origem dos dados e o backup. Antes de restaurar uma cópia, preserve os registros mais recentes.',
};
function Loading({ list }: { list: boolean }) {
  return (
    <div className="nw-placeholder" role="status">
      <span className="sr-only">Carregando…</span>
      <div aria-hidden="true" className={list ? 'nw-list-loading' : 'nw-form-loading'}>
        {[1, 2, 3, 4].map((i) => (
          <span key={i} />
        ))}
      </div>
    </div>
  );
}
export function Layout() {
  const [collapsed, setCollapsed] = useState(() => preference('collapsed'));
  const [trail, setTrail] = useState('');
  const [menu, setMenu] = useState(false);
  const [search, setSearch] = useState(false);
  const [tips, setTips] = useState(false);
  const [help, setHelp] = useState(false);
  useBlocker(() => !mayLeave());
  useEffect(() => {
    const key = (event: KeyboardEvent) => {
      if (
        (event.ctrlKey || event.metaKey) &&
        event.key.toLowerCase() === 'k' &&
        !document.querySelector('dialog[open]')
      ) {
        event.preventDefault();
        setSearch(true);
      }
      if (event.key === 'Escape') setMenu(false);
    };
    window.addEventListener('keydown', key);
    const guide = () => setHelp(true);
    window.addEventListener('nw-guide', guide);
    return () => {
      window.removeEventListener('keydown', key);
      window.removeEventListener('nw-guide', guide);
    };
  }, []);
  const location = useLocation();
  const [spaces, setSpaces] = useState<Workspace[]>([]);
  const [active, setActive] = useState('');
  const [signedOut, setSignedOut] = useState(false);
  const [switchRevision, setSwitchRevision] = useState(0);
  useEffect(() => {
    let live = true;
    let sequence = 0;
    const load = async () => {
      const current = ++sequence;
      try {
        const { items } = await api<{ items: Workspace[] }>('/workspaces');
        if (!live || current !== sequence) return;
        setSpaces(items);
        setSignedOut(!items.length);
        const id = preferredWorkspace(items)?.id ?? '';
        rememberWorkspace(id);
        setActive(id);
      } catch (error) {
        if (live && current === sequence) {
          setSignedOut(error instanceof ApiError && [401, 404].includes(error.status));
          forgetFilters();
          setSpaces([]);
          setActive('');
        }
      }
    };
    void load();
    const refresh = () => void load();
    window.addEventListener(WORKSPACES_CHANGED, refresh);
    return () => {
      live = false;
      window.removeEventListener(WORKSPACES_CHANGED, refresh);
    };
  }, [location.pathname]);
  const [sync, setSync] = useState('Consultando sincronização…');
  useEffect(() => {
    const desktop = window.nutriwayDesktop;
    if (!desktop?.syncRequest) return;
    let live = true;
    const refresh = async () => {
      try {
        const status = (await desktop.syncRequest?.('autoStatus')) as {
          message: string;
          state: string;
          lastSync?: string;
          workspace?: string;
        };
        if (live)
          setSync(
            status.workspace && status.workspace !== active
              ? 'Sincronização automática em outro consultório'
              : status.state === 'active' && status.lastSync
                ? 'Última sincronização automática às ' +
                  new Date(status.lastSync).toLocaleTimeString('pt-BR')
                : status.message,
          );
      } catch {
        if (live) setSync('Status de sincronização indisponível');
      }
    };
    void refresh();
    const timer = setInterval(refresh, 10000);
    return () => {
      live = false;
      clearInterval(timer);
    };
  }, [active]);
  const [online, setOnline] = useState(navigator.onLine);
  useEffect(() => {
    const update = () => setOnline(navigator.onLine);
    window.addEventListener('online', update);
    window.addEventListener('offline', update);
    return () => {
      window.removeEventListener('online', update);
      window.removeEventListener('offline', update);
    };
  }, []);
  // Sem conta, só a tela de acesso: o menu volta assim que o consultório carrega.
  const access = signedOut && ['/', '/clinica', '/agenda'].includes(location.pathname);
  const page = itens.find((i) => i.to === location.pathname)?.label ?? 'Demonstração';
  return (
    <div className="flex min-h-screen flex-col md:flex-row">
      {!access && (
        <div className="nw-mobile-bar">
          <strong>
            Nutri<span className="text-primary">Way</span>
          </strong>
          <div className="flex items-center gap-1">
            <Button size="icon" variant="ghost" aria-label="Buscar" onClick={() => setSearch(true)}>
              <Search size={20} aria-hidden="true" />
            </Button>
            <Button size="icon" variant="ghost" aria-label="Ajuda" onClick={() => setTips(true)}>
              <CircleHelp size={20} aria-hidden="true" />
            </Button>
            <Button
              size="sm"
              aria-controls="nw-main-nav"
              aria-expanded={menu}
              variant="outline"
              onClick={() => setMenu((v) => !v)}
            >
              {menu ? <X size={18} /> : <Menu size={18} />} Menu
            </Button>
          </div>
        </div>
      )}
      {!access && (
        <nav
          id="nw-main-nav"
          data-open={menu}
          aria-label="Menu principal"
          className={cn(
            'nw-nav flex min-w-0 shrink-0 items-center gap-1 overflow-x-auto border-b border-sidebar-border bg-sidebar px-3 py-2.5 md:sticky md:top-0 md:h-dvh md:flex-col md:items-stretch md:overflow-y-auto md:border-r md:border-b-0 md:px-3 md:py-6',
            collapsed ? 'md:w-[76px]' : 'md:w-[256px]',
          )}
        >
          <div
            className={cn(
              'flex items-center justify-between gap-2 md:px-2 md:pb-4',
              collapsed && 'md:flex-col',
            )}
          >
            <Brand compact={collapsed} />
            <button
              type="button"
              onClick={() => {
                remember('collapsed', !collapsed);
                setCollapsed(!collapsed);
              }}
              aria-expanded={!collapsed}
              aria-label={collapsed ? 'Expandir menu' : 'Recolher menu'}
              className="hidden size-10 items-center justify-center rounded-xl text-muted-foreground hover:bg-accent md:flex"
            >
              {collapsed ? <PanelLeftOpen size={20} /> : <PanelLeftClose size={20} />}
            </button>
          </div>
          {spaces.length === 1 && (
            <p className="nw-nav-space">
              {spaces[0].nome} ·{' '}
              {{ owner: 'Proprietário', professional: 'Profissional' }[spaces[0].papel as string] ??
                'Somente leitura'}
            </p>
          )}
          {itens.map(({ to, label, icon: Icon }, index) => (
            <div key={to} className="contents">
              {[0, 3, 6, 8].includes(index) && !collapsed && (
                <p className="mt-3 hidden px-3.5 pb-0.5 text-xs font-semibold text-muted-foreground md:block">
                  {
                    (
                      { 0: 'Atendimento', 3: 'Nutrição', 6: 'Clínica', 8: 'Administração' } as Record<
                        number,
                        string
                      >
                    )[index]
                  }
                </p>
              )}
              <NavLink
                key={to}
                onClick={() => setMenu(false)}
                to={to}
                end
                aria-label={label}
                title={label}
                className={({ isActive }) =>
                  cn(
                    'group flex items-center gap-3 whitespace-nowrap rounded-xl px-3 py-2.5 text-body text-muted-foreground transition-colors hover:bg-accent md:px-3.5 md:py-3',
                    isActive && 'bg-primary font-semibold text-primary-foreground hover:bg-primary',
                  )
                }
              >
                {() => (
                  <>
                    <Icon className="size-5" aria-hidden="true" />
                    <span className={cn('inline', collapsed && 'md:hidden')}>{label}</span>
                  </>
                )}
              </NavLink>
            </div>
          ))}
        </nav>
      )}
      <main
        className={cn(
          'flex min-w-0 flex-1 flex-col gap-4 p-4 md:gap-[22px] md:px-8 md:py-6',
          access && 'justify-center gap-6 py-10',
        )}
      >
        {access && (
          <div className="flex justify-center">
            <Brand />
          </div>
        )}
        {!access && (
          <div
            className={cn(
              'nw-topbar flex flex-wrap items-center justify-between gap-x-3 gap-y-2',
              spaces.length < 2 && 'max-md:hidden',
            )}
          >
            <nav aria-label="Caminho de navegação" className="nw-breadcrumb max-md:hidden">
              <Link to="/" aria-label="NutriWay · Voltar ao painel">
                NutriWay
              </Link>
              <span aria-hidden="true">/</span>
              {trail ? (
                <>
                  <Link to={location.pathname} aria-label={page + ' · Voltar à lista'}>
                    {page}
                  </Link>
                  <span aria-hidden="true">/</span>
                </>
              ) : null}
              <span aria-current="page">{trail || page}</span>
            </nav>
            <div className="ml-auto flex items-center gap-1 max-md:hidden">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setSearch(true)}
                aria-keyshortcuts="Control+k Meta+k"
              >
                <Search size={16} /> Buscar <kbd className="hidden lg:inline">Ctrl K</kbd>
              </Button>
              <Button size="sm" variant="ghost" onClick={() => setTips(true)}>
                <CircleHelp size={17} aria-hidden="true" /> Ajuda
              </Button>
            </div>
            {spaces.length > 0 && (
              <label
                className={cn(
                  'flex min-w-0 max-w-full items-center gap-2 text-sm font-semibold max-md:w-full',
                  spaces.length < 2 && 'max-md:hidden',
                )}
              >
                <span className="shrink-0 whitespace-nowrap text-caption text-muted-foreground">
                  Consultório
                </span>
                <select
                  aria-label="Consultório global"
                  className="nw-field min-w-0 py-1.5 text-sm max-md:flex-1"
                  value={active}
                  onChange={(e) => {
                    const id = e.target.value;
                    if (id === active || !spaces.some((s) => s.id === id)) return;
                    if (!mayLeave('Trocar consultório? Alterações não salvas nesta tela serão descartadas.'))
                      return;
                    forgetFilters();
                    rememberWorkspace(id);
                    setActive(id);
                    setSwitchRevision((v) => v + 1);
                  }}
                >
                  {spaces.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.nome} ·{' '}
                      {s.papel === 'owner'
                        ? 'Proprietário'
                        : s.papel === 'professional'
                          ? 'Profissional'
                          : 'Somente leitura'}
                    </option>
                  ))}
                </select>
              </label>
            )}
          </div>
        )}
        {tips && (
          <ClinicalDialog title={'Ajuda · ' + page} onClose={() => setTips(false)}>
            <p>
              {guidance[location.pathname] ??
                'Explore o fluxo com dados fictícios. Volte a Hoje para usar o consultório ativo.'}
            </p>
            <p className="text-sm text-muted-foreground">
              Use Tab e Shift + Tab para navegar, Enter para abrir e Esc para fechar uma janela.
            </p>
            <Button
              variant="outline"
              onClick={() => {
                setTips(false);
                setHelp(true);
              }}
            >
              Ver primeiros passos
            </Button>
          </ClinicalDialog>
        )}
        {search && <QuickFind key={active} workspace={active} close={() => setSearch(false)} />}
        {help && <Tour close={() => setHelp(false)} workspace={active} />}
        <div role="status" className="nw-env" data-center={access}>
          <strong>
            {location.pathname.startsWith('/demo')
              ? 'Demonstração · dados fictícios'
              : document.documentElement.hasAttribute('data-artisys')
                ? 'Licença ativa · homologação clínica · use dados fictícios'
                : 'Homologação clínica · use dados fictícios'}
          </strong>
          <span>
            <span className="nw-dot" data-off={!online} aria-hidden="true" />
            <span className="max-md:hidden">
              {window.nutriwayDesktop ? 'Desktop local' : 'Web'} ·{' '}
              {online ? 'Rede disponível' : 'Sem conexão'}
            </span>
            <span className="md:hidden">{online ? 'Conectado' : 'Sem conexão'}</span>
            {window.nutriwayDesktop?.syncRequest ? ' · ' + sync : ''}
          </span>
        </div>
        <Suspense
          fallback={
            <Loading list={['/agenda', '/clinica', '/dietas', '/alimentos'].includes(location.pathname)} />
          }
        >
          <Outlet context={setTrail} key={switchRevision + location.key} />
        </Suspense>
        {access && (
          <div className="flex flex-wrap justify-center gap-1">
            <Button size="sm" variant="ghost" onClick={() => setTips(true)}>
              Ajuda
            </Button>
            <Button asChild size="sm" variant="ghost">
              <Link to="/demo">Demonstração</Link>
            </Button>
            <Button asChild size="sm" variant="ghost">
              <Link to="/config">Configurações</Link>
            </Button>
          </div>
        )}
      </main>
    </div>
  );
}

function Brand({ compact = false }: { compact?: boolean }) {
  return (
    <div className="flex items-center gap-2.5 text-[21px] font-extrabold tracking-tight">
      <svg width="30" height="30" viewBox="0 0 32 32" aria-hidden="true">
        <path d="M16 29c0-9 4-17 13-22-1 11-6 19-13 22z" fill="#4CAF6E" />
        <path d="M16 29C16 21 12 14 4 10c0 10 5 17 12 19z" fill="#2F7D4F" />
      </svg>
      <span className={compact ? 'md:hidden' : undefined}>
        Nutri<span className="text-primary">Way</span>
      </span>
    </div>
  );
}
function QuickFind({ workspace, close }: { workspace: string; close: () => void }) {
  const [query, setQuery] = useState('');
  const [hits, setHits] = useState<{ id: string; nome: string; data_nascimento?: string }[]>([]);
  const [notice, setNotice] = useState('');
  const term = query.trim();
  useEffect(() => {
    if (!workspace || term.length < 2) return;
    let live = true;
    const timer = setTimeout(
      () =>
        void api<{ items: typeof hits }>(
          '/w/' + workspace + '/patients?offset=0&q=' + encodeURIComponent(term),
        )
          .then(({ items }) => {
            if (!live) return;
            setHits(items.slice(0, 8));
            setNotice(
              items.length > 8
                ? 'Refine a busca para ver outros pacientes.'
                : items.length
                  ? ''
                  : 'Nenhum paciente encontrado.',
            );
          })
          .catch(() => {
            if (live) setNotice('Não foi possível pesquisar os pacientes. Tente novamente.');
          }),
      200,
    );
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [workspace, term]);
  return (
    <ClinicalDialog title="Busca rápida" onClose={close}>
      <Input
        autoFocus
        maxLength={100}
        aria-label="Buscar paciente ou área"
        placeholder={workspace ? 'Nome do paciente ou área' : 'Buscar área'}
        value={query}
        onChange={(e) => {
          setQuery(e.target.value);
          setHits([]);
          setNotice('');
        }}
      />
      {hits.map((p) => (
        <Link
          className="nw-result"
          key={p.id}
          to="/clinica"
          state={{ workspace, patient: p.id, action: 'profile' }}
          onClick={close}
        >
          {p.nome} {p.data_nascimento?.split('-').reverse().join('/')}
        </Link>
      ))}
      <p role="status" className="text-sm text-muted-foreground">
        {notice || (!term && workspace ? 'Digite pelo menos duas letras para buscar pacientes.' : '')}
      </p>
      {itens
        .filter((i) => i.label.toLocaleLowerCase('pt-BR').includes(term.toLocaleLowerCase('pt-BR')))
        .map(({ label, to, icon: Icon }) => (
          <Link key={to} to={to} className="nw-result" onClick={close}>
            <Icon size={18} />
            {label}
          </Link>
        ))}
    </ClinicalDialog>
  );
}
function Tour({ workspace, close }: { workspace: string; close: () => void }) {
  const [index, setIndex] = useState(0);
  const steps = [
    [
      'Cadastre seu primeiro paciente',
      'Em Pacientes e consultas, escolha Novo paciente. O nome basta para começar.',
      '/clinica',
      'register',
    ],
    [
      'Inicie o atendimento',
      'Escolha o paciente, a data e o horário. Salve o rascunho antes de sair.',
      '/agenda',
      'book',
    ],
    [
      'Prepare o plano',
      'Comece em branco ou pelo recordatório. Confira o paciente e as restrições antes de publicar.',
      '/dietas',
      'create',
    ],
    [
      'Entregue e acompanhe',
      'Gere a prévia em Documentos. Em Planejamento, abra Portal do paciente para liberar o acesso.',
      '/documentos',
      '',
    ],
  ];
  const [title, copy, path, action] = steps[index];
  return (
    <ClinicalDialog title="Primeiros passos" onClose={close}>
      <p className="text-sm text-muted-foreground">
        Etapa {index + 1} de {steps.length}
      </p>
      <progress className="nw-coverage" max={steps.length} value={index + 1} aria-label="Progresso do guia" />
      <section aria-live="polite">
        <h3 className="font-bold">{title}</h3>
        <p>{copy}</p>
      </section>
      <div className="flex flex-wrap gap-2">
        <Button variant="outline" disabled={!index} onClick={() => setIndex(index - 1)}>
          Anterior
        </Button>
        <Button onClick={() => (index === steps.length - 1 ? close() : setIndex(index + 1))}>
          {index === steps.length - 1 ? 'Concluir guia' : 'Avançar'}
        </Button>
        <Button asChild variant="ghost">
          <Link to={workspace ? path : '/clinica'} state={{ workspace, action }} onClick={close}>
            {workspace ? 'Ir para esta área' : 'Entrar no consultório'}
          </Link>
        </Button>
      </div>
    </ClinicalDialog>
  );
}
