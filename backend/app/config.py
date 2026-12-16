import os
from datetime import timedelta
from dotenv import load_dotenv

load_dotenv()


class Config:
    SECRET_KEY = os.getenv("SECRET_KEY", "dev-secret-change-me")
    SQLALCHEMY_DATABASE_URI = os.getenv("DATABASE_URL", "sqlite:///borrowbee.db")
    SQLALCHEMY_TRACK_MODIFICATIONS = False

    # ---- JWT ----
    JWT_SECRET_KEY = os.getenv("JWT_SECRET_KEY", "jwt-secret-change-me")
    JWT_ACCESS_TOKEN_EXPIRES = timedelta(minutes=15)
    JWT_REFRESH_TOKEN_EXPIRES = timedelta(days=7)
    JWT_TOKEN_LOCATION = ["headers", "cookies"]
    JWT_COOKIE_SECURE = os.getenv("FLASK_ENV") == "production"
    JWT_COOKIE_SAMESITE = "Lax"
    JWT_COOKIE_CSRF_PROTECT = True
    JWT_ACCESS_COOKIE_PATH = "/api/"
    JWT_REFRESH_COOKIE_PATH = "/api/auth/refresh"
    JWT_CSRF_IN_COOKIES = True

    CORS_ORIGINS = os.getenv("CORS_ORIGINS", "http://localhost:5173").split(",")

    # ---- Frontend URL — used inside email links ----
    FRONTEND_URL = os.getenv("FRONTEND_URL", "http://localhost:5173").rstrip("/")

    # ---- Brevo SMTP ----
    BREVO_SMTP_HOST     = os.getenv("BREVO_SMTP_HOST", "smtp-relay.brevo.com")
    BREVO_SMTP_PORT     = int(os.getenv("BREVO_SMTP_PORT", "587"))
    BREVO_SMTP_LOGIN    = os.getenv("BREVO_SMTP_LOGIN", "")
    BREVO_SMTP_PASSWORD = os.getenv("BREVO_SMTP_PASSWORD", "")
    BREVO_SENDER_EMAIL  = os.getenv("BREVO_SENDER_EMAIL", "sparrowlen13@gmail.com")
    BREVO_SENDER_NAME   = os.getenv("BREVO_SENDER_NAME", "BorrowBee")
    EMAIL_ENABLED       = bool(BREVO_SMTP_LOGIN and BREVO_SMTP_PASSWORD)

    # ---- Password reset ----
    OTP_TTL_MINUTES = 15