"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const LINKS = [
  { href: "/", index: "01", label: "Front page" },
  { href: "/watchlist", index: "02", label: "Watchlist" },
  { href: "/method", index: "03", label: "Method" },
];

export function NavLinks() {
  const pathname = usePathname();
  return (
    <nav className="nav-links" aria-label="Sections">
      {LINKS.map((link) => (
        <Link
          key={link.href}
          href={link.href}
          data-index={link.index}
          data-active={link.href === "/" ? pathname === "/" : pathname.startsWith(link.href)}
        >
          {link.label}
        </Link>
      ))}
    </nav>
  );
}
