"""ONE MORE Windows Desktop launcher.

Runs the FastAPI backend + bundled React web app in a single native Edge WebView2
window, and serves the same API over LAN (default port 8000) for the Android app.
"""
import os
import socket
import sys
import threading
import time
import urllib.error
import urllib.request
from pathlib import Path

# PyInstaller --windowed leaves stdout/stderr as None, which breaks uvicorn's TTY logging check.
if sys.stdout is None:
    sys.stdout = open(os.devnull, "w", encoding="utf-8")
if sys.stderr is None:
    sys.stderr = open(os.devnull, "w", encoding="utf-8")


def _is_frozen() -> bool:
    return bool(getattr(sys, "frozen", False))


def _ensure_backend_path() -> None:
    if not _is_frozen():
        backend_dir = Path(__file__).resolve().parent.parent / "backend"
        if str(backend_dir) not in sys.path:
            sys.path.insert(0, str(backend_dir))


# CRITICAL: Handle solver subprocess invocation before importing webview/uvicorn.
if len(sys.argv) >= 2 and sys.argv[1] == "--run-solver":
    _ensure_backend_path()
    sys.argv = ["solver.cli"] + sys.argv[2:]
    from solver.cli import main as solver_main

    solver_main()
    raise SystemExit(0)


import uvicorn  # noqa: E402


def _pick_port(preferred: int = 8000) -> int:
    for port in (preferred, 0):
        with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as sock:
            sock.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
            try:
                sock.bind(("0.0.0.0", port))
                return sock.getsockname()[1]
            except OSError:
                continue
    raise RuntimeError("Không tìm được cổng mạng trống để khởi động máy chủ.")


def _wait_for_health(url: str, timeout_s: float = 10.0) -> bool:
    deadline = time.monotonic() + timeout_s
    while time.monotonic() < deadline:
        try:
            with urllib.request.urlopen(url, timeout=1.0) as resp:
                if resp.status == 200:
                    return True
        except (urllib.error.URLError, TimeoutError, OSError):
            time.sleep(0.1)
    return False


def _resolve_paths() -> tuple[Path, Path, str | None]:
    if _is_frozen():
        bundle_dir = Path(getattr(sys, "_MEIPASS", Path(sys.executable).resolve().parent))
        static_dir = bundle_dir / "frontend_dist"
        default_data = Path(os.getenv("LOCALAPPDATA", str(Path.home()))) / "ONE MORE" / "data"
        data_dir = Path(os.getenv("DATA_DIR") or default_data)
        solver_cmd = f'"{Path(sys.executable).as_posix()}" --run-solver'
    else:
        repo_root = Path(__file__).resolve().parent.parent
        static_dir = repo_root / "frontend" / "dist"
        data_dir = Path(os.getenv("DATA_DIR") or (repo_root / "backend" / "data"))
        solver_cmd = None
    return static_dir, data_dir, solver_cmd


def main() -> None:
    _ensure_backend_path()
    from app.main import create_app

    headless = "--headless" in sys.argv[1:]
    static_dir, data_dir, solver_cmd = _resolve_paths()
    port = _pick_port(8000)

    fastapi_app = create_app(data_dir=data_dir, solver_cmd=solver_cmd, static_dir=static_dir)
    config = uvicorn.Config(
        fastapi_app,
        host="0.0.0.0",
        port=port,
        log_level="warning",
        log_config=None,
        access_log=False,
    )
    server = uvicorn.Server(config)
    thread = threading.Thread(target=server.run, daemon=True)
    thread.start()

    base_url = f"http://127.0.0.1:{port}"
    if not _wait_for_health(f"{base_url}/api/v1/health", timeout_s=10.0):
        server.should_exit = True
        raise RuntimeError(f"Máy chủ ONE MORE không phản hồi tại {base_url}/api/v1/health")

    if headless:
        print(f"READY {base_url}", flush=True)
        try:
            while thread.is_alive():
                time.sleep(0.25)
        except KeyboardInterrupt:
            pass
        finally:
            server.should_exit = True
            thread.join(timeout=3.0)
        return

    import webview

    window = webview.create_window(
        "ONE MORE — Giác sơ đồ & Tái sử dụng vải dư",
        f"{base_url}/",
        width=1360,
        height=860,
        min_size=(960, 640),
    )

    def _on_closed() -> None:
        server.should_exit = True

    window.events.closed += _on_closed
    try:
        webview.start(gui="edgechromium")
    finally:
        server.should_exit = True
        thread.join(timeout=3.0)


if __name__ == "__main__":
    main()
