"""Test kho mảnh vải dư (SQLite — Web Passport & Mobile), /input, /accessory-templates và thử rập phụ kiện."""
import math
import time

from fastapi.testclient import TestClient

from app.main import create_app

SAMPLE_JOB = {
    "instance": {
        "L": 6000,
        "W": 1500,
        "pieces": [
            {"id": "R1", "quantity": 2, "vertices": [[0, 0], [60, 0], [60, 80], [0, 80]]},
            {"id": "C1", "quantity": 1, "radius": 50},
        ],
    },
    "mode": "optimized",
    "time_limit_s": 60,
    "label": "de-bai-vi-du.json",
}


def _assert_valid_rect_fit(pieces: list[dict], length_mm: float, width_mm: float) -> None:
    eps = 1e-6
    for p in pieces:
        assert p["x"] >= -eps and p["y"] >= -eps
        assert p["x"] + p["w"] <= length_mm + eps
        assert p["y"] + p["h"] <= width_mm + eps
    for i in range(len(pieces)):
        a = pieces[i]
        ax1, ay1, ax2, ay2 = a["x"], a["y"], a["x"] + a["w"], a["y"] + a["h"]
        for j in range(i + 1, len(pieces)):
            b = pieces[j]
            bx1, by1, bx2, by2 = b["x"], b["y"], b["x"] + b["w"], b["y"] + b["h"]
            dx = max(0.0, bx1 - ax2, ax1 - bx2)
            dy = max(0.0, by1 - ay2, ay1 - by2)
            assert math.hypot(dx, dy) >= 1.0 - eps


def test_remnant_inventory_persists_and_used_is_terminal(tmp_path):
    client = TestClient(create_app(tmp_path))
    body = dict(name="Denim A", material="Denim", color="Blue", location="A1", length=170, width=110, source="job1")
    assert client.post("/api/v1/remnants", json={**body, "length": 0}).status_code == 422
    row = client.post("/api/v1/remnants", json=body).json()
    path = "/api/v1/remnants/" + row["id"]
    assert row["status"] == "available"
    assert client.patch(path, json={"status": "reserved"}).json()["status"] == "reserved"
    restarted = TestClient(create_app(tmp_path))
    assert restarted.get(path).json()["status"] == "reserved"
    assert restarted.patch(path, json={"status": "used"}).json()["status"] == "used"
    assert restarted.patch(path, json={"status": "available"}).status_code == 409
    assert restarted.get("/api/v1/remnants/unknown").status_code == 404


def test_job_input_endpoint(tmp_path):
    client = TestClient(create_app(tmp_path))
    resp = client.post("/api/v1/jobs", json=SAMPLE_JOB)
    assert resp.status_code == 201
    job_id = resp.json()["job_id"]
    for _ in range(200):
        if client.get(f"/api/v1/jobs/{job_id}").json()["status"] in ("succeeded", "failed"):
            break
        time.sleep(0.05)

    inp = client.get(f"/api/v1/jobs/{job_id}/input")
    assert inp.status_code == 200
    assert inp.json() == SAMPLE_JOB["instance"]
    assert client.get("/api/v1/jobs/" + "0" * 32 + "/input").status_code == 404


def test_accessory_templates(tmp_path):
    client = TestClient(create_app(tmp_path))
    resp = client.get("/api/v1/accessory-templates")
    assert resp.status_code == 200
    ids = [t["id"] for t in resp.json()["templates"]]
    assert ids == ["card-sleeve", "coin-pouch", "tote"]


def test_remnant_crud_and_sqlite_persistence_mobile_schema(tmp_path):
    app1 = create_app(tmp_path)
    client1 = TestClient(app1)

    created = client1.post(
        "/api/v1/remnants",
        json={
            "label": "Mảnh dư cuối tấm #1",
            "material": "Cotton",
            "color": "Indigo",
            "length_mm": 280,
            "width_mm": 240,
            "status": "available",
            "measurement_confirmed": True,
            "rectangular_usable": True,
            "notes": "Fixture thử nghiệm",
        },
    )
    assert created.status_code == 201, created.text
    rid = created.json()["id"]
    assert created.json()["area_mm2"] == 67200.0
    assert created.json()["name"] == "Mảnh dư cuối tấm #1"
    assert created.json()["length"] == 280.0
    assert created.json()["width"] == 240.0
    assert len(created.json()["matches"]) == 3

    listed = client1.get("/api/v1/remnants", params={"status": "available", "q": "Cotton"})
    assert listed.status_code == 200
    assert len(listed.json()) == 1
    assert listed.json()[0]["id"] == rid

    assert client1.get("/api/v1/remnants", params={"status": "used"}).json() == []

    # Recreate app from the same data_dir to verify SQLite persistence across restarts.
    app2 = create_app(tmp_path)
    client2 = TestClient(app2)
    detail = client2.get(f"/api/v1/remnants/{rid}")
    assert detail.status_code == 200
    assert detail.json()["label"] == "Mảnh dư cuối tấm #1"
    assert len(detail.json()["fits"]) == 3

    patched = client2.patch(
        f"/api/v1/remnants/{rid}",
        json={"status": "reserved", "notes": "Đã giữ cho xưởng phụ kiện"},
    )
    assert patched.status_code == 200
    assert patched.json()["status"] == "reserved"
    assert patched.json()["notes"] == "Đã giữ cho xưởng phụ kiện"

    deleted = client2.delete(f"/api/v1/remnants/{rid}")
    assert deleted.status_code == 204
    assert client2.get(f"/api/v1/remnants/{rid}").status_code == 404
    assert client2.delete(f"/api/v1/remnants/{rid}").status_code == 404


def test_fit_confirmed_remnant_card_sleeve_and_tote(tmp_path):
    client = TestClient(create_app(tmp_path))
    rid = client.post(
        "/api/v1/remnants",
        json={
            "label": "Đủ chỗ bao thẻ",
            "material": "Canvas",
            "color": "Kem",
            "length_mm": 280,
            "width_mm": 240,
            "measurement_confirmed": True,
            "rectangular_usable": True,
        },
    ).json()["id"]

    res = client.post(f"/api/v1/remnants/{rid}/fit")
    assert res.status_code == 200
    fits = {f["template_id"]: f for f in res.json()["fits"]}

    card = fits["card-sleeve"]
    assert card["products"] >= 2
    assert len(card["pieces"]) == card["products"] * 2
    _assert_valid_rect_fit(card["pieces"], 280, 240)

    tote = fits["tote"]
    assert tote["products"] == 0
    assert tote["pieces"] == []
    assert tote["reason"]

    single = client.post(f"/api/v1/remnants/{rid}/fit", json={"template_id": "card-sleeve"})
    assert single.status_code == 200
    assert len(single.json()["fits"]) == 1
    assert client.post(f"/api/v1/remnants/{rid}/fit", json={"template_id": "nope"}).status_code == 404


def test_fit_unconfirmed_remnant_returns_zero(tmp_path):
    client = TestClient(create_app(tmp_path))
    rid = client.post(
        "/api/v1/remnants",
        json={
            "label": "Chưa xác nhận vùng chữ nhật",
            "material": "Denim",
            "color": "Xanh",
            "length_mm": 1000,
            "width_mm": 1000,
            "measurement_confirmed": True,
            "rectangular_usable": False,
        },
    ).json()["id"]

    res = client.post(f"/api/v1/remnants/{rid}/fit")
    assert res.status_code == 200
    assert res.json()["rectangular_usable"] is False
    for fit in res.json()["fits"]:
        assert fit["products"] == 0
        assert fit["pieces"] == []
        assert "Chưa xác nhận" in fit["reason"]


def test_spa_static_serving(tmp_path):
    static = tmp_path / "web"
    static.mkdir()
    (static / "index.html").write_text("<html><title>ONE MORE</title></html>", encoding="utf-8")
    (static / "hello.txt").write_text("world", encoding="utf-8")

    client = TestClient(create_app(tmp_path / "data", static_dir=static))
    assert client.get("/").status_code == 200
    assert "ONE MORE" in client.get("/").text
    assert "ONE MORE" in client.get("/kho-vai").text
    assert client.get("/hello.txt").text == "world"
    assert client.get("/api/v1/does-not-exist").status_code == 404
