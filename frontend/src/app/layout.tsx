import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "ATS Resume Studio | AI Resume Builder & ATS Score Analyzer",
  description:
    "Personal multi-candidate AI Resume Builder, ATS Compatibility Analyzer, and Naukri Profile Generator.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className="antialiased" suppressHydrationWarning>{children}</body>
    </html>
  );
}
