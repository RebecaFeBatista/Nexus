"use client";
import { PORTRAIT_OPTIONS } from "@/lib/rules";

export function PresetImagePicker({ value, onChange }: { value: string | null; onChange: (src: string) => void }) {
  return (
    <fieldset className="m-0 flex min-w-0 flex-col gap-2 border-0 p-0">
      <legend className="text-xs text-muted">Ou escolha uma imagem padrão</legend>
      <div className="grid grid-cols-5 gap-2">
        {PORTRAIT_OPTIONS.map((option) => (
          <button
            key={option.src}
            type="button"
            aria-label={option.label}
            aria-pressed={value === option.src}
            title={option.label}
            onClick={() => onChange(option.src)}
            className="h-[76px] min-w-0 cursor-pointer overflow-hidden rounded-lg border bg-bg p-0 transition-colors"
            style={{ borderColor: value === option.src ? "var(--color-gold)" : "var(--color-line)", boxShadow: value === option.src ? "0 0 0 1px var(--color-gold)" : undefined }}
          >
            <img src={option.src} alt="" className="h-full w-full object-contain" />
          </button>
        ))}
      </div>
    </fieldset>
  );
}
