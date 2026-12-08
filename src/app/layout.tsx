import type { Metadata } from "next";
import { cookies } from "next/headers";
import { THEME_COOKIE, themeOf } from "@/lib/theme";
import { ConfirmHost } from "@/components/Confirm";
import "./globals.css";

export const metadata: Metadata = {
  title: "Nexus — Ordem Paranormal RPG",
  description: "Plataforma virtual e sistema de gerenciamento para jogos de RPG de mesa.",
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const theme = themeOf((await cookies()).get(THEME_COOKIE)?.value);
  return (
    <html lang="pt-BR" data-theme={theme}>
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        <link href="https://fonts.googleapis.com/css2?family=Girassol&display=swap" rel="stylesheet" />
      </head>
      <body className="min-h-screen">{children}<ConfirmHost /></body>
    </html>
  );
}
