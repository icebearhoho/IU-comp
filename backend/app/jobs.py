"""Mỗi job một thư mục; một worker chạy CLI ở tiến trình con, mỗi lúc một job."""
import json
import logging
import os
import re
import shlex
import subprocess
import sys
import threading
import time
import uuid
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
from pathlib import Path

from solver.checker import area, upper_bound, validate
from solver.one_more import VERSION

from .schemas import JobRequest

BACKEND_DIR = Path(__file__).resolve().parent.parent
logger = logging.getLogger(__name__)


def now() -> str:
    return datetime.now(timezone.utc).isoformat()


class JobStore:
    def __init__(self, root: Path, solver_cmd: str | None = None):
        self.root = root
        self.root.mkdir(parents=True, exist_ok=True)
        # Lệnh: <solver_cmd> input.json output.json --time-limit N --mode M --seed S
        self.solver_cmd = (
            shlex.split(solver_cmd) if solver_cmd else [sys.executable, "-m", "solver.cli"]
        )
        self.solver_version = VERSION if (not solver_cmd or "--run-solver" in solver_cmd) else "custom"
        self.lock = threading.Lock()
        self.pool = ThreadPoolExecutor(max_workers=1)
        self._fail_interrupted()

    def create(self, request: JobRequest) -> dict:
        job_id = uuid.uuid4().hex
        folder = self.root / job_id
        folder.mkdir()
        instance = request.instance.model_dump(mode="json", exclude_none=True)
        (folder / "input.json").write_text(json.dumps(instance), encoding="utf-8")
        job = {
            "job_id": job_id, "status": "queued", "mode": request.mode, "label": request.label,
            "created_at": now(), "started_at": None, "finished_at": None,
            "progress": None, "best_n": None, "metrics": None, "errors": [], "error": None,
            "solver_version": self.solver_version,
            "time_limit_s": request.time_limit_s, "seed": request.seed,
        }
        self._save(job)
        self.pool.submit(self._run, dict(job), instance)
        return job

    def get(self, job_id: str) -> dict | None:
        if not re.fullmatch(r"[0-9a-f]{32}", job_id):
            return None
        path = self.root / job_id / "status.json"
        with self.lock:
            if not path.exists():
                return None
            return json.loads(path.read_text(encoding="utf-8"))

    def list(self) -> list[dict]:
        """Job mới nhất đứng đầu."""
        with self.lock:
            jobs = [
                json.loads(p.read_text(encoding="utf-8"))
                for p in self.root.glob("*/status.json")
            ]
        return sorted(jobs, key=lambda job: job["created_at"], reverse=True)

    def input_path(self, job_id: str) -> Path:
        return self.root / job_id / "input.json"

    def placements_path(self, job_id: str) -> Path:
        return self.root / job_id / "placements.json"

    def _save(self, job: dict) -> None:
        folder = self.root / job["job_id"]
        tmp = folder / "status.tmp"
        with self.lock:
            tmp.write_text(json.dumps(job), encoding="utf-8")
            os.replace(tmp, folder / "status.json")

    def _fail_interrupted(self) -> None:
        for job in self.list():
            if job["status"] in ("queued", "running"):
                job.update(
                    status="failed", finished_at=now(),
                    error="Server khởi động lại khi job chưa xong",
                )
                self._save(job)

    def _run(self, job: dict, instance: dict) -> None:
        folder = self.root / job["job_id"]
        candidate = folder / "candidate.json"
        limit = job["time_limit_s"]
        job.update(status="running", started_at=now())
        self._save(job)
        start = time.monotonic()
        try:
            command = self.solver_cmd + [
                str(folder / "input.json"), str(candidate),
                "--time-limit", str(limit - 2),  # chừa thời gian để bộ giải ghi file
                "--mode", job["mode"], "--seed", str(job["seed"]),
            ]
            code = None  # vẫn là None nếu quá hạn
            with open(folder / "solver.log", "wb") as log:
                try:
                    code = subprocess.run(
                        command,
                        cwd=BACKEND_DIR if BACKEND_DIR.exists() else None,
                        stdout=log,
                        stderr=log,
                        timeout=limit,
                        creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0),
                    ).returncode
                except subprocess.TimeoutExpired:
                    pass
            runtime = round(time.monotonic() - start, 3)
            # Quá hạn vẫn dùng nghiệm cuối cùng bộ giải đã lưu, nếu có.
            if code is None and not candidate.exists():
                raise RuntimeError(f"Bộ giải chạy quá {limit:g} giây và chưa lưu nghiệm nào")
            if code not in (None, 0):
                raise RuntimeError(f"Bộ giải thoát với mã {code}")
            placements = json.loads(candidate.read_text(encoding="utf-8"))["placements"]
            report = validate(instance, placements)
            if report["valid"]:
                os.replace(candidate, folder / "placements.json")  # chỉ công bố khi đạt
                job.update(
                    status="succeeded", best_n=report["n"],
                    metrics=self._metrics(instance, report["n"], runtime),
                )
            else:
                job.update(
                    status="failed", errors=report["errors"],
                    # Web chỉ hiện error, nên kèm luôn lỗi đầu tiên.
                    error=f"Kết quả không đạt kiểm tra nội bộ: {report['errors'][0]}",
                )
        except RuntimeError as exc:  # câu đã viết sẵn cho người dùng
            job.update(status="failed", error=str(exc))
        except Exception:  # job nào lỗi cũng phải có trạng thái cuối
            logger.exception("Job %s lỗi", job["job_id"])  # chi tiết chỉ ghi ở server
            job.update(status="failed", error="Không chạy được bộ giải hoặc không đọc được kết quả")
        job["finished_at"] = now()
        self._save(job)

    @staticmethod
    def _metrics(instance: dict, n: int, runtime: float) -> dict:
        set_area = sum(p["quantity"] * area(p) for p in instance["pieces"])
        fabric = instance["L"] * instance["W"]
        return {
            "n": n,
            "wa": fabric - n * set_area,
            "utilization": n * set_area / fabric,
            "runtime_s": runtime,
            "valid": True,
            "upper_bound": upper_bound(instance),
        }
