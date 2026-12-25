import os
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import RedirectResponse
from fastapi.staticfiles import StaticFiles
from starlette.concurrency import run_in_threadpool

from app.middleware.jwt_auth import JWTAuthMiddleware
from app.routers import auth, boards, destinations, itineraries, trips
from app.services.conversations import initialize_history
from app.services.mysql import initialize_mysql

tags_metadata = [
    {"name": "System", "description": "Kiểm tra trạng thái hoạt động của API"},
    {"name": "Auth", "description": "Đăng ký, đăng nhập và xác thực JWT"},
    {"name": "Trips", "description": "Quản lý chuyến đi"},
    {"name": "Destinations", "description": "Điểm đến gợi ý và cẩm nang Vietnam.travel"},
    {"name": "Itineraries", "description": "Lập lịch trình từ danh mục và lưu hội thoại"},
]


@asynccontextmanager
async def lifespan(_app):
    await run_in_threadpool(initialize_mysql, destinations.seed_destinations())
    await run_in_threadpool(initialize_history)
    yield


app = FastAPI(
    title="Smart Travel Companion",
    description="API quản lý chuyến đi, lịch trình, chi phí và trợ lý AI",
    version="0.1.0",
    openapi_tags=tags_metadata,
    lifespan=lifespan,
)

# Origin mặc định cho ứng dụng chạy ngoài FastAPI.
default_origins = [
    "http://localhost:3000",
    "http://127.0.0.1:3000",
]
env_origins = os.getenv("CORS_ORIGINS", "")
origins = [o.strip() for o in env_origins.split(",") if o.strip()] or default_origins

# Đăng ký JWT middleware trước CORSMiddleware để CORS luôn bọc ngoài (kể cả khi trả 401)
app.add_middleware(JWTAuthMiddleware)

app.add_middleware(
    CORSMiddleware,
    allow_origins=origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Đăng ký router
app.include_router(auth.router)
app.include_router(boards.router)
app.include_router(trips.router)
app.include_router(destinations.router)
app.include_router(itineraries.router)

web_directory = Path(__file__).parent / "web"
app.mount("/dashboard/assets", StaticFiles(directory=web_directory / "assets"))

@app.get("/", tags=["System"])
def root():
    return {"message": "Smart Travel API is running", "docs": "/docs"}


@app.get("/health", tags=["System"])
def health():
    return {"status": "ok", "version": app.version}


@app.get("/dashboard", include_in_schema=False)
def dashboard():
    return RedirectResponse(os.getenv("FRONTEND_ORIGIN", "http://localhost:3000").rstrip("/") + "/")
