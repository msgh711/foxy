import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import Link from "next/link";
import { ConvexClientProvider } from "@/components/ConvexClientProvider";
import "./globals.css";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });

export const metadata: Metadata = {
  title: "Foxy — evidence-backed technical vetting",
  description:
    "Foxy verifies what an engineer's CV claims against their real public work, then interviews them about it.",
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body className={`${geistSans.variable} ${geistMono.variable} antialiased`}>
        <ConvexClientProvider>
          <header className="border-b border-[var(--line)]/70 backdrop-blur">
            <div className="mx-auto flex max-w-7xl items-center justify-between px-6 py-3.5">
              <Link href="/" className="flex items-center gap-2.5">
                <span className="grid h-7 w-7 place-items-center rounded-md bg-[var(--accent)] text-sm font-bold text-black">
                  F
                </span>
                <span className="text-sm font-semibold tracking-tight">
                  Foxy
                </span>
                <span className="hidden text-xs subtle sm:inline">
                  claim → evidence → challenge → verdict
                </span>
              </Link>
              <nav className="flex items-center gap-2 text-sm">
                <Link href="/apply" className="btn-ghost">
                  Candidate
                </Link>
                <Link href="/recruiter" className="btn-ghost">
                  Recruiter
                </Link>
              </nav>
            </div>
          </header>
          <main className="mx-auto max-w-7xl px-6 py-8">{children}</main>
        </ConvexClientProvider>
      </body>
    </html>
  );
}
