from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    app_name: str = "Tienda"
    environment: str = "development"
    database_url: str = "postgresql+asyncpg://tienda:tienda@localhost:5432/tienda"

    jwt_secret: str = "change-me-in-production"
    jwt_algorithm: str = "HS256"
    access_token_minutes: int = 15
    refresh_token_days: int = 30
    email_token_hours: int = 24
    # False = se puede ingresar sin confirmar el correo (útil mientras no hay SMTP)
    require_email_verification: bool = True
    reset_token_hours: int = 2

    # URL pública del frontend (para links en correos)
    frontend_url: str = "http://localhost:3000"
    cookie_secure: bool = False
    cookie_domain: str | None = None

    # Archivos subidos (fotos de productos). En producción se puede pasar a S3/MinIO.
    media_dir: str = "media"
    media_url: str = "/api/media"
    # Archivos privados (rostros del avatar): nunca se sirven como estáticos
    private_dir: str = "private"

    # SMTP: si smtp_host está vacío los correos se imprimen en consola
    smtp_host: str = ""
    smtp_port: int = 1025
    smtp_user: str = ""
    smtp_password: str = ""
    smtp_tls: bool = False
    mail_from: str = "Tienda <no-reply@tienda.local>"

    @property
    def is_production(self) -> bool:
        return self.environment == "production"


@lru_cache
def get_settings() -> Settings:
    return Settings()
