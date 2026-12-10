export function ApiNotice({ error }: { error: unknown }) {
  return (
    <div role="alert" className="reticle p-5 text-sm">
      <p className="font-medium text-amber">The API isn't reachable</p>
      <p className="mt-1 text-dim">{error instanceof Error ? error.message : "Request failed."} Start it from the repo root with <code className="rounded bg-raised px-1.5 py-0.5">uvicorn app.backend.main:app</code> and make sure the artifacts are built.</p>
    </div>
  );
}

export function Skeleton({ h = 120, className = "" }: { h?: number; className?: string }) {
  return <div className={`animate-pulse rounded bg-raised/70 ${className}`} style={{ height: h }} aria-hidden="true" />;
}
