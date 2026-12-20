"""API v1 của ONE MORE. Chạy: uvicorn app.main:app --port 8000"""
import os
from pathlib import Path

from fastapi import Body, FastAPI, HTTPException, Request, Response
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse

from .jobs import BACKEND_DIR, JobStore
from .remnants import (
    ACCESSORY_TEMPLATES,
    RemnantConflictError,
    RemnantStore,
    fit_template_in_rect,
    get_template,
)
from .schemas import JobRequest, RemnantCreate, RemnantFitRequest, RemnantUpdate


def create_app(
    data_dir: Path | None = None,
    solver_cmd: str | None = None,
    static_dir: Path | None = None,
) -> FastAPI:
    app = FastAPI(title="ONE MORE API")
    cors_env = os.getenv("CORS_ORIGINS")
    allow_origins = [o.strip() for o in cors_env.split(",") if o.strip()] if cors_env else ["*"]
    app.add_middleware(
        CORSMiddleware,
        allow_origins=allow_origins,
        allow_methods=["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
        allow_headers=["*"],
    )
    resolved_data_dir = (
        Path(data_dir)
        if data_dir is not None
        else Path(os.getenv("DATA_DIR", BACKEND_DIR / "data"))
    )
    store = JobStore(resolved_data_dir, solver_cmd or os.getenv("SOLVER_CMD"))
    remnants = RemnantStore(resolved_data_dir / "remnants.sqlite3")

    @app.exception_handler(RequestValidationError)
    async def invalid_input(request: Request, exc: RequestValidationError):
        # detail là một chuỗi để web hiện nguyên văn.
        detail = "; ".join(
            f"{'.'.join(str(part) for part in e['loc'])}: {e['msg']}" for e in exc.errors()[:5]
        )
        return JSONResponse({"detail": detail}, status_code=422)

    def find(job_id: str) -> dict:
        job = store.get(job_id)
        if job is None:
            raise HTTPException(404, "Không tìm thấy job")
        return job

    def find_remnant(remnant_id: str, include_fits: bool = True) -> dict:
        item = remnants.get(remnant_id, include_fits=include_fits)
        if item is None:
            raise HTTPException(404, "Không tìm thấy mảnh vải")
        return item

    @app.get("/api/v1/health")
    def health():
        return {"status": "ok", "solver_version": store.solver_version}

    @app.post("/api/v1/jobs", status_code=201)
    def create_job(body: JobRequest):
        return store.create(body)

    @app.get("/api/v1/jobs")
    def list_jobs():
        return store.list()

    @app.get("/api/v1/jobs/{job_id}")
    def get_job(job_id: str):
        return find(job_id)

    @app.get("/api/v1/jobs/{job_id}/input")
    def get_job_input(job_id: str):
        find(job_id)
        path = store.input_path(job_id)
        if not path.is_file():
            raise HTTPException(404, "Không tìm thấy file đầu vào của job")
        return FileResponse(path, media_type="application/json")

    @app.get("/api/v1/jobs/{job_id}/placements")
    def get_placements(job_id: str):
        status = find(job_id)["status"]
        if status != "succeeded":
            raise HTTPException(409, f"Job chưa có kết quả (status: {status})")
        return FileResponse(
            store.placements_path(job_id),
            media_type="application/json",
            filename="placements.json",
        )

    @app.get("/api/v1/accessory-templates")
    def list_accessory_templates():
        return {"templates": ACCESSORY_TEMPLATES}

    @app.get("/api/v1/remnants")
    def list_remnants(status: str | None = None, q: str | None = None, job_id: str | None = None):
        return remnants.list(status=status, q=q, job_id=job_id)

    @app.post("/api/v1/remnants", status_code=201)
    def create_remnant(body: RemnantCreate):
        return remnants.create(body.model_dump(mode="json"))

    @app.get("/api/v1/remnants/{remnant_id}")
    def get_remnant(remnant_id: str):
        return find_remnant(remnant_id, include_fits=True)

    @app.patch("/api/v1/remnants/{remnant_id}")
    def update_remnant(remnant_id: str, body: RemnantUpdate):
        try:
            updated = remnants.update(remnant_id, body.to_normalized_patch())
        except RemnantConflictError as exc:
            raise HTTPException(409, str(exc))
        if updated is None:
            raise HTTPException(404, "Không tìm thấy mảnh vải")
        return updated

    @app.delete("/api/v1/remnants/{remnant_id}", status_code=204)
    def delete_remnant(remnant_id: str):
        if not remnants.delete(remnant_id):
            raise HTTPException(404, "Không tìm thấy mảnh vải")
        return Response(status_code=204)

    @app.post("/api/v1/remnants/{remnant_id}/fit")
    def fit_remnant(remnant_id: str, body: RemnantFitRequest | None = Body(default=None)):
        item = find_remnant(remnant_id, include_fits=False)
        if body is not None and body.template_id is not None:
            template = get_template(body.template_id)
            if template is None:
                raise HTTPException(404, f"Không tìm thấy mẫu phụ kiện {body.template_id!r}")
            templates = [template]
        else:
            templates = ACCESSORY_TEMPLATES
        fits = [
            fit_template_in_rect(
                item["length_mm"],
                item["width_mm"],
                template,
                item["rectangular_usable"],
            )
            for template in templates
        ]
        return {
            "remnant_id": item["id"],
            "rectangular_usable": item["rectangular_usable"],
            "fits": fits,
        }

    # Phục vụ giao diện web build sẵn khi chạy đóng gói desktop (STATIC_DIR).
    resolved_static = (
        Path(static_dir)
        if static_dir is not None
        else (Path(os.environ["STATIC_DIR"]) if os.getenv("STATIC_DIR") else None)
    )
    if resolved_static is not None and (resolved_static / "index.html").is_file():
        static_root = resolved_static.resolve()
        index_file = static_root / "index.html"

        @app.get("/{full_path:path}", include_in_schema=False)
        def serve_spa(full_path: str):
            if full_path.startswith("api/") or full_path == "api":
                raise HTTPException(404, "Not found")
            if full_path:
                candidate = (static_root / full_path).resolve()
                try:
                    candidate.relative_to(static_root)
                except ValueError:
                    raise HTTPException(404, "Not found")
                if candidate.is_file():
                    return FileResponse(candidate)
            return FileResponse(index_file)

    return app


app = create_app()
