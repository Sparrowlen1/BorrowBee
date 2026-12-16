from datetime import datetime
from app.extensions import db


class PasswordReset(db.Model):
    """Short-lived OTP record for 'forgot PIN' flows."""
    __tablename__ = "password_resets"

    id         = db.Column(db.Integer, primary_key=True)
    user_id    = db.Column(db.Integer, db.ForeignKey("users.id"),
                           nullable=False, index=True)
    otp_hash   = db.Column(db.String(255), nullable=False)
    expires_at = db.Column(db.DateTime, nullable=False, index=True)
    used_at    = db.Column(db.DateTime)
    created_at = db.Column(db.DateTime, default=datetime.utcnow, nullable=False)