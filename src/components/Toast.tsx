import { AlertCircle, CheckCircle2, Info } from 'lucide-react';
import type { ToastMessage } from '../types/song';

interface ToastProps {
  toast: ToastMessage | null;
}

export function Toast({ toast }: ToastProps) {
  if (!toast) return null;

  const Icon =
    toast.kind === 'error'
      ? AlertCircle
      : toast.kind === 'success'
        ? CheckCircle2
        : Info;

  const colorClass =
    toast.kind === 'error'
      ? 'border-danger/40 text-danger'
      : toast.kind === 'success'
        ? 'border-emerald-500/40 text-emerald-500'
        : 'border-accent/40 text-accent';

  return (
    <div className="fixed bottom-5 left-1/2 -translate-x-1/2 z-[120] pointer-events-none px-4">
      <div
        key={toast.id}
        role="status"
        className={`glass-panel rounded-full px-4 py-2 shadow-soft flex items-center gap-2 text-xs sm:text-sm font-medium border animate-fade-up ${colorClass}`}
      >
        <Icon className="w-4 h-4 shrink-0" />
        <span className="text-ink whitespace-nowrap">{toast.text}</span>
      </div>
    </div>
  );
}
