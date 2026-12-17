import { NavLink, Outlet } from 'react-router-dom';
import { ArrowLeftRight, ChartLine, History as HistoryIcon, Plus, Settings as SettingsIcon, X } from 'lucide-react';
import type { ComponentType } from 'react';
import { APP_NAME } from '../config';
import { t } from '../i18n/ptBR';
import { useApp } from '../state/AppContext';
import { QuickEntryModal } from './QuickEntryModal';
import { cx } from './ui';

interface NavItem {
  to: string;
  label: string;
  icon: ComponentType<{ className?: string }>;
  end?: boolean;
}

const NAV_ITEMS: NavItem[] = [
  { to: '/', label: t.nav.evolution, icon: ChartLine, end: true },
  { to: '/comparar', label: t.nav.compare, icon: ArrowLeftRight },
  { to: '/historico', label: t.nav.history, icon: HistoryIcon },
  { to: '/ajustes', label: t.nav.settings, icon: SettingsIcon },
];

function BrandMark({ className }: { className?: string }) {
  return (
    <span className={cx('inline-flex items-center justify-center rounded-xl bg-indigo-600 text-white', className)}>
      <ChartLine className="size-[60%]" aria-hidden="true" />
    </span>
  );
}

/** Estrutura principal: barra inferior no celular e barra lateral no desktop. */
export function Layout() {
  const { openQuickEntry } = useApp();

  return (
    <div className="min-h-dvh">
      {/* Desktop: barra lateral */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col border-r border-slate-200 bg-white px-4 py-6 md:flex dark:border-slate-800 dark:bg-slate-900">
        <div className="mb-8 flex items-center gap-2.5 px-2">
          <BrandMark className="size-9" />
          <span className="text-lg font-semibold tracking-tight">{APP_NAME}</span>
        </div>
        <button
          type="button"
          onClick={openQuickEntry}
          className="mb-6 inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 text-sm font-semibold text-white shadow-sm hover:bg-indigo-500 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-500"
        >
          <Plus className="size-5" aria-hidden="true" />
          {t.nav.newEntry}
        </button>
        <nav aria-label="Navegação principal" className="space-y-1">
          {NAV_ITEMS.map(({ to, label, icon: Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) =>
                cx(
                  'flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors',
                  isActive
                    ? 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950/70 dark:text-indigo-200'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100',
                )
              }
            >
              <Icon className="size-5" />
              {label}
            </NavLink>
          ))}
        </nav>
      </aside>

      {/* Celular: cabeçalho compacto */}
      <header className="pt-safe sticky top-0 z-20 border-b border-slate-200/70 bg-slate-50/85 backdrop-blur md:hidden dark:border-slate-800/70 dark:bg-slate-950/85">
        <div className="flex h-12 items-center gap-2 px-4">
          <BrandMark className="size-7" />
          <span className="font-semibold tracking-tight">{APP_NAME}</span>
        </div>
      </header>

      <main className="pl-safe pr-safe md:pl-64">
        <div className="mx-auto w-full max-w-3xl px-4 pt-4 pb-32 md:px-8 md:pt-10 md:pb-12">
          <Outlet />
        </div>
      </main>

      {/* Celular: navegação inferior com botão "+" central */}
      <nav
        aria-label="Navegação principal"
        className="pb-safe fixed inset-x-0 bottom-0 z-30 border-t border-slate-200 bg-white/95 backdrop-blur md:hidden dark:border-slate-800 dark:bg-slate-900/95"
      >
        <div className="mx-auto grid h-16 max-w-lg grid-cols-5 items-center">
          {NAV_ITEMS.slice(0, 2).map((item) => (
            <MobileNavLink key={item.to} {...item} />
          ))}
          <div className="flex justify-center">
            <button
              type="button"
              onClick={openQuickEntry}
              aria-label={t.nav.newEntry}
              className="-mt-6 inline-flex size-14 items-center justify-center rounded-2xl bg-indigo-600 text-white shadow-lg shadow-indigo-600/30 transition-transform hover:bg-indigo-500 active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-500"
            >
              <Plus className="size-7" aria-hidden="true" />
            </button>
          </div>
          {NAV_ITEMS.slice(2).map((item) => (
            <MobileNavLink key={item.to} {...item} />
          ))}
        </div>
      </nav>

      <QuickEntryModal />
      <Toast />
    </div>
  );
}

function MobileNavLink({ to, label, icon: Icon, end }: NavItem) {
  return (
    <NavLink
      to={to}
      end={end}
      className={({ isActive }) =>
        cx(
          'flex h-full flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition-colors',
          isActive ? 'text-indigo-600 dark:text-indigo-300' : 'text-slate-500 dark:text-slate-400',
        )
      }
    >
      <Icon className="size-6" />
      {label}
    </NavLink>
  );
}

function Toast() {
  const { toast, dismissToast } = useApp();
  if (!toast) return null;
  return (
    <div
      className="pointer-events-none fixed inset-x-0 bottom-24 z-[60] flex justify-center px-4 md:bottom-8 md:pl-64"
      role="status"
      aria-live="polite"
    >
      <div
        key={toast.id}
        className="pointer-events-auto flex max-w-md items-center gap-3 rounded-2xl bg-slate-900 py-2.5 pr-2 pl-4 text-sm text-white shadow-xl dark:bg-slate-100 dark:text-slate-900"
      >
        <span>{toast.message}</span>
        {toast.action && (
          <button
            type="button"
            onClick={() => {
              toast.action?.onClick();
              dismissToast();
            }}
            className="rounded-lg px-2.5 py-1 font-semibold text-indigo-300 hover:bg-white/10 dark:text-indigo-700 dark:hover:bg-slate-900/10"
          >
            {toast.action.label}
          </button>
        )}
        <button
          type="button"
          onClick={dismissToast}
          aria-label="Fechar aviso"
          className="rounded-lg p-1 text-slate-400 hover:bg-white/10 hover:text-white dark:text-slate-500 dark:hover:text-slate-900"
        >
          <X className="size-4" />
        </button>
      </div>
    </div>
  );
}
