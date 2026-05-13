"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  LayoutDashboard,
  ListPlus,
  Wallet,
  Upload,
  Plus,
  Terminal,
  LogOut,
  SplitSquareHorizontal,
} from "lucide-react";
import { Icon } from "@/components/icon";
import { NewEntryModal } from "@/components/new-entry-modal";

const NAV = [
  { href: "/",         label: "Overview", icon: LayoutDashboard,       code: "SEC_01" },
  { href: "/expenses", label: "Ledger",   icon: ListPlus,              code: "SEC_02" },
  { href: "/budget",   label: "Matrix",   icon: Wallet,                code: "SEC_03" },
  { href: "/split",    label: "Split",    icon: SplitSquareHorizontal, code: "SEC_05" },
  { href: "/import",   label: "Ingest",   icon: Upload,                code: "SEC_04" },
];

export function AppShell({ children, userEmail }: { children: React.ReactNode; userEmail: string }) {
  const pathname = usePathname();
  const [modalOpen, setModalOpen] = useState(false);
  const isActive = (href: string) =>
    href === "/" ? pathname === "/" : pathname.startsWith(href);

  return (
    <div className="relative min-h-screen">
      <div className="glow-blob" style={{ top: "-120px", left: "-120px", width: "520px", height: "520px" }} />
      <div className="glow-blob" style={{ bottom: "-160px", right: "-160px", width: "620px", height: "620px", animationDelay: "-6s" }} />

      <aside className="fixed left-0 top-0 bottom-0 w-[260px] m-6 rounded-xl floating-bar flex flex-col p-7 z-40 overflow-hidden">
        <div className="absolute inset-0 pointer-events-none bg-gradient-to-b from-white/[0.02] to-transparent rounded-xl" />

        <div className="relative z-10 flex items-center gap-3 mb-10">
          <div className="h-11 w-11 rounded-full grid place-items-center bg-gradient-to-br from-primary to-primary-deep shrink-0">
            <span className="font-display text-xs font-bold text-white tracking-widest">L</span>
          </div>
          <div className="leading-tight">
            <div className="font-display text-sm tracking-[0.22em] uppercase text-on-surface">
              Ledger // 001
            </div>
            <div className="sec-label mt-1 text-[9px]">
              <span className="muted">SEC_001 //</span> DATA_TRANS
            </div>
          </div>
        </div>

        <nav className="relative z-10 flex flex-col gap-1.5 flex-1">
          {NAV.map(({ href, label, icon, code }) => (
            <Link
              key={href}
              href={href}
              data-active={isActive(href)}
              className="nav-item"
            >
              <Icon as={icon} className="h-4 w-4" />
              <span className="flex-1">{label}</span>
              <span className="text-[9px] tracking-[0.18em] text-on-surfaceDim font-display">
                {code}
              </span>
            </Link>
          ))}
        </nav>

        <div className="relative z-10 pt-6">
          <button
            onClick={() => setModalOpen(true)}
            className="btn-primary w-full"
          >
            <Icon as={Plus} className="h-4 w-4" />
            New Entry
          </button>
        </div>

        <div className="relative z-10 mt-6 pt-6 border-t border-white/[0.06] space-y-2">
          <div className="px-4">
            <div className="text-[9px] font-display tracking-[0.18em] uppercase text-on-surfaceDim mb-1">
              // SIGNED_IN
            </div>
            <div className="text-[11px] text-on-surface truncate" title={userEmail}>
              {userEmail}
            </div>
          </div>
          <form action="/auth/signout" method="POST">
            <button
              type="submit"
              className="flex items-center gap-3 px-4 h-9 w-full text-[10px] font-display tracking-[0.18em] uppercase text-on-surfaceDim hover:text-on-surface transition-colors"
            >
              <Icon as={LogOut} className="h-3.5 w-3.5" />
              <span>Sign out</span>
            </button>
          </form>
          <div className="flex items-center gap-3 px-4 h-9 text-[10px] font-display tracking-[0.18em] uppercase text-on-surfaceDim">
            <Icon as={Terminal} className="h-3.5 w-3.5" />
            <span>v0.1 // CLOUD</span>
          </div>
        </div>
      </aside>

      <main className="relative z-10 ml-[304px] px-10 py-12 pr-10 max-w-[1400px]">
        {children}
      </main>

      {modalOpen && <NewEntryModal onClose={() => setModalOpen(false)} />}
    </div>
  );
}
