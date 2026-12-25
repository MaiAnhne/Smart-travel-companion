import os

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import RedirectResponse

from app.middleware.jwt_auth import JWTAuthMiddleware
from app.routers import auth

app = FastAPI(
    title="Smart Travel Companion",
    description="API quản lý chuyến đi, lịch trình, chi phí và trợ lý AI",
    version="0.1.0",
)

# Origin mặc định cho ứng dụng chạy ngoài FastAPI.
default_origins = [
    "http://localhost:3000",
    "http://127.0.0.1:3000",
]
env_origins = os.getenv("CORS_ORIGINS", "")
origins = [o.strip() for o in env_origins.split(",") if o.strip()] or default_origins

app.add_middleware(JWTAuthMiddleware)
app.add_middleware(
    CORSMiddleware,
    allow_origins=origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


app.include_router(auth.router)


@app.get("/", tags=["System"])
def root():
    return {"message": "Smart Travel API is running", "docs": "/docs"}


@app.get("/health", tags=["System"])
def health():
    return {"status": "ok", "version": app.version}


@app.get("/dashboard", include_in_schema=False)
def dashboard():
    return RedirectResponse(os.getenv("FRONTEND_ORIGIN", "http://localhost:3000").rstrip("/") + "/")
