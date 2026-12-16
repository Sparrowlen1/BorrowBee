from datetime import datetime
from app.extensions import db


def _fmt_date(dt):
    if dt is None: return ""
    return f"{dt.day} {dt.strftime('%b %Y')}"


def _rel_time(dt):
    if dt is None: return ""
    sec = int((datetime.utcnow() - dt).total_seconds())
    if sec < 60:    return "Just now"
    if sec < 3600:  return f"{sec // 60} min ago"
    if sec < 86400: return f"{sec // 3600} h ago"
    return f"{sec // 86400} d ago"


class Payment(db.Model):
    __tablename__ = "payments"

    id           = db.Column(db.Integer, primary_key=True)
    loan_id      = db.Column(db.String(16), db.ForeignKey("loans.id"), nullable=False, index=True)
    user_id      = db.Column(db.Integer, db.ForeignKey("users.id"), nullable=False, index=True)
    amount       = db.Column(db.Numeric(12, 2), nullable=False)
    method       = db.Column(db.String(40), nullable=False)   # "M-Pesa code" | "M-Pesa prompt" | "Card" | "Not paid yet"
    code         = db.Column(db.String(80))                   # M-Pesa code / card ref / "-"
    source       = db.Column(db.String(200))                  # "Borrower Pay page · Pay manually"
    status       = db.Column(db.String(16), nullable=False, default="confirm", index=True)
    # "confirm" | "received" | "overdue" | "rejected"
    submitted_at = db.Column(db.DateTime, nullable=False, default=datetime.utcnow, index=True)
    confirmed_at = db.Column(db.DateTime)
    rejected_at  = db.Column(db.DateTime)
    due_date     = db.Column(db.DateTime)
    notes        = db.Column(db.Text)

    def to_admin_dict(self, user):
        late = None
        if self.status == "overdue" and self.due_date:
            late = max(0, (datetime.utcnow() - self.due_date).days)

        if self.status == "overdue" and self.due_date:
            at = f"Due {self.due_date.day} {self.due_date.strftime('%b')}"
        else:
            at = _rel_time(self.submitted_at)

        return {
            "id":     self.id,
            "name":   user.full_name if user else "Unknown",
            "nid":    (user.id_number if user else None) or "-",
            "amount": float(self.amount),
            "method": self.method,
            "code":   self.code or "-",
            "at":     at,
            "status": self.status,
            "due":    _fmt_date(self.due_date) if self.due_date else "-",
            "src":    self.source or "—",
            "late":   late,
        }