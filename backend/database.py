"""
Flash Flood Early Warning Platform — Database Connection

PostgreSQL + PostGIS + TimescaleDB (with SQLite/psycopg fallback).
Async connection via asyncpg/psycopg + SQLAlchemy 2.0.
"""

from __future__ import annotations

from typing import AsyncGenerator, Optional

from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine
from sqlalchemy.orm import DeclarativeBase

from backend.config import settings


class Base(DeclarativeBase):
    """Base class for all ORM models."""
    pass


engine = None
async_session_factory = None

try:
    db_url = settings.database_url
    is_sqlite = db_url.startswith("sqlite")
    engine_kwargs = {"echo": settings.app_debug}
    if not is_sqlite:
        engine_kwargs.update(
            {
                "pool_size": 10,
                "max_overflow": 20,
                "pool_pre_ping": True,
                "pool_recycle": 1800,
            }
        )
    engine = create_async_engine(db_url, **engine_kwargs)
    async_session_factory = async_sessionmaker(
        engine,
        class_=AsyncSession,
        expire_on_commit=False,
    )
except BaseException:
    # Graceful fallback when async DB driver is not installed in local env
    pass


async def get_db() -> AsyncGenerator[Optional[AsyncSession], None]:
    """Dependency injection for FastAPI routes; avoids empty commits on read-only paths."""
    if async_session_factory is None:
        yield None
        return
    async with async_session_factory() as session:
        try:
            yield session
            if session.new or session.dirty or session.deleted:
                await session.commit()
        except Exception:
            await session.rollback()
            raise
        finally:
            await session.close()


async def init_db():
    """Create tables if they don't exist. For development only — use migrations in production."""
    if engine is None:
        return
    async with engine.begin() as conn:
        if not settings.database_url.startswith("sqlite"):
            await conn.execute(text("CREATE EXTENSION IF NOT EXISTS postgis;"))
        await conn.run_sync(Base.metadata.create_all)
