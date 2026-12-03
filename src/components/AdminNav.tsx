"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BarChart3,
  CalendarDays,
  ClipboardList,
  Settings,
  ShoppingBag,
} from "lucide-react";

const ADMIN_ITEMS = [
  { href: "/admin/pesanan", label: "Antrean Pesanan", icon: ClipboardList },
  { href: "/admin/kasir", label: "Kasir Gerai", icon: ShoppingBag },
  { href: "/admin/jadwal", label: "Agenda Kurir", icon: CalendarDays },
  { href: "/admin/laporan", label: "Rekap Pemilik", icon: BarChart3 },
  { href: "/admin/pengaturan", label: "Pengaturan Toko", icon: Settings },
];

export function AdminNav() {
  const pathname = usePathname();

  return (
    <nav
      aria-label="Navigasi panel admin"
      className="no-print bg-[var(--navy)] text-[var(--white)] border-b border-[var(--white)]/15"
    >
      <div className="max-w-[1200px] mx-auto px-5 py-2.5 flex items-center gap-2 overflow-x-auto">
        {ADMIN_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = pathname.startsWith(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`inline-flex items-center gap-2 min-h-[40px] px-3.5 rounded-lg text-sm font-semibold whitespace-nowrap transition-colors ${
                active
                  ? "bg-[var(--white)] text-[var(--navy)]"
                  : "text-[var(--sky)] hover:bg-[var(--white)]/10 hover:text-[var(--white)]"
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span>{item.label}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
