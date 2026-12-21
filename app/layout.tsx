import type { Metadata, Viewport } from "next";
import { Inter, JetBrains_Mono, Plus_Jakarta_Sans } from "next/font/google";
import { AuthModal } from "@/components/auth-modal";
import { AuthProvider } from "@/components/auth-provider";
import { ContactSection } from "@/components/contact-section";
import { SiteJsonLd } from "@/components/json-ld";
import { MotionProvider } from "@/components/motion-provider";
import { NewsletterModal } from "@/components/newsletter-modal";
import { ScrollProgress } from "@/components/scroll-progress";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { AmbientBedProvider } from "@/components/ambient-bed-provider";
import { StudioProvider } from "@/components/studio-provider";
import { TipJarProvider } from "@/components/tip-jar";
import { BRAND_NAME, STUDIO_EMAIL } from "@/lib/brand";
import { getConfiguredSiteUrl } from "@/lib/site-url";
import "./globals.css";

const siteUrl = getConfiguredSiteUrl();

const plusJakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  variable: "--font-plus-jakarta",
  weight: ["500", "600", "700", "800"],
});

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  weight: ["400", "500", "600", "700"],
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-jetbrains-mono",
  weight: ["500", "600", "700"],
});

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: dark)", color: "#070709" },
    { media: "(prefers-color-scheme: light)", color: "#070709" },
  ],
  colorScheme: "dark",
};

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    default: BRAND_NAME,
    template: `%s · ${BRAND_NAME}`,
  },
  description: `Type beats, mixing and mastering, and listen-and-react sessions from ${BRAND_NAME}. Bookings: ${STUDIO_EMAIL}.`,
  applicationName: BRAND_NAME,
  alternates: {
    canonical: "/",
  },
  openGraph: {
    type: "website",
    url: siteUrl,
    siteName: BRAND_NAME,
    title: BRAND_NAME,
    description: `Type beats, mixing and mastering, and listen-and-react sessions from ${BRAND_NAME}.`,
    images: [
      {
        url: "/brand/logo-full.png",
        width: 1200,
        height: 1200,
        alt: BRAND_NAME,
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: BRAND_NAME,
    description: `Type beats, mixing and mastering, and listen-and-react sessions from ${BRAND_NAME}.`,
    images: ["/brand/logo-full.png"],
  },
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
      { url: "/favicon.ico?v=3", sizes: "any" },
      { url: "/icon.png?v=3", type: "image/png", sizes: "512x512" },
      { url: "/icons/icon-192.png?v=3", sizes: "192x192", type: "image/png" },
      { url: "/icons/icon-512.png?v=3", sizes: "512x512", type: "image/png" },
    ],
    apple: [
      { url: "/apple-icon.png?v=3", sizes: "180x180", type: "image/png" },
      { url: "/icons/apple-touch-icon.png?v=3", sizes: "180x180", type: "image/png" },
    ],
    shortcut: "/favicon.ico?v=3",
  },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${plusJakarta.variable} ${inter.variable} ${jetbrainsMono.variable} h-full max-w-[100%] overflow-x-clip antialiased`}
    >
      <body className="relative min-h-full max-w-[100%] overflow-x-clip bg-background font-sans text-foreground">
        <SiteJsonLd />
        <MotionProvider>
          <ScrollProgress />
          <div className="ambient-glow pointer-events-none fixed inset-0 overflow-hidden" aria-hidden="true">
            <div className="ambient-orb ambient-orb-a" />
            <div className="ambient-orb ambient-orb-b" />
            <div className="ambient-orb ambient-orb-c" />
          </div>
          <AuthProvider>
            <StudioProvider>
              <AmbientBedProvider>
                <TipJarProvider>
                  {/* No transform/filter on this shell — fixed modals portal to body. */}
                  <div className="relative z-10 flex min-h-full min-w-0 max-w-[100%] flex-col">
                    <a
                      href="#content"
                      className="sr-only focus:not-sr-only focus:absolute focus:top-3 focus:left-3 focus:z-50 focus:rounded-md focus:bg-gold focus:px-3 focus:py-2 focus:text-white"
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
                  <NewsletterModal />
                </TipJarProvider>
              </AmbientBedProvider>
            </StudioProvider>
          </AuthProvider>
        </MotionProvider>
      </body>
    </html>
  );
}
