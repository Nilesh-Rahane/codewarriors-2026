import { useState, useEffect } from "react";
import { ArrowRight, Menu, X } from "lucide-react";
import BrandMark from "./BrandMark.jsx";

const NAV_LINKS = [
  { label: "Workspace", href: "#workspace" },
  { label: "Capabilities", href: "#features" },
  { label: "Sample Preview", href: "#preview" },
];

export default function Navbar() {
  const [scrolled, setScrolled] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    const handleScroll = () => setScrolled(window.scrollY > 12);
    handleScroll();
    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  const handleNavClick = () => {
    setMobileOpen(false);
  };

  return (
    <header
      className={`sticky top-0 z-40 transition-all duration-200 ${
        scrolled
          ? "bg-white/90 backdrop-blur-md border-b border-border-subtle shadow-[0_1px_2px_rgba(17,24,39,0.03)]"
          : "bg-white/75 backdrop-blur-sm border-b border-transparent"
      }`}
    >
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6 lg:px-8">
        <a
          href="#top"
          className="flex items-center gap-2.5 rounded-lg py-1 pr-2 transition-opacity hover:opacity-85"
          aria-label="BriefReady home"
        >
          <BrandMark className="h-7 w-7" />
          <span className="text-[15px] font-semibold tracking-[-0.02em] text-midnight">
            BriefReady
          </span>
        </a>

        <nav
          aria-label="Primary navigation"
          className="hidden items-center gap-1 md:flex"
        >
          {NAV_LINKS.map((link) => (
            <a
              key={link.href}
              href={link.href}
              className="rounded-lg px-3.5 py-2 text-sm font-medium text-slate-600 transition-colors hover:bg-surface-muted hover:text-midnight"
            >
              {link.label}
            </a>
          ))}
        </nav>

        <div className="hidden items-center gap-3 md:flex">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-border-subtle bg-surface px-2.5 py-1 text-xs font-medium text-slate-600">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" aria-hidden="true" />
            AI Workspace
          </span>
          <a
            href="#workspace"
            className="inline-flex items-center gap-1.5 rounded-lg bg-midnight px-3.5 py-2 text-sm font-medium text-white shadow-xs transition-all hover:bg-midnight-soft active:scale-[0.99]"
          >
            Open Workspace
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </a>
        </div>

        <button
          type="button"
          onClick={() => setMobileOpen((prev) => !prev)}
          className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-border-subtle text-slate-700 transition-colors hover:bg-surface md:hidden"
          aria-label={mobileOpen ? "Close menu" : "Open menu"}
          aria-expanded={mobileOpen}
        >
          {mobileOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
        </button>
      </div>

      {mobileOpen && (
        <div className="border-t border-border-subtle bg-white px-4 py-3 md:hidden">
          <nav className="flex flex-col gap-1" aria-label="Mobile navigation">
            {NAV_LINKS.map((link) => (
              <a
                key={link.href}
                href={link.href}
                onClick={handleNavClick}
                className="rounded-lg px-3 py-2 text-sm font-medium text-slate-700 hover:bg-surface-muted hover:text-midnight"
              >
                {link.label}
              </a>
            ))}
            <a
              href="#workspace"
              onClick={handleNavClick}
              className="mt-2 inline-flex items-center justify-center gap-1.5 rounded-lg bg-midnight px-3.5 py-2.5 text-sm font-medium text-white"
            >
              Open Workspace
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </a>
          </nav>
        </div>
      )}
    </header>
  );
}
