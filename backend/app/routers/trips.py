from datetime import date
from typing import Any

from fastapi import APIRouter, Depends, HTTPException, Path, Query, status

from app.core.security import get_current_user
from app.schemas.trip import TripCreate, TripResponse, TripUpdate

router = APIRouter(
    prefix="/trips",
    tags=["Trips"],
    dependencies=[Depends(get_current_user)],
)

fake_db: list[dict] = []


def _next_trip_id() -> int:
    """Return the next monotonic ID without colliding after deletions."""
    return max((trip["id"] for trip in fake_db), default=0) + 1


def _find_trip_index(trip_id: int) -> int:
    """Return index of trip in fake_db or raise 404 if not found."""
    for idx, trip in enumerate(fake_db):
        if trip["id"] == trip_id:
            return idx
    raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Trip not found")


def _find_owned_trip_index(trip_id: int, user_id: int) -> int:
    """Return trip index if owned by user_id, raising 404 or 403 otherwise."""
    idx = _find_trip_index(trip_id)
    if fake_db[idx].get("user_id") != user_id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Bạn không có quyền truy cập chuyến đi này",
        )
    return idx


def _validate_date_range(start_date: date, end_date: date) -> None:
    """Ensure end_date is on or after start_date for partial updates."""
    if end_date < start_date:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail="end_date phải sau hoặc bằng start_date",
        )


@router.post(
    "",
    response_model=TripResponse,
    response_model_exclude_none=True,
    status_code=status.HTTP_201_CREATED,
    summary="Tạo chuyến đi mới",
)
def create_trip(
    payload: TripCreate,
    current_user: dict[str, Any] = Depends(get_current_user),
):
    trip = {
        "id": _next_trip_id(),
        "user_id": current_user["id"],
        **payload.model_dump(),
    }
    fake_db.append(trip)
    return trip


@router.get(
    "",
    response_model=list[TripResponse],
    response_model_exclude_none=True,
    summary="Danh sách chuyến đi",
    responses={400: {"description": "Khoảng ngân sách không hợp lệ"}},
)
def list_trips(
    q: str | None = Query(default=None, description="Tìm theo tên hoặc điểm đến"),
    destination: str | None = Query(default=None, description="Lọc theo điểm đến"),
    min_budget: float | None = Query(default=None, gt=0, description="Ngân sách tối thiểu"),
    max_budget: float | None = Query(default=None, gt=0, description="Ngân sách tối đa"),
    skip: int = Query(default=0, ge=0, description="Số bản ghi bỏ qua"),
    limit: int = Query(default=50, ge=1, le=100, description="Số bản ghi tối đa"),
    current_user: dict[str, Any] = Depends(get_current_user),
):
    if min_budget is not None and max_budget is not None and max_budget < min_budget:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="max_budget phải lớn hơn hoặc bằng min_budget",
        )

    q_lower = q.strip().lower() if q else None
    dest_lower = destination.strip().lower() if destination else None

    results = []
    for trip in fake_db:
        if trip.get("user_id") != current_user["id"]:
            continue
        if q_lower and q_lower not in trip["name"].lower() and q_lower not in trip["destination"].lower():
            continue
        if dest_lower and dest_lower not in trip["destination"].lower():
            continue
        if min_budget is not None and trip["budget"] < min_budget:
            continue
        if max_budget is not None and trip["budget"] > max_budget:
            continue
        results.append(trip)

    return results[skip : skip + limit]


@router.get(
    "/{trip_id}",
    response_model=TripResponse,
    response_model_exclude_none=True,
    summary="Chi tiết chuyến đi",
    responses={404: {"description": "Trip not found"}},
)
def get_trip(
    trip_id: int = Path(..., ge=1),
    current_user: dict[str, Any] = Depends(get_current_user),
):
    return fake_db[_find_owned_trip_index(trip_id, current_user["id"])]


@router.put(
    "/{trip_id}",
    response_model=TripResponse,
    response_model_exclude_none=True,
    summary="Cập nhật toàn bộ thông tin chuyến đi",
    responses={404: {"description": "Trip not found"}},
)
def replace_trip(
    payload: TripCreate,
    trip_id: int = Path(..., ge=1),
    current_user: dict[str, Any] = Depends(get_current_user),
):
    idx = _find_owned_trip_index(trip_id, current_user["id"])
    updated_trip = {
        "id": trip_id,
        "user_id": current_user["id"],
        **payload.model_dump(),
    }
    fake_db[idx] = updated_trip
    return updated_trip


@router.patch(
    "/{trip_id}",
    response_model=TripResponse,
    response_model_exclude_none=True,
    summary="Cập nhật một phần thông tin chuyến đi",
    responses={
        404: {"description": "Trip not found"},
        422: {"description": "Dữ liệu hoặc khoảng ngày không hợp lệ"},
    },
)
def update_trip(
    payload: TripUpdate,
    trip_id: int = Path(..., ge=1),
    current_user: dict[str, Any] = Depends(get_current_user),
):
    idx = _find_owned_trip_index(trip_id, current_user["id"])
    existing = fake_db[idx]
    updates = payload.model_dump(exclude_unset=True)

    merged_start = updates.get("start_date", existing["start_date"])
    merged_end = updates.get("end_date", existing["end_date"])
    _validate_date_range(merged_start, merged_end)

    existing.update(updates)
    return existing


@router.delete(
    "/{trip_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Xóa chuyến đi",
    responses={404: {"description": "Trip not found"}},
)
def delete_trip(
    trip_id: int = Path(..., ge=1),
    current_user: dict[str, Any] = Depends(get_current_user),
):
    idx = _find_owned_trip_index(trip_id, current_user["id"])
    fake_db.pop(idx)
