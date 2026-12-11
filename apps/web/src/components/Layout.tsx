import { useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import {
  BookOpen,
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
import { cn } from '@/lib/utils';
import { api, type Workspace } from '@/lib/api';
import { preferredWorkspace, rememberWorkspace, WORKSPACES_CHANGED } from '@/lib/workspace-preference';

const itens: { to: string; label: string; icon: LucideIcon }[] = [
  { to: '/', label: 'Hoje', icon: House },
  { to: '/agenda', label: 'Agenda', icon: CalendarDays },
  { to: '/clinica', label: 'Pacientes e consultas', icon: Users },
  { to: '/dietas', label: 'Planos', icon: Utensils },
  { to: '/alimentos', label: 'Alimentos e receitas', icon: BookOpen },
  { to: '/planejamento', label: 'Planejamento', icon: CalendarDays },
  { to: '/apoio', label: 'Apoio clínico', icon: ClipboardList },
  { to: '/documentos', label: 'Documentos', icon: FileText },
  { to: '/config', label: 'Configurações', icon: Settings },
  { to: '/demo', label: 'Demonstração', icon: PlayCircle },
];

export function Layout() {
  const [collapsed, setCollapsed] = useState(false);
  const location = useLocation();
  const [spaces, setSpaces] = useState<Workspace[]>([]);
  const [active, setActive] = useState('');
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
        const id = preferredWorkspace(items)?.id ?? '';
        rememberWorkspace(id);
        setActive(id);
      } catch {
        if (live && current === sequence) {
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
  return (
    <div className="flex min-h-screen flex-col md:flex-row">
      <nav
        aria-label="Menu principal"
        className={cn(
          'flex min-w-0 shrink-0 items-center gap-1 overflow-x-auto border-b border-sidebar-border bg-sidebar px-3 py-2.5 md:sticky md:top-0 md:h-dvh md:flex-col md:items-stretch md:overflow-y-auto md:border-r md:border-b-0 md:px-3 md:py-6',
          collapsed ? 'md:w-[76px]' : 'md:w-[236px]',
        )}
      >
        <div className="flex items-center gap-2.5 px-1 text-[21px] font-extrabold tracking-tight md:px-2.5 md:pb-6">
          <svg width="30" height="30" viewBox="0 0 32 32" aria-hidden="true">
            <path d="M16 29c0-9 4-17 13-22-1 11-6 19-13 22z" fill="#4CAF6E" />
            <path d="M16 29C16 21 12 14 4 10c0 10 5 17 12 19z" fill="#2F7D4F" />
          </svg>
          <span className={collapsed ? 'md:hidden' : undefined}>
            Nutri<span className="text-primary">Way</span>
          </span>
        </div>
        <button
          type="button"
          onClick={() => setCollapsed((v) => !v)}
          aria-expanded={!collapsed}
          aria-label={collapsed ? 'Expandir menu' : 'Recolher menu'}
          className="hidden min-h-10 items-center justify-center rounded-xl hover:bg-accent md:flex"
        >
          {collapsed ? <PanelLeftOpen size={20} /> : <PanelLeftClose size={20} />}
        </button>
        {itens.map(({ to, label, icon: Icon }, index) => (
          <div key={to} className="contents">
            {[0, 3, 6, 8].includes(index) && !collapsed && (
              <p className="mt-3 hidden px-3 text-[10px] font-bold uppercase tracking-widest text-muted-foreground md:block">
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
              to={to}
              end
              aria-label={label}
              title={label}
              className={({ isActive }) =>
                cn(
                  'group flex items-center gap-3 whitespace-nowrap rounded-xl px-3 py-2.5 text-[15px] text-[#3F5146] transition-colors hover:bg-accent md:px-3.5 md:py-3',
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
      <main className="flex min-w-0 flex-1 flex-col gap-[22px] p-4 md:px-8 md:py-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs font-semibold text-muted-foreground" aria-label="Área atual">
            NutriWay / {itens.find((item) => item.to === location.pathname)?.label ?? 'Consultório'}
          </p>
          {spaces.length > 0 && (
            <label className="flex min-w-0 max-w-full items-center gap-2 text-sm font-semibold">
              <span>Consultório</span>
              <select
                aria-label="Consultório global"
                className="min-w-0 max-w-full rounded-xl border border-input bg-card px-3 py-2 text-sm"
                value={active}
                onChange={(e) => {
                  const id = e.target.value;
                  if (id === active || !spaces.some((s) => s.id === id)) return;
                  if (!confirm('Trocar consultório? Alterações não salvas nesta tela serão descartadas.'))
                    return;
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
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-2 rounded-xl border bg-card px-3 py-2 text-xs text-muted-foreground"
        >
          <strong>Ambiente demonstrativo · não insira dados reais</strong>
          <span>
            {window.nutriwayDesktop
              ? 'Desktop local · sem rede'
              : online
                ? 'Conexão disponível'
                : 'Sem conexão'}{' '}
            · sem sincronização clínica
          </span>
        </div>
        <Outlet key={switchRevision} />
      </main>
    </div>
  );
}
