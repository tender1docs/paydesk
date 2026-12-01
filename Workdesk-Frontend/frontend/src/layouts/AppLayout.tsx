import { useState } from 'react';
import { Outlet } from 'react-router-dom';
import { ArrowLeft, ChevronDown, LogOut } from 'lucide-react';
import { useAuth } from '@/auth/AuthProvider';
import { Avatar } from '@/components/ui';

const MYHE_URL = (import.meta.env.VITE_MYHE_URL as string | undefined) || 'https://myhe.in';

const ROLE_LABEL: Record<string, string> = {
  admin: 'Admin', uploader: 'Uploader', approver: 'Approver', viewer: 'Viewer',
};

/** The myHE chrome: a sticky monochrome top bar (brand · back to myHE · user), with the desk below it. */
export function AppLayout() {
  const { user, role, logout } = useAuth();
  const [open, setOpen] = useState(false);

  return (
    <div className="min-h-screen bg-canvas">
      <header className="sticky top-0 z-30 border-b border-line bg-white/85 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-[1400px] items-center justify-between px-4 sm:px-6">
          <div className="flex items-center gap-5">
            <a href="/" className="flex items-center gap-2.5">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand-900 text-sm font-bold text-white">P</span>
              <span className="text-[17px] font-bold tracking-tight text-ink">Payment Desk</span>
            </a>
            <a href={`${MYHE_URL.replace(/\/$/, '')}/dashboard`} title="Back to myHE"
              className="flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-sm font-medium text-ink-muted transition-colors hover:bg-brand-50 hover:text-ink">
              <ArrowLeft className="h-4 w-4 shrink-0" /><span className="hidden sm:inline">Back to myHE</span>
            </a>
          </div>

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
      </header>

      <Outlet />
    </div>
  );
}

export default AppLayout;
