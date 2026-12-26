import type { Metadata, Viewport } from "next";
import "./globals.css";
import { ThemeProvider } from "@/context/ThemeContext";
import { AuthProvider } from "@/context/AuthContext";
import { SyncProvider } from "@/context/SyncContext";
import { AppShell } from "@/components/layout/AppShell";

export const metadata: Metadata = {
  title: "Nexora ERP & CRM — Offline-First Enterprise Platform",
  description: "Unified ERP & CRM Progressive Web App with IndexedDB offline sync, real-time WebSockets, RBAC, and multi-tenant PostgreSQL/Prisma architecture.",
  manifest: "/manifest.json",
};

export const viewport: Viewport = {
  themeColor: "#4f46e5",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className="font-sans">
        <ThemeProvider>
          <AuthProvider>
            <SyncProvider>
              <AppShell>{children}</AppShell>
            </SyncProvider>
          </AuthProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
