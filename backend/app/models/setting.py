from datetime import datetime
from app.extensions import db


class Setting(db.Model):
    __tablename__ = "settings"

    key        = db.Column(db.String(80), primary_key=True)
    value      = db.Column(db.JSON, nullable=False)
    updated_at = db.Column(db.DateTime, default=datetime.utcnow,
                           onupdate=datetime.utcnow, nullable=False)
    updated_by = db.Column(db.Integer, db.ForeignKey("users.id"))


DEFAULTS = {
    "payment": {
        "mpesa": "0703950378",
        "name":  "BorrowBee",
        "card":  True,
    },
    "loan_terms": {
        "interestPct":      15,
        "termDays":         30,
        "newBorrowerLimit": 5000,
        "approvalMinutes":  30,
    },
    "reminders": {
        "before3": True,
        "onDue":   True,
        "after1":  True,
        "template": (
            "Hello {name}, your BorrowBee payment of {amount} is due on {date}. "
            "You can pay in the app. Thank you."
        ),
    },
    "agreement": {
        "current":     "BorrowBee-Loan-Agreement-v3.pdf",
        "publishedAt": "2 Sep 2026",
        "versions": [
            {"name": "BorrowBee-Loan-Agreement-v3.pdf", "date": "2 Sep 2026",  "current": True},
            {"name": "BorrowBee-Loan-Agreement-v2.pdf", "date": "14 Jun 2026", "current": False},
        ],
    },
    "email_alerts": {
        "newRequest": True,
        "mpesaCode":  True,
        "supportMsg": True,
    },
    "support": {
        "email": "sparrowlen13@gmail.com",     # ← was support@borrowbee.dev
    },
}


def ensure_defaults():
    changed = False
    for key, value in DEFAULTS.items():
        if not db.session.get(Setting, key):
            db.session.add(Setting(key=key, value=value))
            changed = True
    if changed:
        db.session.commit()