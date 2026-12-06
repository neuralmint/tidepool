"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const LINKS = [
  { href: "/", label: "The Exit Report" },
  { href: "/watchlist", label: "Watchlist" },
  { href: "/method", label: "Method" },
];

export function NavLinks() {
  const pathname = usePathname();
  return (
    <nav className="nav-links">
      {LINKS.map((link) => (
        <Link key={link.href} href={link.href} data-active={link.href === "/" ? pathname === "/" : pathname.startsWith(link.href)}>
          {link.label}
        </Link>
      ))}
    </nav>
  );
}
