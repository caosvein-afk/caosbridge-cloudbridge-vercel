import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "CaosBridge Cloud Bridge",
  description: "Provider-neutral ingestion bridge for CaosBridge Funnel Lab.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
