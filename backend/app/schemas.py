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
    label: str = Field(min_length=1, max_length=120)
    material: str = Field(min_length=1, max_length=80)
    color: str = Field(min_length=1, max_length=60)
    length_mm: float = Field(gt=0, le=50000)
    width_mm: float = Field(gt=0, le=50000)
    status: RemnantStatus = "available"
    measurement_confirmed: bool = False
    rectangular_usable: bool = False
    job_id: str | None = Field(default=None, max_length=64)
    notes: str | None = Field(default=None, max_length=500)


class RemnantUpdate(Strict):
    label: str | None = Field(default=None, min_length=1, max_length=120)
    material: str | None = Field(default=None, min_length=1, max_length=80)
    color: str | None = Field(default=None, min_length=1, max_length=60)
    length_mm: float | None = Field(default=None, gt=0, le=50000)
    width_mm: float | None = Field(default=None, gt=0, le=50000)
    status: RemnantStatus | None = None
    measurement_confirmed: bool | None = None
    rectangular_usable: bool | None = None
    job_id: str | None = Field(default=None, max_length=64)
    notes: str | None = Field(default=None, max_length=500)


class RemnantFitRequest(Strict):
    template_id: str | None = None
