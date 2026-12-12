import Offline from "@/components/Offline";
import type { Metadata, Viewport } from "next";
import "./globals.css";
import "./studio.css";
import "./interaction.css";
import "./controls.css";
import "./transfer.css";

export const viewport: Viewport = { themeColor: "#275ec6" };
export const metadata: Metadata = {
  appleWebApp: {
    capable: true,
    title: "ファイル工房",
    statusBarStyle: "default",
  },
  icons: { icon: "/icon.svg", apple: "/apple-touch-icon.png" },
  title: "ファイル工房",
  description: "端末内でファイル変換、画像編集、PDF編集、書類スキャン。",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ja" data-theme="dark">
      <body>
        {children}
        <Offline />
      </body>
    </html>
  );
}
