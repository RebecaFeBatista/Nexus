import { EL_COLOR } from "@/lib/rules";

/** Símbolo de um elemento (sprite em /elementos.svg). Usa a cor do texto atual. */
export function ElementIcon({ el, size = 16, style }: { el: string; size?: number; style?: React.CSSProperties }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" style={{ flex: "none", ...style }}>
      <use href={`/elementos.svg#${EL_COLOR[el] ? el : "Realidade"}`} />
    </svg>
  );
}

/** Círculo luminoso com o símbolo do elemento. */
export function ElementBadge({ el, size = 40, round = true }: { el: string; size?: number; round?: boolean }) {
  const c = (EL_COLOR[el] || EL_COLOR.Realidade).c;
  return (
    <span aria-hidden="true" style={{ width: size, height: size, borderRadius: round ? "50%" : 12, flex: "none", display: "flex", alignItems: "center", justifyContent: "center", color: c, background: c + "1f", border: "1px solid " + c, boxShadow: round ? `0 0 14px ${c}59` : undefined }}>
      <ElementIcon el={el} size={Math.round(size * 0.5)} />
    </span>
  );
}
