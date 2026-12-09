// Ícones de traço usados nos wireframes (24×24, stroke 2).
export function Icon({ d, size = 18, fill, sw = 2 }: { d: string; size?: number; fill?: boolean; sw?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill={fill ? "currentColor" : "none"} stroke={fill ? "none" : "currentColor"} strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ flex: "none" }}>
      <path d={d} />
    </svg>
  );
}

export const I = {
  left: "M15 18l-6-6 6-6", right: "M9 18l6-6-6-6", up: "M18 15l-6-6-6 6", down: "M6 9l6 6 6-6", check: "M20 6L9 17l-5-5",
  chat: "M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z", search: "M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM21 21l-5-5",
  person: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21a8 8 0 0 1 16 0", bag: "M4 7h16v13H4zM9 7V4h6v3", next: "M5 4l10 8-10 8V4zM19 5v14",
  lock: "M7 11h10a2 2 0 0 1 2 2v6a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-6a2 2 0 0 1 2-2zM8 11V7a4 4 0 0 1 8 0v4",
  eye: "M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z",
  mic: "M12 2a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3zM5 10a7 7 0 0 0 14 0M12 19v3",
  bell: "M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9M13.7 21a2 2 0 0 1-3.4 0",
  map: "M9 4L3 6v14l6-2 6 2 6-2V4l-6 2-6-2zM9 4v14M15 6v14",
  music: "M9 18V5l12-2v13M9 18a3 3 0 1 1-6 0 3 3 0 0 1 6 0zM21 16a3 3 0 1 1-6 0 3 3 0 0 1 6 0z",
  sfx: "M11 5L6 9H2v6h4l5 4V5zM15.5 8.5a5 5 0 0 1 0 7M19 5a10 10 0 0 1 0 14", wind: "M3 8h11a3 3 0 1 0-3-3M3 12h15a3 3 0 1 1-3 3M3 16h8",
  keep: "M6 3h12v18l-6-4.5L6 21z", star: "M12 3l2.7 5.6 6.1.8-4.5 4.3 1.1 6.1L12 16.9 6.6 19.8l1.1-6.1L3.2 9.4l6.1-.8z", sigil: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 6.5l4.8 8.3H7.2z", pack: "M6 9h12v11H6zM9 9V6a3 3 0 0 1 6 0v3M9 14h6",
  heart: "M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z",
  play: "M8 5v14l11-7z", pause: "M7 5h4v14H7zM13 5h4v14h-4z",
};

/** Marca do Nexus: hexágono dentro do disco dourado. */
export function Logo() {
  return (
    <>
      {/* símbolo dos cinco elementos, pintado na cor do tema (a imagem serve de máscara) */}
      <span aria-hidden="true" style={{ width: 44, height: 44, flex: "none", background: "var(--color-gold)", WebkitMask: "url(/img/simbolo.webp) center/contain no-repeat", mask: "url(/img/simbolo.webp) center/contain no-repeat" }} />
      <span style={{ fontWeight: 700, fontSize: 20, letterSpacing: "0.08em" }}>NEXUS</span>
    </>
  );
}

/** d20 do botão de rolagem da ficha. */
export const D20 = ({ size = 18 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><polygon points="12 2 21 7 21 17 12 22 3 17 3 7" /><path d="M12 2v20M3 7l18 10M21 7L3 17" /></svg>
);
/** d20 pequeno (contorno dourado) das linhas roláveis da gaveta. */
export const D20Mini = () => (
  <svg width="18" height="18" viewBox="0 0 100 100" aria-hidden="true" style={{ flex: "none" }}><polygon points="50,4 90,27 90,73 50,96 10,73 10,27" fill="none" stroke="var(--color-gold)" strokeWidth="8" strokeLinejoin="round" /><polygon points="50,24 75,66 25,66" fill="none" stroke="var(--color-gold)" strokeWidth="6" /></svg>
);
