"use client";

import React, { useState } from "react";

interface AdminConfirmButtonProps {
  label: string;
  confirmLabel?: string;
  className?: string;
  onConfirm: () => Promise<void> | void;
}

export function AdminConfirmButton({
  label,
  confirmLabel = "Sí, confirmar",
  className = "min-h-[44px] border border-[#f87171]/60 px-4 text-xs text-[#fca5a5] hover:bg-[#7f1d1d]/30",
  onConfirm,
}: AdminConfirmButtonProps) {
  const [armed, setArmed] = useState(false);
  const [busy, setBusy] = useState(false);

  if (!armed) {
    return (
      <button type="button" onClick={() => setArmed(true)} className={className}>
        {label}
      </button>
    );
  }

  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      <button
        type="button"
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          try {
            await onConfirm();
          } finally {
            setBusy(false);
            setArmed(false);
          }
        }}
        className="min-h-[44px] border border-[#f87171] bg-[#991b1b] px-4 text-xs font-medium text-white hover:bg-[#b91c1c] disabled:opacity-60"
      >
        {busy ? "Aplicando…" : confirmLabel}
      </button>
      <button
        type="button"
        disabled={busy}
        onClick={() => setArmed(false)}
        className="min-h-[44px] border hairline-subtle px-3 text-xs text-mist hover:text-ivory"
      >
        No, volver
      </button>
    </span>
  );
}
