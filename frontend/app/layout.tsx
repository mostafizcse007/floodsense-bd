import type { Metadata } from "next";
import { Geist_Mono, Hind_Siliguri, Noto_Sans_Bengali, Plus_Jakarta_Sans } from "next/font/google";
import { PreferencesProvider } from "@/components/PreferencesProvider";
import "./globals.css";

const plusJakarta = Plus_Jakarta_Sans({
  variable: "--font-display",
  subsets: ["latin"],
  weight: ["500", "600", "700"],
});

const hindSiliguri = Hind_Siliguri({
  variable: "--font-bn-display",
  subsets: ["bengali", "latin"],
  weight: ["500", "600", "700"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
  weight: ["400", "500", "600"],
});

const notoBengali = Noto_Sans_Bengali({
  variable: "--font-noto-bengali",
  subsets: ["bengali", "latin"],
  weight: ["400", "500", "600", "700"],
});

export const metadata: Metadata = {
  title: "FloodSense BD — কৃষক ও বন্যা পূর্বাভাস ড্যাশবোর্ড",
  description:
    "48-hour river flood forecasting, upstream rainfall telemetry, and Bangla & English alerts for farmers in Bangladesh.",
  manifest: "/manifest.webmanifest",
  icons: {
    icon: "/icon.svg",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="bn"
      data-theme="light"
      className={`${plusJakarta.variable} ${hindSiliguri.variable} ${geistMono.variable} ${notoBengali.variable} h-full antialiased`}
    >
      <body className="min-h-full font-sans selection:bg-[var(--accent)]/20">
        <PreferencesProvider>{children}</PreferencesProvider>
      </body>
    </html>
  );
}
