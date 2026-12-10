"""FastAPI entry point. Run from the repo root:  uvicorn app.backend.main:app --reload"""
from __future__ import annotations

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

from app.backend import settings
from app.backend.routers import live, meta, predict, results, samples
from app.backend.services.registry import ArtifactsMissing

app = FastAPI(title="Motor Fault Lab API", version="1.0")
app.add_middleware(CORSMiddleware, allow_origins=["http://localhost:5173", "http://127.0.0.1:5173"],
                   allow_methods=["*"], allow_headers=["*"])
for r in (meta.router, samples.router, predict.router, results.router, live.router):
    app.include_router(r)


@app.exception_handler(ArtifactsMissing)
async def _missing(_, exc: ArtifactsMissing):
    from fastapi.responses import JSONResponse
    return JSONResponse(status_code=503, content={"detail": str(exc)})


if settings.FRONTEND_DIST.exists():            # production: serve the built SPA from the same origin
    app.mount("/assets", StaticFiles(directory=settings.FRONTEND_DIST / "assets"), name="assets")

    @app.get("/{path:path}", include_in_schema=False)
    def spa(path: str):
        if path.startswith("api/"):
            raise HTTPException(404, "unknown API route")
        f = settings.FRONTEND_DIST / path
        return FileResponse(f if f.is_file() else settings.FRONTEND_DIST / "index.html")
