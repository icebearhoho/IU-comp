"""Kiểm tra dữ liệu đầu vào theo giới hạn của đề thi."""
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, model_validator

from solver.checker import area


class Strict(BaseModel):
    model_config = ConfigDict(extra="forbid", allow_inf_nan=False)


class Piece(Strict):
    id: str = Field(min_length=1)
    quantity: int = Field(ge=1, strict=True)
    vertices: list[tuple[float, float]] | None = Field(default=None, min_length=3, max_length=256)
    radius: int | None = Field(default=None, ge=1, strict=True)

    @model_validator(mode="after")
    def check_shape(self):
        if (self.vertices is None) == (self.radius is None):
            raise ValueError("mỗi mảnh cần đúng một trong hai: vertices hoặc radius")
        # Chưa kiểm tra cạnh tự cắt: đề đã cam kết đa giác đơn.
        if self.vertices is not None and area({"vertices": self.vertices}) <= 0:
            raise ValueError("đa giác phải có diện tích > 0 và đỉnh ngược chiều kim đồng hồ")
        return self


class Instance(Strict):
    L: int = Field(gt=0, strict=True)
    W: int = Field(gt=0, strict=True)
    pieces: list[Piece] = Field(min_length=1, max_length=30)

    @model_validator(mode="after")
    def check_set(self):
        ids = [p.id for p in self.pieces]
        if len(ids) != len(set(ids)):
            raise ValueError("id của các loại mảnh bị trùng")
        if sum(p.quantity for p in self.pieces) > 40:
            raise ValueError("một bộ có tối đa 40 mảnh")
        return self


class JobRequest(Strict):
    instance: Instance
    mode: Literal["baseline", "optimized"] = "baseline"
    time_limit_s: float = Field(default=60, ge=5, le=120)
    seed: int = 42
    label: str | None = Field(default=None, max_length=200)


RemnantStatus = Literal["available", "reserved", "used"]


class RemnantCreate(Strict):
    # Web Digital Fabric Passport fields (name, location, length, width, source)
    # and Mobile fields (label, length_mm, width_mm, status, measurement_confirmed, rectangular_usable, job_id, notes)
    name: str | None = Field(default=None, min_length=1, max_length=120)
    label: str | None = Field(default=None, min_length=1, max_length=120)
    material: str = Field(min_length=1, max_length=100)
    color: str = Field(default="", max_length=80)
    location: str = Field(default="", max_length=100)
    length: float | None = Field(default=None, gt=0, le=6000)
    length_mm: float | None = Field(default=None, gt=0, le=6000)
    width: float | None = Field(default=None, gt=0, le=1500)
    width_mm: float | None = Field(default=None, gt=0, le=1500)
    source: str = Field(default="", max_length=200)
    status: RemnantStatus = "available"
    measurement_confirmed: bool | None = None
    rectangular_usable: bool | None = None
    job_id: str | None = Field(default=None, max_length=64)
    notes: str | None = Field(default=None, max_length=500)

    @model_validator(mode="after")
    def normalize_aliases(self):
        resolved_name = (self.name or self.label or "").strip()
        if not resolved_name:
            raise ValueError("cần cung cấp name hoặc label")
        resolved_length = self.length if self.length is not None else self.length_mm
        resolved_width = self.width if self.width is not None else self.width_mm
        if resolved_length is None or resolved_width is None:
            raise ValueError("cần cung cấp length/width (hoặc length_mm/width_mm)")
        is_web_payload = self.name is not None or self.length is not None or self.width is not None
        self.name = resolved_name
        self.label = resolved_name
        self.length = float(resolved_length)
        self.length_mm = float(resolved_length)
        self.width = float(resolved_width)
        self.width_mm = float(resolved_width)
        if self.measurement_confirmed is None:
            self.measurement_confirmed = True if is_web_payload else False
        if self.rectangular_usable is None:
            self.rectangular_usable = True if is_web_payload else False
        if not self.source and self.job_id:
            self.source = self.job_id
        return self


class RemnantUpdate(Strict):
    name: str | None = Field(default=None, min_length=1, max_length=120)
    label: str | None = Field(default=None, min_length=1, max_length=120)
    material: str | None = Field(default=None, min_length=1, max_length=100)
    color: str | None = Field(default=None, max_length=80)
    location: str | None = Field(default=None, max_length=100)
    length: float | None = Field(default=None, gt=0, le=6000)
    length_mm: float | None = Field(default=None, gt=0, le=6000)
    width: float | None = Field(default=None, gt=0, le=1500)
    width_mm: float | None = Field(default=None, gt=0, le=1500)
    source: str | None = Field(default=None, max_length=200)
    status: RemnantStatus | None = None
    measurement_confirmed: bool | None = None
    rectangular_usable: bool | None = None
    job_id: str | None = Field(default=None, max_length=64)
    notes: str | None = Field(default=None, max_length=500)

    def to_normalized_patch(self) -> dict:
        raw = self.model_dump(mode="json", exclude_unset=True)
        out: dict = {}
        if "name" in raw or "label" in raw:
            val = raw.get("name") if raw.get("name") is not None else raw.get("label")
            if val is not None:
                out["name"] = val.strip()
        if "length" in raw or "length_mm" in raw:
            val = raw.get("length") if raw.get("length") is not None else raw.get("length_mm")
            if val is not None:
                out["length"] = float(val)
        if "width" in raw or "width_mm" in raw:
            val = raw.get("width") if raw.get("width") is not None else raw.get("width_mm")
            if val is not None:
                out["width"] = float(val)
        for key in (
            "material",
            "color",
            "location",
            "source",
            "status",
            "measurement_confirmed",
            "rectangular_usable",
            "job_id",
            "notes",
        ):
            if key in raw:
                out[key] = raw[key]
        return out


class RemnantFitRequest(Strict):
    template_id: str | None = None
