import BrandMark from "./BrandMark.jsx";

export default function Footer() {
  return (
    <footer className="bg-white py-10">
      <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-6 px-4 sm:flex-row sm:px-6 lg:px-8">
        <div className="flex items-center gap-2.5">
          <BrandMark className="h-6 w-6" />
          <div>
            <p className="text-sm font-semibold tracking-[-0.01em] text-midnight">
              BriefReady
            </p>
            <p className="text-xs text-slate-500">
              Structured scoping before kickoff.
            </p>
          </div>
        </div>

        <nav
          aria-label="Footer navigation"
          className="flex flex-wrap items-center justify-center gap-6 text-xs font-medium text-slate-600"
        >
          <a href="#workspace" className="transition-colors hover:text-midnight">
            Workspace
          </a>
          <a href="#features" className="transition-colors hover:text-midnight">
            Capabilities
          </a>
          <a href="#preview" className="transition-colors hover:text-midnight">
            Sample Preview
          </a>
        </nav>

        <p className="text-xs text-slate-500">
          BriefReady · Structured scoping powered by Gemini
        </p>
      </div>
    </footer>
  );
}
