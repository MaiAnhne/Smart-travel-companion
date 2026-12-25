"""Share only itinerary stops. Budgets, prompts and journals stay private."""
from datetime import datetime, timezone
from uuid import UUID, uuid4

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, ConfigDict, Field

from app.core.security import get_current_user
from app.routers.itineraries import _history_collection

router = APIRouter(prefix="/trips/boards", tags=["Trips"])


class Proposal(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)
    day: int = Field(ge=1)
    text: str = Field(min_length=1, max_length=360)


def boards():
    return _history_collection().database["shared_boards"]


def view(board, user):
    if not board:
        raise HTTPException(404, "Liên kết không tồn tại hoặc đã bị thu hồi.")
    return {"code": board["_id"], "mine": board["owner"] == user["id"],
            "destination": board["destination"], "days": board["days"], "notes": board["notes"]}


@router.post("/from/{trip_id}")
def publish(trip_id: UUID, user=Depends(get_current_user)):
    match = {"owner": user["id"], "id": str(trip_id)}
    turn = _history_collection().find_one(match)
    if not turn:
        raise HTTPException(404, "Không tìm thấy lịch trình của bạn.")
    collection = boards()
    collection.create_index([("owner", 1), ("id", 1)], unique=True)
    days = [{"day": day["day"], "activities": [
        {k: item[k] for k in ("time", "place", "kind")} for item in day["activities"]
    ]} for day in turn["plan"]["days"]]
    board = collection.find_one_and_update(match, {"$setOnInsert": {
        "_id": str(uuid4()), "destination": turn["destination"], "days": days, "notes": [],
    }}, upsert=True, return_document=True)
    return view(board, user)


@router.get("/{code}")
def read(code: UUID, user=Depends(get_current_user)):
    return view(boards().find_one({"_id": str(code)}), user)


@router.post("/{code}")
def propose(code: UUID, proposal: Proposal, user=Depends(get_current_user)):
    note = {**proposal.model_dump(), "author": user["full_name"],
            "created": datetime.now(timezone.utc)}
    board = boards().find_one_and_update(
        {"_id": str(code), "days.day": proposal.day, "notes.99": {"$exists": False}},
        {"$push": {"notes": note}}, return_document=True)
    if not board:
        raise HTTPException(409, "Kiểm tra ngày, liên kết hoặc giới hạn 100 đề xuất.")
    return view(board, user)


@router.delete("/{code}")
def revoke(code: UUID, user=Depends(get_current_user)):
    if not boards().delete_one({"_id": str(code), "owner": user["id"]}).deleted_count:
        raise HTTPException(404, "Không tìm thấy bảng của bạn.")
    return {"ok": True}
