import { useEffect, useRef, useState } from "react";
import { motion, useScroll, useSpring } from "framer-motion";

export function Figure({ title, caption, children, flush = false }: { title?: string; caption?: React.ReactNode; children: React.ReactNode; flush?: boolean }) {
  return (
    <figure className="figure my-10 font-display">
      <div className="reticle">
        {title && <figcaption className="border-b border-line/70 px-4 py-2.5 text-[15px] font-semibold text-ink">{title}</figcaption>}
        <div className={flush ? "" : "p-4"}>{children}</div>
      </div>
      {caption && <p className="mt-2.5 max-w-[38rem] text-sm leading-relaxed text-dim">{caption}</p>}
    </figure>
  );
}

export default function ArticleLayout({ title, lead, meta, children }: { title: string; lead: string; meta: string; children: React.ReactNode }) {
  const body = useRef<HTMLDivElement>(null);
  const [toc, setToc] = useState<{ id: string; text: string }[]>([]);
  const [active, setActive] = useState("");
  const { scrollYProgress } = useScroll();
  const scaleX = useSpring(scrollYProgress, { stiffness: 140, damping: 26 });

  useEffect(() => {
    const hs = Array.from(body.current?.querySelectorAll("h2") ?? []);
    hs.forEach((h, i) => { if (!h.id) h.id = `s${i}-${(h.textContent ?? "").toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 40)}`; });
    setToc(hs.map((h) => ({ id: h.id, text: h.textContent ?? "" })));
    const io = new IntersectionObserver((es) => es.forEach((e) => e.isIntersecting && setActive(e.target.id)), { rootMargin: "-20% 0px -70% 0px" });
    hs.forEach((h) => io.observe(h));
    return () => io.disconnect();
  }, []);

  return (
    <>
      <motion.div className="fixed inset-x-0 top-0 z-50 h-[3px] origin-left bg-phosphor shadow-[0_0_10px_#6BF0A8]" style={{ scaleX }} aria-hidden="true" />
      <div className="graticule border-b border-line/60">
        <header className="mx-auto max-w-[1180px] px-5 pb-12 pt-14 md:px-8 md:pt-20">
          <p className="text-sm text-dim">{meta}</p>
          <h1 className="font-display mt-3 max-w-4xl text-[clamp(2.2rem,5vw,4rem)] font-semibold leading-[1.05] tracking-tight">{title}</h1>
          <p className="mt-5 max-w-2xl font-body text-xl leading-relaxed text-dim">{lead}</p>
        </header>
      </div>
      <div className="mx-auto grid max-w-[1180px] gap-12 px-5 pt-6 md:px-8 lg:grid-cols-[13rem_minmax(0,1fr)]">
        <nav aria-label="On this page" className="hidden lg:block">
          <ul className="sticky top-24 space-y-1 border-l border-line pt-4 text-sm">
            {toc.map((t) => (
              <li key={t.id}><a href={`#${t.id}`} className={`-ml-px block border-l-2 py-1 pl-4 transition-colors ${active === t.id ? "border-phosphor text-phosphor" : "border-transparent text-dim hover:text-ink"}`}>{t.text}</a></li>
            ))}
          </ul>
        </nav>
        <div ref={body} className="prose-lab min-w-0 pb-10">{children}</div>
      </div>
    </>
  );
}
