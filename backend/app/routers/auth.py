from typing import Any

from fastapi import APIRouter, Depends, HTTPException, status

from app.core.security import (
    ACCESS_TOKEN_EXPIRE_MINUTES,
    create_access_token,
    get_current_user,
    hash_password,
    verify_password,
)
from app.models.user import DuplicateEmail, create_user, find_user_by_email
from app.schemas.auth import LoginRequest, SignupRequest, TokenResponse, UserResponse

router = APIRouter(prefix="/auth", tags=["Auth"])


def _build_token_response(user: dict[str, Any]) -> TokenResponse:
    """Issue a JWT access token and build the standard auth response."""
    token = create_access_token(
        subject=user["id"],
        extra_claims={"email": user["email"]},
    )
    return TokenResponse(
        access_token=token,
        token_type="bearer",
        expires_in=ACCESS_TOKEN_EXPIRE_MINUTES * 60,
        user=UserResponse.model_validate(user),
    )


@router.post(
    "/signup",
    response_model=UserResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Đăng ký tài khoản mới",
    responses={409: {"description": "Email đã được đăng ký"}},
)
def signup(payload: SignupRequest):
    if find_user_by_email(payload.email) is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Email đã được đăng ký",
        )

    try:
        user = create_user(
            full_name=payload.full_name,
            email=payload.email,
            password_hash=hash_password(payload.password),
        )
    except DuplicateEmail as error:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Email đã được đăng ký") from error
    return user


@router.post(
    "/login",
    response_model=TokenResponse,
    status_code=status.HTTP_200_OK,
    summary="Đăng nhập và nhận JWT token",
    responses={
        401: {"description": "Email hoặc mật khẩu không chính xác"},
        403: {"description": "Tài khoản đã bị vô hiệu hóa"},
    },
)
def login(payload: LoginRequest):
    user = find_user_by_email(payload.email)
    if user is None or not verify_password(payload.password, user["password_hash"]):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Email hoặc mật khẩu không chính xác",
            headers={"WWW-Authenticate": "Bearer"},
        )

    if not user.get("is_active", True):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Tài khoản đã bị vô hiệu hóa",
        )

    return _build_token_response(user)


@router.get(
    "/me",
    response_model=UserResponse,
    summary="Thông tin người dùng hiện tại",
    responses={401: {"description": "Chưa xác thực hoặc token không hợp lệ"}},
)
def get_me(current_user: dict[str, Any] = Depends(get_current_user)):
    return current_user
