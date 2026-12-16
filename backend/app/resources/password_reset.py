"""
Forgot PIN / reset PIN — OTP via Brevo email.

Two endpoints:
  POST /api/auth/forgot-pin   { email }
  POST /api/auth/reset-pin    { email, otp, new_password }

Flow:
  1. Borrower hits /forgot-pin with their email
  2. Server creates a 6-digit OTP (hashed), 15-min TTL, sends via Brevo
  3. Borrower enters OTP + new PIN on the same page
  4. Server verifies, updates password, bumps token_epoch (kills all sessions)

Security:
  - Always returns 200 from /forgot-pin (no email enumeration)
  - OTP is bcrypt-hashed before storage
  - OTP expires in 15 minutes
  - After reset, all active sessions are invalidated (token_epoch bump)
"""
import secrets
from datetime import datetime, timedelta
from flask import request
from flask_restful import Resource
from app.extensions import db, bcrypt, limiter
from app.models.user import User
from app.models.password_reset import PasswordReset
from app.utils.email_brevo import send_email, build_email


def _generate_otp() -> str:
    return f"{secrets.randbelow(1_000_000):06d}"


class ForgotPin(Resource):
    decorators = [limiter.limit("5 per hour")]

    def post(self):
        d = request.get_json(silent=True) or {}
        email = (d.get("email") or "").strip().lower()

        # Always return 200 — never reveal if email exists
        generic = {"ok": True, "message": "If that email is registered, a code has been sent."}

        if not email:
            return generic

        user = User.query.filter_by(email=email).first()
        if not user or user.role != "borrower":
            return generic
        if not user.is_active:
            return generic

        # Invalidate any previous unused resets for this user
        PasswordReset.query.filter_by(user_id=user.id).filter(
            PasswordReset.used_at.is_(None)
        ).update({"used_at": datetime.utcnow()})

        otp = _generate_otp()
        otp_hash = bcrypt.generate_password_hash(otp).decode()

        reset = PasswordReset(
            user_id=user.id,
            otp_hash=otp_hash,
            expires_at=datetime.utcnow() + timedelta(minutes=15),
        )
        db.session.add(reset)
        db.session.commit()

        html = build_email(
            title="Your BorrowBee PIN reset code",
            body_html=(
                f"<p>Hello {user.full_name},</p>"
                f"<p>Use the code below to reset your BorrowBee PIN. "
                f"It expires in 15 minutes.</p>"
                f"<div style='background:#F4FBF9;border:1px solid #E0F2EE;"
                f"border-radius:12px;padding:20px;text-align:center;margin:20px 0'>"
                f"<span style='font-size:32px;font-weight:800;letter-spacing:8px;"
                f"color:#004D40;font-family:monospace'>{otp}</span></div>"
                f"<p>If you didn't request this, you can safely ignore this email.</p>"
            ),
        )
        send_email(user.email, "Your BorrowBee PIN reset code", html)
        return generic


class ResetPin(Resource):
    decorators = [limiter.limit("10 per hour")]

    def post(self):
        d = request.get_json(silent=True) or {}
        email = (d.get("email") or "").strip().lower()
        otp   = (d.get("otp") or "").strip()
        new_password = d.get("new_password") or d.get("newPassword") or ""

        if not email or not otp or not new_password:
            return {"error": "email, otp, and new_password are required"}, 400
        if len(new_password) < 4:
            return {"error": "New PIN must be at least 4 characters"}, 400

        user = User.query.filter_by(email=email).first()
        if not user or user.role != "borrower":
            return {"error": "Invalid code or email"}, 400

        # Find the most recent unused, unexpired reset for this user
        reset = (PasswordReset.query
                 .filter_by(user_id=user.id, used_at=None)
                 .filter(PasswordReset.expires_at > datetime.utcnow())
                 .order_by(PasswordReset.created_at.desc())
                 .first())
        if not reset:
            return {"error": "Code expired or not found. Request a new one."}, 400

        if not bcrypt.check_password_hash(reset.otp_hash, otp):
            return {"error": "Invalid code"}, 400

        # Success — update password, mark reset used, invalidate all sessions
        user.set_password(new_password)
        user.token_epoch = (user.token_epoch or 0) + 1
        reset.used_at = datetime.utcnow()
        db.session.commit()

        return {
            "ok": True,
            "message": "PIN reset. Please sign in with your new PIN.",
        }