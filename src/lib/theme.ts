/** Temas do app: um por elemento do Outro Lado (wireframes "Tema · <Elemento>"). */
export const THEMES = [
  { id: "conhecimento", name: "Conhecimento", c: "#D9A714" },
  { id: "sangue", name: "Sangue", c: "#E0475A" },
  { id: "morte", name: "Morte", c: "#B8BCC4" },
  { id: "energia", name: "Energia", c: "#B57BFF" },
  { id: "medo", name: "Medo", c: "#DCE6EC" },
] as const;
export type ThemeId = (typeof THEMES)[number]["id"];
export const THEME_COOKIE = "nexus_tema";
export const themeOf = (v: string | undefined): ThemeId => THEMES.find((t) => t.id === v)?.id ?? "conhecimento";
