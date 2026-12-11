import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Check, Copy } from 'lucide-react';

interface CopyButtonProps {
  value: string;
  label?: string;
  title?: string;
  onCopied?: () => void;
  className?: string;
}

export const CopyButton: React.FC<CopyButtonProps> = ({
  value,
  label,
  title = 'Copiar para a área de transferência',
  onCopied,
  className = '',
}) => {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!copied) return;
    const t = setTimeout(() => setCopied(false), 1600);
    return () => clearTimeout(t);
  }, [copied]);

  const handleCopy = async (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!value) return;
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      onCopied?.();
    } catch {
      // Fallback via textarea temporária sem bloquear UI
      try {
        const ta = document.createElement('textarea');
        ta.value = value;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
        setCopied(true);
        onCopied?.();
      } catch {
        // Ignorar falha silenciosamente se bloqueado por política do navegador
      }
    }
  };

  return (
    <button
      type="button"
      onClick={handleCopy}
      title={copied ? 'Copiado!' : title}
      aria-label={copied ? 'Copiado' : title}
      className={`inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded border border-[#D9E3D3] bg-[#FFFFFF] px-1.5 py-0.5 text-[11px] font-medium text-[#46584A] hover:border-[#2F6B4F] hover:text-[#1B4332] ${className}`}
    >
      <AnimatePresence mode="wait" initial={false}>
        {copied ? (
          <motion.span
            key="check"
            initial={{ opacity: 0, scale: 0.7 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.7 }}
            transition={{ duration: 0.14, ease: [0.22, 1, 0.36, 1] }}
            className="inline-flex items-center gap-1 text-[#2F6B4F]"
          >
            <Check className="h-3 w-3" />
            {label && <span>Copiado</span>}
          </motion.span>
        ) : (
          <motion.span
            key="copy"
            initial={{ opacity: 0, scale: 0.7 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.7 }}
            transition={{ duration: 0.14, ease: [0.22, 1, 0.36, 1] }}
            className="inline-flex items-center gap-1"
          >
            <Copy className="h-3 w-3" />
            {label && <span>{label}</span>}
          </motion.span>
        )}
      </AnimatePresence>
    </button>
  );
};
