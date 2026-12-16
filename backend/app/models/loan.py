import secrets
from datetime import datetime
from app.extensions import db

INTEREST_RATE   = 0.15
LOAN_TERM_DAYS  = 30
MAX_LOAN_AMOUNT = 100_000

_ALPHABET = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ"


def generate_loan_id():
    suffix = "".join(secrets.choice(_ALPHABET) for _ in range(7))
    return f"BB-{suffix}"


class Loan(db.Model):
    __tablename__ = "loans"

    id                   = db.Column(db.String(16), primary_key=True, default=generate_loan_id)
    user_id              = db.Column(db.Integer, db.ForeignKey("users.id"), nullable=False, index=True)

    borrower_name        = db.Column(db.String(120), nullable=False)
    borrower_id_number   = db.Column(db.String(30), nullable=False)
    borrower_phone       = db.Column(db.String(20), nullable=False)

    amount               = db.Column(db.Numeric(12, 2), nullable=False)
    approved_amount      = db.Column(db.Numeric(12, 2))
    interest_rate        = db.Column(db.Numeric(6, 4), nullable=False,
                                     default=INTEREST_RATE, server_default="0.15")

    status               = db.Column(db.String(16), nullable=False, default="PENDING", index=True)
    guarantor            = db.Column(db.JSON, nullable=False)
    agreement_url        = db.Column(db.Text)

    created_at           = db.Column(db.DateTime, nullable=False, default=datetime.utcnow, index=True)
    approved_at          = db.Column(db.DateTime)
    declined_at          = db.Column(db.DateTime)
    decline_reason       = db.Column(db.Text)
    disbursed_at         = db.Column(db.DateTime)
    due_date             = db.Column(db.DateTime)
    payout_phone         = db.Column(db.String(20))
    payout_submitted_at  = db.Column(db.DateTime)
    repaid_at            = db.Column(db.DateTime)

    # ---- reminder tracking (set by `flask send-reminders`) ----
    reminder_before_sent = db.Column(db.Boolean, nullable=False, default=False, server_default="0")
    reminder_due_sent    = db.Column(db.Boolean, nullable=False, default=False, server_default="0")
    reminder_after_sent  = db.Column(db.Boolean, nullable=False, default=False, server_default="0")

    def to_dict(self):
        amount = float(self.amount)
        rate = float(self.interest_rate) if self.interest_rate is not None else INTEREST_RATE
        borrower = self.borrower

        data = {
            "id":                 self.id,
            "borrowerName":       self.borrower_name,
            "idNumber":           self.borrower_id_number,
            "phone":              self.borrower_phone,
            "amount":             amount,
            "approvedAmount":     float(self.approved_amount) if self.approved_amount is not None else None,
            "interestRate":       round(rate, 4),
            "status":             self.status,
            "guarantor":          self.guarantor,
            "agreementUrl":       self.agreement_url,
            "createdAt":          self.created_at.isoformat() if self.created_at else None,
            "approvedAt":         self.approved_at.isoformat() if self.approved_at else None,
            "declinedAt":         self.declined_at.isoformat() if self.declined_at else None,
            "declineReason":      self.decline_reason,
            "disbursedAt":        self.disbursed_at.isoformat() if self.disbursed_at else None,
            "dueDate":            self.due_date.isoformat() if self.due_date else None,
            "payoutPhone":        self.payout_phone,
            "payoutSubmittedAt":  self.payout_submitted_at.isoformat() if self.payout_submitted_at else None,
            "repaidAt":           self.repaid_at.isoformat() if self.repaid_at else None,
            "interest":           round(amount * rate),
            "totalDue":           round(amount * (1 + rate)),
            "borrowerLimit":      int(float(borrower.limit_amount)) if borrower else None,
            "borrowerLevel":      borrower.level if borrower else None,
        }

        if self.status == "REPAID":
            from app.models.payment import Payment
            received = (Payment.query
                        .filter_by(loan_id=self.id, status="received")
                        .order_by(Payment.confirmed_at.desc()).first())
            if received:
                data["receipt"] = {
                    "paymentId": received.id,
                    "number":    f"RCPT-{received.id:08d}",
                }

        return data