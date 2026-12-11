import React from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { AlertTriangle, CheckCircle2, Info, X } from 'lucide-react';

export interface ToastMessage {
  id: string;
  text: string;
  tone?: 'ok' | 'warn' | 'err' | 'info';
}

interface ToastContainerProps {
  toasts: ToastMessage[];
  onDismiss: (id: string) => void;
}

export const ToastContainer: React.FC<ToastContainerProps> = ({ toasts, onDismiss }) => {
  return (
    <div
      className="no-print pointer-events-none fixed bottom-5 right-5 z-50 flex w-[min(24rem,calc(100vw-2rem))] flex-col gap-2"
      aria-live="polite"
      aria-atomic="false"
    >
      <AnimatePresence initial={false} mode="popLayout">
        {toasts.map((t) => {
          const tone = t.tone || 'ok';
          const palette =
            tone === 'err'
              ? 'border-[#E6B8B8] bg-[#F7E0E0] text-[#7B2222]'
              : tone === 'warn'
                ? 'border-[#E6CE8A] bg-[#FBEFC9] text-[#6B4E05]'
                : tone === 'info'
                  ? 'border-[#B9C7B2] bg-[#FFFFFF] text-[#0C1A10]'
                  : 'border-[#B9C7B2] bg-[#1B4332] text-[#F5F8F3]';

          const Icon =
            tone === 'err' || tone === 'warn'
              ? AlertTriangle
              : tone === 'info'
                ? Info
                : CheckCircle2;

          return (
            <motion.div
              key={t.id}
              layout
              role="status"
              initial={{ opacity: 0, y: 12, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 6, scale: 0.95 }}
              transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
              className={`pointer-events-auto flex items-start gap-2.5 rounded-lg border px-3.5 py-2.5 text-sm shadow-lg ${palette}`}
            >
              <Icon className="mt-0.5 h-4 w-4 shrink-0" />
              <span className="min-w-0 flex-1 leading-snug">{t.text}</span>
              <button
                type="button"
                onClick={() => onDismiss(t.id)}
                aria-label="Dispensar aviso"
                className="shrink-0 rounded p-0.5 opacity-75 hover:opacity-100"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </motion.div>
          );
        })}
      </AnimatePresence>
    </div>
  );
};
