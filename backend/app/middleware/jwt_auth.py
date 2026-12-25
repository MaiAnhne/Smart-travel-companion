from collections.abc import Iterable

import jwt
from fastapi import Request, status
from fastapi.responses import JSONResponse
from starlette.concurrency import run_in_threadpool
from starlette.middleware.base import BaseHTTPMiddleware
from starlette.types import ASGIApp

from app.core.security import decode_access_token
from app.models.user import find_user_by_id

DEFAULT_PUBLIC_PATHS: frozenset[str] = frozenset(
    {
        "/",
        "/health",
        "/dashboard",
        "/destinations",
        "/destinations/chat",
        "/destinations/quiz",
        "/docs",
        "/docs/oauth2-redirect",
        "/redoc",
        "/openapi.json",
        "/auth/signup",
        "/auth/login",
    }
)


def _unauthorized_response(detail: str) -> JSONResponse:
    """Return a standardized 401 JSON response for middleware auth failures."""
    return JSONResponse(
        status_code=status.HTTP_401_UNAUTHORIZED,
        content={"detail": detail},
        headers={"WWW-Authenticate": "Bearer"},
    )


def _normalize_path(path: str) -> str:
    """Normalize trailing slashes so public path matching is consistent."""
    return path.rstrip("/") or "/"


class JWTAuthMiddleware(BaseHTTPMiddleware):
    """Middleware that enforces Bearer JWT authentication on protected routes."""

    def __init__(
        self,
        app: ASGIApp,
        public_paths: Iterable[str] = DEFAULT_PUBLIC_PATHS,
    ) -> None:
        super().__init__(app)
        self.public_paths = {_normalize_path(p) for p in public_paths}

    async def dispatch(self, request: Request, call_next):
        path = _normalize_path(request.url.path)
        if (
            request.method == "OPTIONS"
            or path in self.public_paths
            or path.startswith("/dashboard/assets/")
        ):
            return await call_next(request)

        auth_header = request.headers.get("Authorization")
        if not auth_header:
            return _unauthorized_response("Thiếu token xác thực")

        parts = auth_header.split(" ", 1)
        if len(parts) != 2 or parts[0].lower() != "bearer" or not parts[1].strip():
            return _unauthorized_response("Định dạng Authorization header không hợp lệ")

        token = parts[1].strip()
        try:
            payload = decode_access_token(token)
            user_id = int(payload["sub"])
        except jwt.ExpiredSignatureError:
            return _unauthorized_response("Token đã hết hạn")
        except (jwt.InvalidTokenError, ValueError, TypeError):
            return _unauthorized_response("Token không hợp lệ")

        user = await run_in_threadpool(find_user_by_id, user_id)
        if user is None or not user.get("is_active", True):
            return _unauthorized_response("Người dùng không tồn tại hoặc đã bị vô hiệu hóa")

        request.state.user = user
        request.state.token_payload = payload
        return await call_next(request)
