import Link from "next/link";
import { NavLinks } from "@/components/nav-links";
import { Logo, ModePill } from "@/components/ui";
import { dataMode } from "@/lib/providers";
import { RefreshButton } from "@/components/refresh-button";

export function SiteHeader() {
  const mode = dataMode();
  return (
    <header className="site-header">
      <div className="shell header-inner">
        <Link href="/" className="brand" aria-label="Tidepool home">
          <Logo />
          <span>
            Tidepool
            <br />
            <small>exit intelligence</small>
          </span>
        </Link>
        <NavLinks />
        <div className="header-right">
          <ModePill mode={mode} />
          <RefreshButton />
        </div>
      </div>
    </header>
  );
}
