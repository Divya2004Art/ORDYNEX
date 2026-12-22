from functools import lru_cache

from pydantic import SecretStr
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    app_name: str = "ORDYNEX Order Service"
    app_port: int = 8082

    db_host: str = "127.0.0.1"
    db_port: int = 5434
    db_name: str = "ordynex_orders"
    db_user: str = "ordynex_admin"
    db_password: SecretStr

    inventory_service_url: str = "http://127.0.0.1:8081"

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore"
    )


@lru_cache
def get_settings() -> Settings:
    return Settings()


settings = get_settings()