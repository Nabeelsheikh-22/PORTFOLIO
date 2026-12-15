import type { Metadata, Viewport } from "next";
import { Archivo_Narrow, Space_Mono } from "next/font/google";
import { content } from "@/content";
import { cn } from "@/lib/utils";
import "./globals.css";

const mono = Space_Mono({ subsets: ["latin"], weight: ["400", "700"], variable: "--font-space-mono" });
const display = Archivo_Narrow({ subsets: ["latin"], variable: "--font-archivo" });

export const metadata: Metadata = {
  title: content.metaTitle,
  description: content.metaDescription,
  openGraph: {
    type: "website",
    title: content.metaTitle,
    description: content.metaDescription,
    siteName: content.name,
  },
  twitter: {
    card: "summary",
    title: content.metaTitle,
    description: content.metaDescription,
  },
};

export const viewport: Viewport = {
  themeColor: "#050505",
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className={cn(mono.variable, display.variable)}>
      <body>{children}</body>
    </html>
  );
}
