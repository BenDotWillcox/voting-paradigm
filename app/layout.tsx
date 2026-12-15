import type { Metadata } from "next";
import localFont from "next/font/local";
import "./globals.css";
import Header from "@/components/header";
import { Toaster } from "@/components/ui/sonner";
import { Providers } from "@/components/utilities/providers";
import { SITE_NAME } from "@/lib/site";
// The variable backs Tailwind's `font-sans` (app/globals.css), so sans
// utilities resolve to Inter even inside the story pages' serif columns.
const inter = localFont({
  src: "./fonts/Inter.woff2",
  weight: "100 900",
  variable: "--font-inter",
  display: "swap",
});

export const metadata: Metadata = {
  title: { default: SITE_NAME, template: `%s · ${SITE_NAME}` },
  description:
    "A portfolio of demos exploring voting methods, preference modeling, districting, and delegation.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={inter.variable} suppressHydrationWarning>
      <body className={inter.className}>
        <Providers attribute="class" defaultTheme="system" storageKey="fdsl-theme" disableTransitionOnChange>
          <Header />
          {children}
          <Toaster />
        </Providers>
      </body>
    </html>
  );
}
