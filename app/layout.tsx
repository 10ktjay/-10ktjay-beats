import type { Metadata, Viewport } from "next";
import { Manrope, Syne } from "next/font/google";
import { AuthModal } from "@/components/auth-modal";
import { AuthProvider } from "@/components/auth-provider";
import { ContactSection } from "@/components/contact-section";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { StudioProvider } from "@/components/studio-provider";
import { BRAND_NAME, STUDIO_EMAIL } from "@/lib/brand";
import "./globals.css";

const syne = Syne({
  subsets: ["latin"],
  variable: "--font-syne",
  weight: ["500", "600", "700", "800"],
});

const manrope = Manrope({
  subsets: ["latin"],
  variable: "--font-manrope",
  weight: ["400", "500", "600", "700"],
});

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: [
    { media: "(prefers-color-scheme: dark)", color: "#09090b" },
    { media: "(prefers-color-scheme: light)", color: "#09090b" },
  ],
  colorScheme: "dark",
};

export const metadata: Metadata = {
  title: {
    default: BRAND_NAME,
    template: `%s · ${BRAND_NAME}`,
  },
  description: `Type beats, mixing and mastering, and listen-and-react sessions from ${BRAND_NAME}. Bookings: ${STUDIO_EMAIL}.`,
  applicationName: BRAND_NAME,
  appleWebApp: {
    capable: true,
    title: BRAND_NAME,
    statusBarStyle: "black-translucent",
  },
  formatDetection: {
    telephone: false,
  },
  other: {
    "mobile-web-app-capable": "yes",
  },
  icons: {
    icon: [
      { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [{ url: "/icons/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
  },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${syne.variable} ${manrope.variable} h-full overflow-x-hidden antialiased`}>
      <body className="min-h-full overflow-x-hidden bg-background font-sans text-foreground">
        <AuthProvider>
          <StudioProvider>
            <div className="flex min-h-full min-w-0 flex-col">
              <a
                href="#content"
                className="sr-only focus:not-sr-only focus:absolute focus:top-3 focus:left-3 focus:z-50 focus:rounded-md focus:bg-gold focus:px-3 focus:py-2 focus:text-ink"
              >
                Skip to content
              </a>
              <SiteHeader />
              <main id="content" className="flex-1">
                {children}
              </main>
              <ContactSection />
              <SiteFooter />
            </div>
            <AuthModal />
          </StudioProvider>
        </AuthProvider>
      </body>
    </html>
  );
}
