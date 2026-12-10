import { lazy, Suspense } from "react";
import { Link, NavLink, Route, Routes, useLocation } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import Landing from "./pages/Landing";
import Try from "./pages/Try";
import Live from "./pages/Live";
import Results from "./pages/Results";
import NotFound from "./pages/NotFound";

const DomainArticle = lazy(() => import("./pages/DomainArticle"));
const PipelineArticle = lazy(() => import("./pages/PipelineArticle"));

function Logo() {
  return (
    <Link to="/" className="flex items-center gap-2.5 group" aria-label="Motor Fault Lab home">
      <svg width="30" height="30" viewBox="0 0 32 32" aria-hidden="true">
        <rect width="32" height="32" rx="7" fill="#0C1719" stroke="#21393B" />
        <path className="[stroke-dasharray:90] [stroke-dashoffset:0] group-hover:[animation:draw_1.2s_ease]" d="M3 17h5l3-9 5 17 4-12 2 4h8" fill="none" stroke="#6BF0A8" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      <span className="hidden font-display text-[17px] font-semibold tracking-tight sm:inline">Motor Fault Lab</span>
    </Link>
  );
}

const links = [
  { to: "/try", label: "Try the models", short: "Try it" },
  { to: "/live", label: "Live monitor", short: "Live" },
  { to: "/results", label: "Results", short: "Results" },
  { to: "/article/domain", label: "The motor", short: "Motor" },
  { to: "/article/pipeline", label: "The pipeline", short: "Pipeline" },
];

function Nav() {
  return (
    <header className="sticky top-0 z-40 border-b border-line/70 bg-glass/80 backdrop-blur-md">
      <div className="mx-auto flex max-w-[1280px] items-center justify-between gap-3 px-4 py-3 md:gap-6 md:px-8">
        <Logo />
        <nav aria-label="Main" className="no-scrollbar flex items-center gap-0 overflow-x-auto text-[14px] md:gap-1 md:text-[15px]">
          {links.map((l) => (
            <NavLink key={l.to} to={l.to} className={({ isActive }) => `relative whitespace-nowrap rounded-md px-2 py-1.5 transition-colors md:px-3 ${isActive ? "text-phosphor" : "text-dim hover:text-ink"}`}>
              {({ isActive }) => (
                <>
                  <span className="sm:hidden">{l.short}</span><span className="hidden sm:inline">{l.label}</span>
                  {isActive && <motion.span layoutId="nav-underline" className="absolute inset-x-2 -bottom-[13px] md:inset-x-3 h-[2px] bg-phosphor shadow-[0_0_10px_#6BF0A8]" />}
                </>
              )}
            </NavLink>
          ))}
        </nav>
      </div>
    </header>
  );
}

function Footer() {
  return (
    <footer className="mt-32 border-t border-line/70">
      <div className="mx-auto flex max-w-[1280px] flex-wrap items-start justify-between gap-8 px-5 py-10 text-sm text-dim md:px-8">
        <div className="max-w-md">
          <p className="font-display text-base font-semibold text-ink">Motor Fault Lab</p>
          <p className="mt-2">A semi-supervised study of induction-motor fault diagnosis on synchronized vibration, sound and temperature recordings. The demo models are trained from the project's notebooks; the recordings you can test are held out from training.</p>
        </div>
        <div className="flex gap-10">
          <div className="flex flex-col gap-1.5"><Link className="hover:text-ink" to="/try">Try the models</Link><Link className="hover:text-ink" to="/live">Live monitor</Link><Link className="hover:text-ink" to="/results">Results</Link></div>
          <div className="flex flex-col gap-1.5"><Link className="hover:text-ink" to="/article/domain">The motor</Link><Link className="hover:text-ink" to="/article/pipeline">The pipeline</Link></div>
        </div>
      </div>
    </footer>
  );
}

export default function App() {
  const loc = useLocation();
  return (
    <div className="flex min-h-screen flex-col">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-3 focus:top-3 focus:z-50 focus:rounded focus:bg-amber focus:px-3 focus:py-1.5 focus:text-glass">Skip to content</a>
      <Nav />
      <main id="main" className="flex-1">
        <AnimatePresence mode="wait" initial={false}>
          <motion.div key={loc.pathname} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.22 }}>
            <Suspense fallback={<div className="p-16 text-dim">Loading…</div>}>
              <Routes location={loc}>
                <Route path="/" element={<Landing />} />
                <Route path="/try" element={<Try />} />
                <Route path="/live" element={<Live />} />
                <Route path="/results" element={<Results />} />
                <Route path="/article/domain" element={<DomainArticle />} />
                <Route path="/article/pipeline" element={<PipelineArticle />} />
                <Route path="*" element={<NotFound />} />
              </Routes>
            </Suspense>
          </motion.div>
        </AnimatePresence>
      </main>
      <Footer />
    </div>
  );
}
