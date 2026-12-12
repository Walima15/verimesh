import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "VeriMesh — Decentralized Fact & Due-Diligence Copilot",
  description: "Multi-subnet verification engine for claims, news, and crypto pitches. Built for the 2026 Bittensor Global Hackathon (Track 3).",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        <link href="https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:wght@400;500;600&family=Inter:wght@400;500;600;700&family=Source+Serif+4:opsz,wght@8..60,500;8..60,600;8..60,700&display=swap" rel="stylesheet" />
      </head>
      <body className="min-h-screen paper-grid antialiased">
        {children}
      </body>
    </html>
  );
}
