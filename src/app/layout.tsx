import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { AppProviders } from "@/components/app-providers";
import "./globals.css";
import { withBasePath } from "@/lib/base-path";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  metadataBase: new URL(
    process.env.NEXT_PUBLIC_APP_URL ||
      "https://aulavirtualsistemas.unmsm.edu.pe/sagd-horario-docentes",
  ),
  applicationName: "Disponibilidad Docente FISI - UNMSM",
  title: {
    default: "Disponibilidad Docente FISI - UNMSM",
    template: "%s | Disponibilidad Docente FISI - UNMSM",
  },
  description:
    "Sistema institucional para registrar y revisar la disponibilidad docente de la Facultad de Ingeniería de Sistemas e Informática de la UNMSM.",
  alternates: {
    canonical: "/",
  },
  openGraph: {
    title: "Disponibilidad Docente FISI - UNMSM",
    description:
      "Registro y revisión de disponibilidad docente para el semestre académico vigente.",
    url: "/",
    siteName: "Disponibilidad Docente FISI - UNMSM",
    locale: "es_PE",
    type: "website",
    images: [
      {
        url: "/opengraph-image",
        width: 1200,
        height: 630,
        alt: "Disponibilidad Docente FISI - UNMSM",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "Disponibilidad Docente FISI - UNMSM",
    description:
      "Disponibilidad docente y revisión académica para la FISI UNMSM.",
    images: ["/opengraph-image"],
  },
  icons: {
    icon: withBasePath("/icon.png"),
    apple: withBasePath("/apple-touch-icon.png"),
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="es"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
      suppressHydrationWarning
    >
      <body className="flex min-h-full flex-col">
        <AppProviders>{children}</AppProviders>
      </body>
    </html>
  );
}
