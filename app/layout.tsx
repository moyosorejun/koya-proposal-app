import type { Metadata } from "next";
import { Funnel_Display, Hanken_Grotesk } from "next/font/google";
import "./globals.css";

// 08-ui-ux.md: Funnel Display for headings, big numbers, the wordmark and the seal;
// Hanken Grotesk for UI and body text.
const funnel = Funnel_Display({
  variable: "--font-funnel",
  subsets: ["latin"],
  weight: ["600", "800"],
});

const hanken = Hanken_Grotesk({
  variable: "--font-hanken",
  subsets: ["latin"],
  weight: ["400", "500", "600"],
});

export const metadata: Metadata = {
  title: "Koya Proposals",
  description: "Draft, approve and send Koya Talent proposals.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${funnel.variable} ${hanken.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col bg-page text-ink">{children}</body>
    </html>
  );
}
