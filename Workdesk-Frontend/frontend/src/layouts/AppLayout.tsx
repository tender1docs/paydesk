import { useState } from 'react';
import { Outlet } from 'react-router-dom';
import { ArrowLeft, ChevronDown, ClipboardPlus, LogOut, LayoutGrid, Shield, Users } from 'lucide-react';
import { useAuth } from '@/auth/AuthProvider';
import { Avatar } from '@/components/ui';
import { Wordmark } from '@/components/Brand';
import { StatusClock } from '@/components/StatusClock';

const MYHE_URL = ((import.meta.env.VITE_MYHE_URL as string | undefined) || 'https://myhe.in').replace(/\/$/, '');

const ROLE_LABEL: Record<string, string> = {
  admin: 'Admin', uploader: 'Uploader', approver: 'Approver', viewer: 'Viewer',
};

/** myHE-hub nav. These live in the myHE app (separate origin), so they're plain links back to it. */
function HubNavLink({ href, icon, children }: { href: string; icon: React.ReactNode; children: React.ReactNode }) {
  return (
    <a href={href} className="flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium text-ink-muted transition-colors hover:bg-brand-50 hover:text-ink">
      {icon}{children}
    </a>
  );
}

/** The myHE chrome: a sticky monochrome top bar (brand · back to myHE · user), with the desk below it. */
export function AppLayout() {
  const { user, role, logout } = useAuth();
  const [open, setOpen] = useState(false);

  return (
    <div className="min-h-screen bg-canvas">
      <header className="sticky top-0 z-30 border-b border-line bg-white/85 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-[1400px] items-center justify-between px-4 sm:px-6">
          <div className="flex items-center gap-4">
            <a href={`${MYHE_URL}/dashboard`} className="flex items-center">
              <Wordmark />
            </a>
            <a href={`${MYHE_URL}/dashboard`} title="Back to myHE"
              className="flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-sm font-medium text-ink-muted transition-colors hover:bg-brand-50 hover:text-ink">
              <ArrowLeft className="h-4 w-4 shrink-0" /><span className="hidden sm:inline">Back to myHE</span>
            </a>
            <span className="hidden h-6 w-px bg-line sm:block" />
            <a href="/" className="hidden text-[15px] font-semibold tracking-tight text-ink sm:block">Payment Desk</a>
            <nav className="hidden items-center gap-1 md:flex">
              <HubNavLink href={`${MYHE_URL}/dashboard`} icon={<LayoutGrid className="h-4 w-4" />}>Apps</HubNavLink>
              <HubNavLink href={`${MYHE_URL}/directory`} icon={<Users className="h-4 w-4" />}>People</HubNavLink>
              {/* ponytail: shown to all; myHE gates /admin server-side. Real isPlatformAdmin gating comes with the token-bridge work. */}
              <HubNavLink href={`${MYHE_URL}/admin`} icon={<Shield className="h-4 w-4" />}>Admin</HubNavLink>
            </nav>
          </div>

          <div className="flex items-center gap-1">
            {/* ponytail: links to the hub's Add task; swap for the in-app task popover once the myHE token bridge lands. */}
            <a href={`${MYHE_URL}/dashboard`} title="Add task"
              className="flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-sm font-medium text-ink-muted transition-colors hover:bg-brand-50 hover:text-ink">
              <ClipboardPlus className="h-4 w-4 shrink-0" /><span className="hidden sm:inline">Add task</span>
            </a>
            <StatusClock />
            <div className="relative" onMouseLeave={() => setOpen(false)}>
            <button onClick={() => setOpen((v) => !v)}
              className="flex items-center gap-2 rounded-full py-1 pl-1 pr-2 hover:bg-brand-50">
              <Avatar initials={user?.initials ?? '?'} className="h-8 w-8" />
              <span className="hidden text-sm font-medium text-ink-soft sm:block">{user?.fullName}</span>
              <ChevronDown className="h-4 w-4 text-ink-faint" />
            </button>
            {open && (
              <>
                <div className="fixed inset-0 z-10" onClick={() => setOpen(false)} />
                <div className="absolute right-0 top-full z-20 pt-2">
                  <div className="w-60 overflow-hidden rounded-xl border border-line bg-white shadow-lift">
                    <div className="border-b border-line px-4 py-3">
                      <div className="text-sm font-semibold text-ink">{user?.fullName}</div>
                      <div className="truncate text-xs text-ink-muted">{user?.email}</div>
                      {role && (
                        <div className="mt-1 inline-flex rounded-full bg-brand-100 px-2 py-0.5 text-[11px] font-medium text-brand-700">
                          {ROLE_LABEL[role] ?? role}
                        </div>
                      )}
                    </div>
                    <button onClick={() => { setOpen(false); logout(); }}
                      className="flex w-full items-center gap-2 px-4 py-2.5 text-sm text-rose-600 hover:bg-rose-50">
                      <LogOut className="h-4 w-4" /> Sign out
                    </button>
                  </div>
                </div>
              </>
            )}
            </div>
          </div>
        </div>
      </header>

      <Outlet />
    </div>
  );
}

export default AppLayout;
