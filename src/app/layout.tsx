import type { Metadata } from "next";
import "./globals.css";
import "./studio.css";
import "./interaction.css";
import "./controls.css";

export const metadata: Metadata = {
  title: "ファイル工房",
  description: "端末内でファイル変換、画像編集、PDF編集、書類スキャン。",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ja">
      <body>{children}</body>
    </html>
  );
}