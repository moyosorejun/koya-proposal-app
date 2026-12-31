import type { Metadata } from "next";
import { Hanken_Grotesk, Newsreader } from "next/font/google";
import "./globals.css";

// Koya Studio (D45): Newsreader (serif) for page titles and the proposal document,
// Hanken Grotesk for the tool. Newsreader is a variable font with an optical-size axis.
const newsreader = Newsreader({
  variable: "--font-newsreader",
  subsets: ["latin"],
  axes: ["opsz"],
});

const hanken = Hanken_Grotesk({
  variable: "--font-hanken",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
});

export const metadata: Metadata = {
  title: "Koya Proposals",
  description: "Draft, approve and send Koya Talent proposals.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" suppressHydrationWarning className={`${newsreader.variable} ${hanken.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col bg-page text-ink">{children}</body>
    </html>
  );
}
