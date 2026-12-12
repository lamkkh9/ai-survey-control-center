import os
from sqlalchemy import create_engine, event
from sqlalchemy.ext.declarative import declarative_base
from sqlalchemy.orm import sessionmaker

# Hỗ trợ lấy DATABASE_URL từ biến môi trường (Ví dụ PostgreSQL trên production)
# Mặc định sử dụng SQLite cục bộ: sqlite:///./auto_phone.db
SQLALCHEMY_DATABASE_URL = os.getenv("DATABASE_URL", "sqlite:///./auto_phone.db")

is_sqlite = SQLALCHEMY_DATABASE_URL.startswith("sqlite")

if is_sqlite:
    # Cấu hình tối ưu SQLite:
    # - check_same_thread=False: Cho phép nhiều thread truy cập đồng thời trong FastAPI
    # - timeout=30: Tránh lỗi database is locked bằng cách chờ tối đa 30s khi có transaction khác
    engine = create_engine(
        SQLALCHEMY_DATABASE_URL,
        connect_args={"check_same_thread": False, "timeout": 30}
    )

    # Kích hoạt chế độ WAL (Write-Ahead Logging) và Busy Timeout ở cấp độ driver SQLite
    @event.listens_for(engine, "connect")
    def set_sqlite_pragma(dbapi_connection, connection_record):
        cursor = dbapi_connection.cursor()
        cursor.execute("PRAGMA journal_mode=WAL;")
        cursor.execute("PRAGMA synchronous=NORMAL;")
        cursor.execute("PRAGMA busy_timeout=30000;")
        cursor.close()
else:
    # Cấu hình Connection Pool cho PostgreSQL hoặc MySQL
    engine = create_engine(
        SQLALCHEMY_DATABASE_URL,
        pool_size=int(os.getenv("DB_POOL_SIZE", "10")),
        max_overflow=int(os.getenv("DB_MAX_OVERFLOW", "20")),
        pool_pre_ping=True
    )

SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
Base = declarative_base()

def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()