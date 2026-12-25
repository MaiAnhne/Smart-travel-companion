import os
from functools import lru_cache

from app.services.mysql import mysql_enabled


def history_enabled() -> bool:
    # MongoDB owner IDs must come from a persistent account store.
    return not mysql_enabled() or bool(os.getenv("MONGODB_URL"))


@lru_cache(maxsize=1)
def _temporary_collection():
    import mongomock

    return mongomock.MongoClient(tz_aware=True).smart_travel.itinerary_turns


@lru_cache(maxsize=1)
def _client(url):
    from pymongo import MongoClient

    credentials = {}
    if os.getenv("MONGODB_USER"):
        credentials = {"username": os.environ["MONGODB_USER"], "password": os.environ["MONGODB_PASSWORD"], "authSource": "admin"}
    return MongoClient(url, serverSelectionTimeoutMS=3000, timeoutMS=5000, tz_aware=True, **credentials)


def conversation_collection():
    if not mysql_enabled():
        # Account IDs are process-local too. Never write these IDs to MongoDB.
        return _temporary_collection()
    url = os.environ["MONGODB_URL"]
    return _client(url)[os.getenv("MONGODB_DATABASE", "smart_travel")]["itinerary_turns"]


def initialize_history():
    if not history_enabled():
        return
    collection = conversation_collection()
    collection.create_index([("owner", 1), ("created_at", -1)])
    collection.create_index([("owner", 1), ("thread_id", 1), ("created_at", -1)])
    collection.create_index([("owner", 1), ("scheduled_at", -1), ("_id", -1)])
