import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { X } from 'lucide-react';

export interface DialogRequest {
  id: string;
  mode: 'confirm' | 'prompt' | 'info';
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  danger?: boolean;
  defaultValue?: string;
  placeholder?: string;
  onResolve: (result: string | boolean | null) => void;
}

interface DialogModalProps {
  dialog: DialogRequest | null;
  onClose: () => void;
}

export const DialogModal: React.FC<DialogModalProps> = ({ dialog, onClose }) => {
  const [inputValue, setInputValue] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);
  const confirmBtnRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!dialog) return;
    setInputValue(dialog.defaultValue || '');
    const timer = setTimeout(() => {
      if (dialog.mode === 'prompt') {
        inputRef.current?.focus();
        inputRef.current?.select();
      } else {
        confirmBtnRef.current?.focus();
      }
    }, 40);
    return () => clearTimeout(timer);
  }, [dialog]);

  useEffect(() => {
    if (!dialog) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        dialog.onResolve(dialog.mode === 'prompt' ? null : false);
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [dialog, onClose]);

  const handleConfirm = () => {
    if (!dialog) return;
    if (dialog.mode === 'prompt') {
      dialog.onResolve(inputValue.trim());
    } else {
      dialog.onResolve(true);
    }
    onClose();
  };

  const handleCancel = () => {
    if (!dialog) return;
    dialog.onResolve(dialog.mode === 'prompt' ? null : false);
    onClose();
  };

  return (
    <AnimatePresence>
      {dialog && (
        <motion.div
          key={dialog.id}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.14, ease: [0.22, 1, 0.36, 1] }}
          className="no-print fixed inset-0 z-50 flex items-center justify-center bg-[#0C1A10]/45 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="dialog-modal-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) handleCancel();
          }}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 6 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 4 }}
            transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
            className="w-full max-w-md rounded-2xl border border-[#D7E2D4] bg-[#FFFFFF] shadow-lg"
          >
            <div className="flex items-center justify-between border-b border-[#D9E3D3] px-5 py-4">
              <h3 id="dialog-modal-title" className="font-serif-title text-lg font-semibold text-[#0C1A10]">
                {dialog.title}
              </h3>
              <button
                type="button"
                onClick={handleCancel}
                aria-label="Fechar janela"
                className="rounded-lg p-1.5 text-[#6B7A6E] hover:bg-[#ECF2E8] hover:text-[#0C1A10]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-4 px-5 py-4">
              <p className="text-sm leading-relaxed text-[#46584A]">{dialog.message}</p>
              {dialog.mode === 'prompt' && (
                <input
                  ref={inputRef}
                  type="text"
                  value={inputValue}
                  onChange={(e) => setInputValue(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleConfirm();
                    }
                  }}
                  placeholder={dialog.placeholder || 'Digite aqui…'}
                  className="w-full rounded-lg border border-[#B9C7B2] bg-[#FFFFFF] px-3 py-2 text-sm text-[#0C1A10] focus:border-[#2F6B4F]"
                />
              )}
            </div>

            <div className="flex items-center justify-end gap-2.5 rounded-b-xl border-t border-[#D9E3D3] bg-[#F5F8F3] px-5 py-3.5">
              {dialog.mode !== 'info' && (
                <button
                  type="button"
                  onClick={handleCancel}
                  className="rounded-lg border border-[#B9C7B2] bg-[#FFFFFF] px-4 py-2 text-sm font-medium text-[#1B2A1E] hover:bg-[#ECF2E8]"
                >
                  {dialog.cancelLabel || 'Cancelar'}
                </button>
              )}
              <button
                ref={confirmBtnRef}
                type="button"
                onClick={handleConfirm}
                className={`rounded-lg px-4 py-2 text-sm font-semibold text-white ${
                  dialog.danger
                    ? 'bg-[#B03A3A] hover:bg-[#8E2A2A]'
                    : 'bg-[#1B4332] hover:bg-[#2F6B4F]'
                }`}
              >
                {dialog.confirmLabel || (dialog.mode === 'info' ? 'Entendido' : 'Confirmar')}
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
