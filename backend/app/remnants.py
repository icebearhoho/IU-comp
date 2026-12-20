"""Kho mảnh vải dư lưu SQLite và bộ thử rập phụ kiện ONE MORE LIFE trên vùng chữ nhật đã đo."""
import math
import sqlite3
import threading
import uuid
from datetime import datetime, timezone
from pathlib import Path

GAP = 1.001
EPS = 1e-6

ACCESSORY_TEMPLATES: list[dict] = [
    {
        "id": "card-sleeve",
        "name": "Bao thẻ vải",
        "description": "Hai tấm 80 × 105 mm, may ba cạnh. Mẫu thử trong hồ sơ S1.",
        "pieces": [{"id": "panel", "label": "Tấm thân", "w": 80, "h": 105, "quantity": 2}],
    },
    {
        "id": "coin-pouch",
        "name": "Ví xu dây rút",
        "description": "Hai tấm 120 × 150 mm và một dây 20 × 320 mm.",
        "pieces": [
            {"id": "body", "label": "Tấm thân", "w": 120, "h": 150, "quantity": 2},
            {"id": "strap", "label": "Dây rút", "w": 20, "h": 320, "quantity": 1},
        ],
    },
    {
        "id": "tote",
        "name": "Túi tote nhỏ",
        "description": "Hai tấm 300 × 340 mm. Dùng để thử trường hợp phần dư không đủ chỗ.",
        "pieces": [{"id": "body", "label": "Tấm thân", "w": 300, "h": 340, "quantity": 2}],
    },
]

_TEMPLATES_BY_ID = {t["id"]: t for t in ACCESSORY_TEMPLATES}


def get_template(template_id: str) -> dict | None:
    return _TEMPLATES_BY_ID.get(template_id)


def _now() -> str:
    return datetime.now(timezone.utc).isoformat()


def _prune_free_rects(rects: list[tuple[float, float, float, float]]) -> list[tuple[float, float, float, float]]:
    """Loại bỏ hình chữ nhật trống bị chứa hoàn toàn trong hình chữ nhật trống khác."""
    kept: list[tuple[float, float, float, float]] = []
    n = len(rects)
    for i in range(n):
        ax, ay, aw, ah = rects[i]
        ax2, ay2 = ax + aw, ay + ah
        contained = False
        for j in range(n):
            if i == j:
                continue
            bx, by, bw, bh = rects[j]
            if bx <= ax + EPS and by <= ay + EPS and bx + bw >= ax2 - EPS and by + bh >= ay2 - EPS:
                # Nếu bằng nhau hoàn toàn, chỉ giữ phần tử có chỉ số nhỏ hơn.
                if (
                    abs(bx - ax) <= EPS
                    and abs(by - ay) <= EPS
                    and abs(bw - aw) <= EPS
                    and abs(bh - ah) <= EPS
                    and j > i
                ):
                    continue
                contained = True
                break
        if not contained:
            kept.append(rects[i])
    return kept


def _split_free_rects(
    free_rects: list[tuple[float, float, float, float]],
    placed: tuple[float, float, float, float],
    sheet_l: float,
    sheet_w: float,
    gap: float = GAP,
) -> list[tuple[float, float, float, float]]:
    """Tách các vùng trống theo vùng cấm mở rộng (khe gap xung quanh mảnh vừa đặt)."""
    px, py, pw, ph = placed
    bx1 = max(0.0, px - gap)
    by1 = max(0.0, py - gap)
    bx2 = min(sheet_l, px + pw + gap)
    by2 = min(sheet_w, py + ph + gap)

    new_rects: list[tuple[float, float, float, float]] = []
    for fx, fy, fw, fh in free_rects:
        fx2, fy2 = fx + fw, fy + fh
        if bx2 <= fx + EPS or bx1 >= fx2 - EPS or by2 <= fy + EPS or by1 >= fy2 - EPS:
            new_rects.append((fx, fy, fw, fh))
            continue
        # Phía trái
        if bx1 > fx + EPS:
            new_rects.append((fx, fy, bx1 - fx, fh))
        # Phía phải
        if bx2 < fx2 - EPS:
            new_rects.append((bx2, fy, fx2 - bx2, fh))
        # Phía dưới
        if by1 > fy + EPS:
            new_rects.append((fx, fy, fw, by1 - fy))
        # Phía trên
        if by2 < fy2 - EPS:
            new_rects.append((fx, by2, fw, fy2 - by2))

    # Lọc bỏ các vùng quá nhỏ không ích gì
    new_rects = [r for r in new_rects if r[2] > EPS and r[3] > EPS]
    return _prune_free_rects(new_rects)


def _find_best_rect(
    free_rects: list[tuple[float, float, float, float]],
    w: float,
    h: float,
    strategy: str,
) -> tuple[float, float, float, float] | None:
    """Tìm vị trí đặt tốt nhất (xoay 0°/90°) theo chiến lược BSSF hoặc BL."""
    orientations = [(w, h)] if abs(w - h) <= EPS else [(w, h), (h, w)]
    best_score = None
    best_rect = None
    for fx, fy, fw, fh in free_rects:
        for ow, oh in orientations:
            if ow <= fw + EPS and oh <= fh + EPS:
                if strategy == "bssf":
                    short_side = min(fw - ow, fh - oh)
                    long_side = max(fw - ow, fh - oh)
                    score = (short_side, long_side, fy, fx)
                else:  # "bl"
                    score = (fy, fx, min(fw - ow, fh - oh))
                if best_score is None or score < best_score:
                    best_score = score
                    best_rect = (fx, fy, ow, oh)
    return best_rect


def _verify_rect_layout(
    placed: list[dict], length_mm: float, width_mm: float, min_gap: float = 1.0 - EPS
) -> bool:
    """Xác nhận mọi hình chữ nhật nằm trong biên và cách nhau >= 1 mm."""
    for item in placed:
        x, y, w, h = item["x"], item["y"], item["w"], item["h"]
        if x < -EPS or y < -EPS or x + w > length_mm + EPS or y + h > width_mm + EPS:
            return False
    n = len(placed)
    for i in range(n):
        a = placed[i]
        ax1, ay1, ax2, ay2 = a["x"], a["y"], a["x"] + a["w"], a["y"] + a["h"]
        for j in range(i + 1, n):
            b = placed[j]
            bx1, by1, bx2, by2 = b["x"], b["y"], b["x"] + b["w"], b["y"] + b["h"]
            dx = max(0.0, bx1 - ax2, ax1 - bx2)
            dy = max(0.0, by1 - ay2, ay1 - by2)
            if math.hypot(dx, dy) < min_gap:
                return False
    return True


def fit_template_in_rect(
    length_mm: float,
    width_mm: float,
    template: dict,
    rectangular_usable: bool,
) -> dict:
    """Xếp tối đa số bộ phụ kiện hoàn chỉnh vào hình chữ nhật [0, length_mm] × [0, width_mm]."""
    if not rectangular_usable:
        return {
            "template_id": template["id"],
            "template_name": template["name"],
            "products": 0,
            "pieces": [],
            "added_area_mm2": 0.0,
            "utilization": 0.0,
            "reason": "Chưa xác nhận vùng hình chữ nhật khả dụng",
        }

    # Mở rộng danh sách mảnh cho 1 bộ
    base_items: list[dict] = []
    for p in template["pieces"]:
        for _ in range(p["quantity"]):
            base_items.append(
                {
                    "piece_id": p["id"],
                    "label": p["label"],
                    "w": float(p["w"]),
                    "h": float(p["h"]),
                }
            )

    orderings = [
        sorted(base_items, key=lambda it: (it["w"] * it["h"], max(it["w"], it["h"])), reverse=True),
        sorted(base_items, key=lambda it: (max(it["w"], it["h"]), it["w"] * it["h"]), reverse=True),
    ]
    strategies = ("bssf", "bl")

    best_products = 0
    best_pieces: list[dict] = []
    max_products = 500  # giới hạn an toàn cho các mảnh dư lớn bất thường

    for ordered_items in orderings:
        for strategy in strategies:
            free_rects: list[tuple[float, float, float, float]] = [(0.0, 0.0, length_mm, width_mm)]
            placed_all: list[dict] = []
            products = 0

            while products < max_products:
                trial_free = list(free_rects)
                trial_placed: list[dict] = []
                ok = True
                for item in ordered_items:
                    pos = _find_best_rect(trial_free, item["w"], item["h"], strategy)
                    if pos is None:
                        ok = False
                        break
                    x, y, ow, oh = pos
                    trial_placed.append(
                        {
                            "product": products + 1,
                            "piece_id": item["piece_id"],
                            "label": item["label"],
                            "x": round(x, 3),
                            "y": round(y, 3),
                            "w": round(ow, 3),
                            "h": round(oh, 3),
                        }
                    )
                    trial_free = _split_free_rects(trial_free, pos, length_mm, width_mm, GAP)
                if not ok:
                    break
                # Chỉ giữ bộ khi đủ định mức và thoả kiểm tra hình học
                candidate_all = placed_all + trial_placed
                if not _verify_rect_layout(candidate_all, length_mm, width_mm):
                    break
                free_rects = trial_free
                placed_all = candidate_all
                products += 1

            if products > best_products:
                best_products = products
                best_pieces = placed_all

    total_area = length_mm * width_mm
    added_area = sum(p["w"] * p["h"] for p in best_pieces)
    return {
        "template_id": template["id"],
        "template_name": template["name"],
        "products": best_products,
        "pieces": best_pieces,
        "added_area_mm2": round(added_area, 3),
        "utilization": round(added_area / total_area, 6) if total_area > 0 else 0.0,
        "reason": None
        if best_products > 0
        else "Không đủ chỗ để cắt đủ 1 bộ hoàn chỉnh (khe tối thiểu 1,001 mm)",
    }


def _match_summaries(length_mm: float, width_mm: float, rectangular_usable: bool) -> list[dict]:
    summaries = []
    for template in ACCESSORY_TEMPLATES:
        fit = fit_template_in_rect(length_mm, width_mm, template, rectangular_usable)
        summaries.append(
            {
                "template_id": fit["template_id"],
                "template_name": fit["template_name"],
                "products": fit["products"],
                "added_area_mm2": fit["added_area_mm2"],
                "utilization": fit["utilization"],
                "reason": fit["reason"],
            }
        )
    return summaries


class RemnantStore:
    def __init__(self, db_path: Path):
        self.db_path = db_path
        self.db_path.parent.mkdir(parents=True, exist_ok=True)
        self.lock = threading.Lock()
        self._init_db()

    def _connect(self) -> sqlite3.Connection:
        conn = sqlite3.connect(self.db_path, timeout=10)
        conn.row_factory = sqlite3.Row
        return conn

    def _init_db(self) -> None:
        with self.lock, self._connect() as conn:
            conn.execute(
                """
                CREATE TABLE IF NOT EXISTS remnants (
                    id TEXT PRIMARY KEY,
                    label TEXT NOT NULL,
                    material TEXT NOT NULL,
                    color TEXT NOT NULL,
                    length_mm REAL NOT NULL,
                    width_mm REAL NOT NULL,
                    status TEXT NOT NULL,
                    measurement_confirmed INTEGER NOT NULL,
                    rectangular_usable INTEGER NOT NULL,
                    job_id TEXT,
                    notes TEXT,
                    created_at TEXT NOT NULL,
                    updated_at TEXT NOT NULL
                )
                """
            )
            conn.commit()

    def _row_to_dict(self, row: sqlite3.Row, include_fits: bool = False) -> dict:
        length_mm = float(row["length_mm"])
        width_mm = float(row["width_mm"])
        rectangular_usable = bool(row["rectangular_usable"])
        data = {
            "id": row["id"],
            "label": row["label"],
            "material": row["material"],
            "color": row["color"],
            "length_mm": length_mm,
            "width_mm": width_mm,
            "area_mm2": round(length_mm * width_mm, 3),
            "status": row["status"],
            "measurement_confirmed": bool(row["measurement_confirmed"]),
            "rectangular_usable": rectangular_usable,
            "job_id": row["job_id"],
            "notes": row["notes"],
            "created_at": row["created_at"],
            "updated_at": row["updated_at"],
        }
        if include_fits:
            fits = [
                fit_template_in_rect(length_mm, width_mm, t, rectangular_usable)
                for t in ACCESSORY_TEMPLATES
            ]
            data["fits"] = fits
            data["matches"] = [
                {
                    "template_id": f["template_id"],
                    "template_name": f["template_name"],
                    "products": f["products"],
                    "added_area_mm2": f["added_area_mm2"],
                    "utilization": f["utilization"],
                    "reason": f["reason"],
                }
                for f in fits
            ]
        else:
            data["matches"] = _match_summaries(length_mm, width_mm, rectangular_usable)
        return data

    def create(self, payload: dict) -> dict:
        remnant_id = uuid.uuid4().hex
        ts = _now()
        with self.lock, self._connect() as conn:
            conn.execute(
                """
                INSERT INTO remnants (
                    id, label, material, color, length_mm, width_mm, status,
                    measurement_confirmed, rectangular_usable, job_id, notes,
                    created_at, updated_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    remnant_id,
                    payload["label"],
                    payload["material"],
                    payload["color"],
                    float(payload["length_mm"]),
                    float(payload["width_mm"]),
                    payload["status"],
                    1 if payload["measurement_confirmed"] else 0,
                    1 if payload["rectangular_usable"] else 0,
                    payload.get("job_id"),
                    payload.get("notes"),
                    ts,
                    ts,
                ),
            )
            conn.commit()
            row = conn.execute("SELECT * FROM remnants WHERE id = ?", (remnant_id,)).fetchone()
        return self._row_to_dict(row, include_fits=True)

    def list(
        self,
        status: str | None = None,
        q: str | None = None,
        job_id: str | None = None,
    ) -> list[dict]:
        clauses: list[str] = []
        params: list = []
        if status:
            clauses.append("status = ?")
            params.append(status)
        if job_id:
            clauses.append("job_id = ?")
            params.append(job_id)
        if q:
            like = f"%{q.strip()}%"
            clauses.append("(label LIKE ? OR material LIKE ? OR color LIKE ? OR COALESCE(notes, '') LIKE ?)")
            params.extend([like, like, like, like])
        where = f"WHERE {' AND '.join(clauses)}" if clauses else ""
        sql = f"SELECT * FROM remnants {where} ORDER BY created_at DESC"
        with self.lock, self._connect() as conn:
            rows = conn.execute(sql, params).fetchall()
        return [self._row_to_dict(row, include_fits=False) for row in rows]

    def get(self, remnant_id: str, include_fits: bool = True) -> dict | None:
        with self.lock, self._connect() as conn:
            row = conn.execute("SELECT * FROM remnants WHERE id = ?", (remnant_id,)).fetchone()
        if row is None:
            return None
        return self._row_to_dict(row, include_fits=include_fits)

    def update(self, remnant_id: str, patch: dict) -> dict | None:
        if not patch:
            return self.get(remnant_id, include_fits=True)
        allowed = {
            "label",
            "material",
            "color",
            "length_mm",
            "width_mm",
            "status",
            "measurement_confirmed",
            "rectangular_usable",
            "job_id",
            "notes",
        }
        sets: list[str] = []
        params: list = []
        for key, value in patch.items():
            if key not in allowed:
                continue
            if key in ("measurement_confirmed", "rectangular_usable"):
                value = 1 if value else 0
            elif key in ("length_mm", "width_mm"):
                value = float(value)
            sets.append(f"{key} = ?")
            params.append(value)
        if not sets:
            return self.get(remnant_id, include_fits=True)
        sets.append("updated_at = ?")
        params.append(_now())
        params.append(remnant_id)
        with self.lock, self._connect() as conn:
            cur = conn.execute(
                f"UPDATE remnants SET {', '.join(sets)} WHERE id = ?",
                params,
            )
            conn.commit()
            if cur.rowcount == 0:
                return None
            row = conn.execute("SELECT * FROM remnants WHERE id = ?", (remnant_id,)).fetchone()
        return self._row_to_dict(row, include_fits=True)

    def delete(self, remnant_id: str) -> bool:
        with self.lock, self._connect() as conn:
            cur = conn.execute("DELETE FROM remnants WHERE id = ?", (remnant_id,))
            conn.commit()
            return cur.rowcount > 0
