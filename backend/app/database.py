from fastapi import Request
from sqlalchemy.ext.asyncio import create_async_engine, async_sessionmaker, AsyncSession
from sqlalchemy.orm import declarative_base
from app.config import settings

engine = create_async_engine(
    settings.DATABASE_URL,
    # Neon can drop pooled connections when idle compute suspends.
    pool_pre_ping=True,
    pool_recycle=300,
    echo=False,
    future=True,
    # The pool's default. Writes opt back into transactions below. Set this
    # way round so pre_ping is one round trip instead of BEGIN, ping, ROLLBACK.
    isolation_level="AUTOCOMMIT",
)

# Normal transactions: writes, background tasks, and anything not a GET.
AsyncSessionLocal = async_sessionmaker(
    bind=engine.execution_options(isolation_level="READ COMMITTED"),
    class_=AsyncSession,
    expire_on_commit=False,
    autoflush=False
)

# Reads stay in AUTOCOMMIT on the same pool: no BEGIN/ROLLBACK round trips.
ReadSessionLocal = async_sessionmaker(
    bind=engine,
    class_=AsyncSession,
    expire_on_commit=False,
    autoflush=False
)

Base = declarative_base()

async def get_db(request: Request):
    # A session takes a connection only on first use, so a rejected request uses none.
    factory = ReadSessionLocal if request.method in ("GET", "HEAD") else AsyncSessionLocal
    async with factory() as session:
        yield session
