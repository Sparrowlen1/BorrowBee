from datetime import datetime
from app.extensions import db


def _rel_time(dt):
    if dt is None: return ""
    sec = int((datetime.utcnow() - dt).total_seconds())
    if sec < 60:    return "Just now"
    if sec < 3600:  return f"{sec // 60} min ago"
    if sec < 86400: return f"{sec // 3600} h ago"
    return f"{sec // 86400} d ago"


class SupportTicket(db.Model):
    __tablename__ = "support_tickets"

    id           = db.Column(db.Integer, primary_key=True)
    user_id      = db.Column(db.Integer, db.ForeignKey("users.id"), nullable=False, index=True)
    subject      = db.Column(db.String(200), nullable=False)
    context      = db.Column(db.String(200))
    status       = db.Column(db.String(16), nullable=False, default="open", index=True)
    # "open" | "resolved"
    admin_unread = db.Column(db.Boolean, default=True, nullable=False)
    created_at   = db.Column(db.DateTime, default=datetime.utcnow, nullable=False, index=True)
    updated_at   = db.Column(db.DateTime, default=datetime.utcnow,
                             onupdate=datetime.utcnow, nullable=False)

    messages = db.relationship(
        "SupportMessage",
        backref="ticket",
        lazy="select",
        cascade="all, delete-orphan",
        order_by="SupportMessage.created_at",
    )

    def to_admin_dict(self, user):
        return {
            "id":      self.id,
            "name":    user.full_name if user else "Unknown",
            "subject": self.subject,
            "status":  self.status,
            "unread":  bool(self.admin_unread),
            "ctx":     self.context or "",
            "m":       [[m.role, m.body, _rel_time(m.created_at)] for m in self.messages],
        }

    def to_user_dict(self):
        return {
            "id":        self.id,
            "subject":   self.subject,
            "context":   self.context or "",
            "status":    self.status,
            "createdAt": self.created_at.isoformat() if self.created_at else None,
            "messages": [
                {"role": m.role, "text": m.body, "at": _rel_time(m.created_at)}
                for m in self.messages
            ],
        }


class SupportMessage(db.Model):
    __tablename__ = "support_messages"

    id         = db.Column(db.Integer, primary_key=True)
    ticket_id  = db.Column(db.Integer, db.ForeignKey("support_tickets.id"),
                           nullable=False, index=True)
    role       = db.Column(db.String(1), nullable=False)   # "u" (user) | "a" (admin)
    body       = db.Column(db.Text, nullable=False)
    created_at = db.Column(db.DateTime, default=datetime.utcnow, nullable=False)