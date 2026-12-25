from datetime import datetime, timezone
from typing import Any

from app.services.mysql import mysql_cursor, mysql_enabled

fake_users_db: list[dict[str, Any]] = []


class DuplicateEmail(ValueError):
    pass


def _persistent_user(query: str, value) -> dict[str, Any] | None:
    with mysql_cursor() as cursor:
        cursor.execute(query, (value,))
        user = cursor.fetchone()
    if user:
        user["created_at"] = user["created_at"].replace(tzinfo=timezone.utc)
    return user


def normalize_email(email: str) -> str:
    """Normalize email addresses for case-insensitive lookup and uniqueness."""
    return email.strip().lower()


def _next_user_id() -> int:
    """Return the next monotonic user ID."""
    return max((user["id"] for user in fake_users_db), default=0) + 1


def find_user_by_email(email: str) -> dict[str, Any] | None:
    """Find a user record by normalized email."""
    target = normalize_email(email)
    if mysql_enabled():
        return _persistent_user("SELECT * FROM users WHERE email = %s", target)
    for user in fake_users_db:
        if user["email"] == target:
            return user
    return None


def find_user_by_id(user_id: int) -> dict[str, Any] | None:
    """Find a user record by numeric ID."""
    if mysql_enabled():
        return _persistent_user("SELECT * FROM users WHERE id = %s", user_id)
    for user in fake_users_db:
        if user["id"] == user_id:
            return user
    return None


def create_user(full_name: str, email: str, password_hash: str) -> dict[str, Any]:
    """Create a user in the configured account store."""
    if mysql_enabled():
        from pymysql.err import IntegrityError

        account = {
            "full_name": full_name.strip(), "email": normalize_email(email),
            "password_hash": password_hash, "is_active": True,
            "created_at": datetime.now(timezone.utc),
        }
        try:
            with mysql_cursor() as cursor:
                cursor.execute(
                    "INSERT INTO users (full_name, email, password_hash, created_at) VALUES (%s, %s, %s, %s)",
                    (account["full_name"], account["email"], password_hash, account["created_at"].replace(tzinfo=None)),
                )
                account["id"] = cursor.lastrowid
        except IntegrityError as error:
            if error.args[0] == 1062:
                raise DuplicateEmail from error
            raise
        return account

    user: dict[str, Any] = {
        "id": _next_user_id(),
        "full_name": full_name.strip(),
        "email": normalize_email(email),
        "password_hash": password_hash,
        "is_active": True,
        "created_at": datetime.now(timezone.utc),
    }
    fake_users_db.append(user)
    return user
