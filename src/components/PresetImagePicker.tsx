"use client";
import { useId, useRef } from "react";
import { PORTRAIT_OPTIONS } from "@/lib/rules";

export function PresetImagePicker({ value, onChange }: { value: string | null; onChange: (src: string) => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const selected = PORTRAIT_OPTIONS.find((option) => option.src === value);
  const titleId = useId();

  return (
    <div className="flex min-w-0 flex-col items-start gap-1.5">
      <button type="button" className="btn btn-ghost btn-sm" onClick={() => dialog.current?.showModal()}>
        Escolher imagem padrão
      </button>
      {selected && <span className="text-xs text-muted">Selecionada: {selected.label}</span>}
      <dialog
        ref={dialog}
        aria-labelledby={titleId}
        className="m-auto max-h-[85vh] w-[min(94vw,640px)] max-w-none overflow-auto rounded-2xl border border-line bg-card p-5 text-text backdrop:bg-black/70"
      >
        <div className="mb-4 flex items-center justify-between gap-3">
          <h2 id={titleId} className="m-0 text-lg font-semibold text-title">Escolher imagem padrão</h2>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => dialog.current?.close()}>Fechar</button>
        </div>
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
          {PORTRAIT_OPTIONS.map((option) => (
            <button
              key={option.src}
              type="button"
              aria-label={option.label}
              aria-pressed={value === option.src}
              title={option.label}
              onClick={() => { onChange(option.src); dialog.current?.close(); }}
              className="flex h-[132px] min-w-0 cursor-pointer flex-col overflow-hidden rounded-lg border bg-bg p-1 transition-colors"
              style={{ borderColor: value === option.src ? "var(--color-gold)" : "var(--color-line)", boxShadow: value === option.src ? "0 0 0 1px var(--color-gold)" : undefined }}
            >
              <img src={option.src} alt="" className="min-h-0 w-full flex-1 object-contain" />
              <span className="w-full truncate px-1 pt-1 text-[11px] text-muted">{option.label}</span>
            </button>
          ))}
        </div>
      </dialog>
    </div>
  );
}
