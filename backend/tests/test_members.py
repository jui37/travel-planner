from fastapi.testclient import TestClient


def _trip(c: TestClient) -> int:
    return c.post("/api/trips", json={"title": "京都四日"}).json()["id"]


def test_create_and_list_members(auth_client: TestClient) -> None:
    trip_id = _trip(auth_client)
    r = auth_client.post(f"/api/trips/{trip_id}/members", json={"name": "Alice"})
    assert r.status_code == 201
    assert r.json()["name"] == "Alice"

    auth_client.post(f"/api/trips/{trip_id}/members", json={"name": "Bob"})
    names = [m["name"] for m in auth_client.get(f"/api/trips/{trip_id}/members").json()]
    assert names == ["Alice", "Bob"]


def test_rename_member(auth_client: TestClient) -> None:
    trip_id = _trip(auth_client)
    member_id = auth_client.post(
        f"/api/trips/{trip_id}/members", json={"name": "Alice"}
    ).json()["id"]

    r = auth_client.patch(f"/api/members/{member_id}", json={"name": "愛麗絲"})
    assert r.status_code == 200
    assert r.json()["name"] == "愛麗絲"


def test_delete_member_without_records(auth_client: TestClient) -> None:
    trip_id = _trip(auth_client)
    member_id = auth_client.post(
        f"/api/trips/{trip_id}/members", json={"name": "Alice"}
    ).json()["id"]

    assert auth_client.delete(f"/api/members/{member_id}").status_code == 204
    assert auth_client.get(f"/api/trips/{trip_id}/members").json() == []


def test_others_members_are_invisible(
    auth_client: TestClient, other_client: TestClient
) -> None:
    trip_id = _trip(auth_client)
    member_id = auth_client.post(
        f"/api/trips/{trip_id}/members", json={"name": "Alice"}
    ).json()["id"]

    assert other_client.get(f"/api/trips/{trip_id}/members").status_code == 404
    assert other_client.patch(f"/api/members/{member_id}", json={"name": "駭"}).status_code == 404
    assert other_client.delete(f"/api/members/{member_id}").status_code == 404
