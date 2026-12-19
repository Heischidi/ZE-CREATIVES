"""
Ze: Creatives — FastAPI Application Entry Point
"""
from contextlib import asynccontextmanager
from fastapi import FastAPI, Request, Response, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.middleware.gzip import GZipMiddleware
from fastapi.responses import JSONResponse
import logging

from app.core.config import settings
from app.api.v1.router import api_router

logging.basicConfig(level=logging.INFO if not settings.DEBUG else logging.DEBUG)
logger = logging.getLogger(__name__)


@asynccontextmanager
async def lifespan(app: FastAPI):
    logger.info(f"Starting {settings.APP_NAME} v{settings.APP_VERSION}")
    from sqlalchemy import text
    from app.db.session import engine, Base
    import app.models  # noqa: F401
    try:
        async with engine.begin() as conn:
            await conn.run_sync(Base.metadata.create_all)
    except Exception as exc:
        logger.warning(f"Database metadata create_all skipped/failed on startup: {exc}")

    for ddl in (
        "ALTER TABLE creative_applications ADD COLUMN IF NOT EXISTS hashed_password VARCHAR(255)",
        "ALTER TABLE client_applications ADD COLUMN IF NOT EXISTS hashed_password VARCHAR(255)",
        "ALTER TABLE creative_profiles ADD COLUMN IF NOT EXISTS payout_bank_name VARCHAR(120)",
        "ALTER TABLE creative_profiles ADD COLUMN IF NOT EXISTS payout_bank_code VARCHAR(30)",
        "ALTER TABLE creative_profiles ADD COLUMN IF NOT EXISTS payout_account_number VARCHAR(20)",
        "ALTER TABLE creative_profiles ADD COLUMN IF NOT EXISTS payout_account_name VARCHAR(200)",
        "ALTER TABLE creative_profiles ADD COLUMN IF NOT EXISTS paystack_recipient_code VARCHAR(100)",
    ):
        try:
            async with engine.begin() as conn:
                await conn.execute(text(ddl))
        except Exception as col_exc:
            logger.info(f"Column migration skipped/already applied: {col_exc}")

    try:
        from sqlalchemy import select
        from app.db.session import AsyncSessionLocal
        from app.models import PlatformSetting

        async with AsyncSessionLocal() as session:
            existing_flag = await session.scalar(
                select(PlatformSetting).where(
                    PlatformSetting.key == "currency_migrated_to_ngn"
                )
            )
            if not existing_flag:
                await session.execute(
                    text("UPDATE jobs SET currency = 'NGN' WHERE currency = 'USD' OR currency IS NULL")
                )
                await session.execute(
                    text("UPDATE creative_profiles SET currency = 'NGN' WHERE currency = 'USD' OR currency IS NULL")
                )
                await session.execute(
                    text("UPDATE subscription_plans SET currency = 'NGN' WHERE currency = 'USD' OR currency IS NULL")
                )
                session.add(
                    PlatformSetting(
                        key="currency_migrated_to_ngn",
                        value="true",
                        description="One-time migration of pre-existing USD default records to NGN.",
                    )
                )
                await session.commit()
                logger.info("Migrated existing USD job/profile currencies to NGN.")
    except Exception as cur_exc:
        logger.warning(f"Currency migration to NGN skipped/failed: {cur_exc}")

    yield
    logger.info("Shutting down...")


app = FastAPI(
    title=settings.APP_NAME,
    version=settings.APP_VERSION,
    description="Ze: Creatives — Creative Talent Marketplace API",
    docs_url="/docs",
    redoc_url="/redoc",
    openapi_url="/openapi.json",
    lifespan=lifespan,
)

# CORS
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_origin_regex=r"https://.*\.vercel\.app",
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# GZip compression for faster JSON payloads (70-85% smaller over the wire)
app.add_middleware(GZipMiddleware, minimum_size=500)

# Routes
app.include_router(api_router, prefix="/api/v1")


@app.api_route("/health", methods=["GET", "HEAD"])
async def health_check(request: Request):
    """Lightweight keep-alive health check (does NOT touch Neon DB to conserve compute hours)."""
    if request.method == "HEAD":
        return Response(status_code=status.HTTP_200_OK)
    return {"status": "healthy", "app": settings.APP_NAME, "version": settings.APP_VERSION}


@app.api_route("/ping", methods=["GET", "HEAD"])
async def ping(request: Request):
    """Alias keep-alive endpoint for uptime monitors."""
    if request.method == "HEAD":
        return Response(status_code=status.HTTP_200_OK)
    return {"ok": True}


@app.get("/health/warm")
async def health_warm():
    """Optional on-demand endpoint to warm up both the API server and Neon Postgres."""
    from sqlalchemy import text
    from app.db.session import AsyncSessionLocal

    try:
        async with AsyncSessionLocal() as session:
            await session.execute(text("SELECT 1"))
        return {"status": "healthy", "database": "warm"}
    except Exception as exc:
        logger.warning(f"DB warm check failed: {exc}")
        return JSONResponse(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            content={"status": "degraded", "database": "unavailable"},
        )


@app.exception_handler(Exception)
async def global_exception_handler(request: Request, exc: Exception):
    logger.error(f"Unhandled exception: {exc}", exc_info=True)
    return JSONResponse(
        status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
        content={"detail": "An internal server error occurred."},
    )
