import type { Metadata } from "next";
import "./styles.css";

export const metadata: Metadata = { title: "Packed packages: Next.js" };

export default function RootLayout({ children }: { children: React.ReactNode }): React.JSX.Element {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
