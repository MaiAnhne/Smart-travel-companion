from datetime import timedelta

import pytest
from fastapi.testclient import TestClient

from app.core.security import create_access_token
from app.main import app
from app.models.user import fake_users_db
from app.routers.trips import fake_db as fake_trips_db


@pytest.fixture(autouse=True)
def clear_in_memory_dbs():
    fake_users_db.clear()
    fake_trips_db.clear()
    yield
    fake_users_db.clear()
    fake_trips_db.clear()


client = TestClient(app)


def _signup(
    email: str = "alice@example.com",
    password: str = "secret123",
    full_name: str = "Alice Nguyen",
):
    return client.post(
        "/auth/signup",
        json={
            "full_name": full_name,
            "email": email,
            "password": password,
        },
    )


def _auth_headers(token: str) -> dict[str, str]:
    return {"Authorization": f"Bearer {token}"}


def _register_and_login(email: str = "alice@example.com", full_name: str = "Alice Nguyen"):
    assert _signup(email=email, full_name=full_name).status_code == 201
    response = client.post("/auth/login", json={"email": email, "password": "secret123"})
    assert response.status_code == 200
    return response.json()["access_token"]


def test_public_routes_accessible_without_token():
    assert client.get("/").status_code == 200
    assert client.get("/health").status_code == 200
    assert client.get("/openapi.json").status_code == 200
    assert client.get("/docs").status_code == 200


def test_protected_routes_require_jwt_middleware():
    res_trips = client.get("/trips")
    assert res_trips.status_code == 401
    assert res_trips.headers.get("www-authenticate") == "Bearer"

    res_create = client.post(
        "/trips",
        json={
            "name": "Da Nang Trip",
            "destination": "Da Nang",
            "start_date": "2026-12-20",
            "end_date": "2026-12-25",
            "budget": 5000000,
        },
    )
    assert res_create.status_code == 401

    res_me = client.get("/auth/me")
    assert res_me.status_code == 401


def test_cors_headers_present_on_middleware_401_response():
    res = client.get("/trips", headers={"Origin": "http://localhost:3000"})
    assert res.status_code == 401
    assert res.headers.get("access-control-allow-origin") == "http://localhost:3000"


def test_invalid_and_expired_tokens_rejected():
    res_bad_scheme = client.get("/trips", headers={"Authorization": "Basic abc123"})
    assert res_bad_scheme.status_code == 401

    res_bad_token = client.get("/trips", headers=_auth_headers("not.a.jwt"))
    assert res_bad_token.status_code == 401

    signup_res = _signup()
    user_id = signup_res.json()["id"]
    expired_token = create_access_token(
        subject=user_id,
        expires_delta=timedelta(seconds=-5),
    )
    res_expired = client.get("/trips", headers=_auth_headers(expired_token))
    assert res_expired.status_code == 401
    assert "hết hạn" in res_expired.json()["detail"]

    unknown_user_token = create_access_token(subject=9999)
    res_unknown = client.get("/trips", headers=_auth_headers(unknown_user_token))
    assert res_unknown.status_code == 401


def test_signup_duplicate_and_validation():
    res = _signup(email="  Alice@Example.com  ")
    assert res.status_code == 201
    body = res.json()
    assert body["email"] == "alice@example.com"
    assert "access_token" not in body
    assert "password_hash" not in body
    assert client.get("/auth/me").status_code == 401
    assert fake_users_db[0]["password_hash"] != "secret123"

    dup_res = _signup(email="alice@example.com")
    assert dup_res.status_code == 409

    bad_email = _signup(email="not-an-email")
    assert bad_email.status_code == 422

    short_pw = _signup(email="bob@example.com", password="123")
    assert short_pw.status_code == 422


def test_login_and_me_flow():
    _signup(email="bob@example.com", password="mypassword", full_name="Bob Tran")

    wrong_pw = client.post(
        "/auth/login",
        json={"email": "bob@example.com", "password": "wrong"},
    )
    assert wrong_pw.status_code == 401

    ok_login = client.post(
        "/auth/login",
        json={"email": " BOB@example.com ", "password": "mypassword"},
    )
    assert ok_login.status_code == 200
    token = ok_login.json()["access_token"]

    me_res = client.get("/auth/me", headers=_auth_headers(token))
    assert me_res.status_code == 200
    assert me_res.json()["email"] == "bob@example.com"
    assert me_res.json()["full_name"] == "Bob Tran"

    fake_users_db[0]["is_active"] = False
    inactive_login = client.post(
        "/auth/login",
        json={"email": "bob@example.com", "password": "mypassword"},
    )
    assert inactive_login.status_code == 403

    inactive_me = client.get("/auth/me", headers=_auth_headers(token))
    assert inactive_me.status_code == 401


def test_trip_crud_and_ownership_with_jwt():
    alice_token = _register_and_login()
    bob_token = _register_and_login(email="bob@example.com", full_name="Bob")

    create_res = client.post(
        "/trips",
        headers=_auth_headers(alice_token),
        json={
            "name": "Hoi An Weekend",
            "destination": "Hoi An",
            "start_date": "2026-12-20",
            "end_date": "2026-12-22",
            "budget": 3500000,
        },
    )
    assert create_res.status_code == 201
    trip_id = create_res.json()["id"]

    # Alice sees her trip; Bob sees none and cannot access Alice's trip
    assert len(client.get("/trips", headers=_auth_headers(alice_token)).json()) == 1
    assert client.get("/trips", headers=_auth_headers(bob_token)).json() == []
    assert client.get(f"/trips/{trip_id}", headers=_auth_headers(bob_token)).status_code == 403
    assert client.delete(f"/trips/{trip_id}", headers=_auth_headers(bob_token)).status_code == 403

    patch_res = client.patch(
        f"/trips/{trip_id}",
        headers=_auth_headers(alice_token),
        json={"budget": 4200000},
    )
    assert patch_res.status_code == 200
    assert patch_res.json()["budget"] == 4200000

    del_res = client.delete(f"/trips/{trip_id}", headers=_auth_headers(alice_token))
    assert del_res.status_code == 204
    assert client.get(f"/trips/{trip_id}", headers=_auth_headers(alice_token)).status_code == 404


def test_trip_details_can_be_saved_and_cleared():
    headers = _auth_headers(_register_and_login())
    trip = {
        "name": "Hoi An weekend",
        "origin": "  Da Nang  ",
        "destination": "Hoi An",
        "start_date": "2027-01-09",
        "end_date": "2027-01-11",
        "budget": 3500000,
        "note": "  Walk along the Thu Bon River.  ",
    }

    created = client.post("/trips", headers=headers, json=trip)
    assert created.status_code == 201
    path = f"/trips/{created.json()['id']}"
    saved = client.get(path, headers=headers).json()
    assert saved["origin"] == "Da Nang"
    assert saved["note"] == "Walk along the Thu Bon River."
    assert client.get("/trips", headers=headers).json() == [saved]

    updated = client.patch(path, headers=headers, json={"origin": None, "note": "   "})
    assert updated.status_code == 200
    assert "origin" not in updated.json()
    assert "note" not in updated.json()
