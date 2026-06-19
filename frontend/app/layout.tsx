import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Rikumi Mita — AI VTuber",
  description:
    "Rikumi Mita: digital eGirl influencer & independent music producer. Animated avatar, emotional TTS, and a memory that cares. 💖🐱🖤",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "transparent",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
