from datetime import datetime, timedelta
from flask import request
from flask_restful import Resource
from flask_jwt_extended import jwt_required, get_jwt, get_jwt_identity
from app.extensions import db
from app.models.payment import Payment
from app.models.loan import Loan, INTEREST_RATE
from app.models.user import User
from app.utils import alerts

PAYMENT_LIMIT_PER_HOUR = 10


class UserPayments(Resource):
    @jwt_required()
    def get(self):
        uid = int(get_jwt_identity())
        payments = (Payment.query.filter_by(user_id=uid)
                    .order_by(Payment.submitted_at.desc()).all())
        return {
            "items": [
                {
                    "id":          p.id,
                    "loanId":      p.loan_id,
                    "amount":      float(p.amount),
                    "method":      p.method,
                    "code":        p.code,
                    "status":      p.status,
                    "submittedAt": p.submitted_at.isoformat() if p.submitted_at else None,
                    "dueDate":     p.due_date.isoformat() if p.due_date else None,
                }
                for p in payments
            ],
        }

    @jwt_required()
    def post(self):
        if get_jwt().get("role") != "borrower":
            return {"error": "Only borrowers can submit payments"}, 403
        uid = int(get_jwt_identity())

        # ---- Rate limit: 10 submissions per user per hour ----
        one_hour_ago = datetime.utcnow() - timedelta(hours=1)
        recent = Payment.query.filter_by(user_id=uid).filter(
            Payment.submitted_at > one_hour_ago
        ).count()
        if recent >= PAYMENT_LIMIT_PER_HOUR:
            return {
                "error": "You've submitted too many payment requests. "
                         "Please wait an hour and try again."
            }, 429

        d = request.get_json(silent=True) or {}
        loan_id = d.get("loan_id") or d.get("loanId")
        if not loan_id:
            return {"error": "loan_id is required"}, 400

        loan = db.session.get(Loan, loan_id)
        if not loan or loan.user_id != uid:
            return {"error": "Loan not found"}, 404
        if loan.status != "DISBURSED":
            return {"error": f"Loan is {loan.status}, not payable"}, 409

        # Default amount = the loan's total due, using its pinned rate
        rate = float(loan.interest_rate) if loan.interest_rate is not None else INTEREST_RATE
        default_amount = round(float(loan.amount) * (1 + rate), 2)

        try:
            amount = float(d.get("amount") or default_amount)
            if amount <= 0:
                raise ValueError
        except (TypeError, ValueError):
            return {"error": "amount must be a positive number"}, 400

        # Guard against duplicate pending payments for the same loan
        existing = Payment.query.filter_by(
            loan_id=loan.id, user_id=uid, status="confirm"
        ).first()
        if existing:
            return {
                "error": "You already have a payment under review for this loan.",
                "paymentId": existing.id,
            }, 409

        p = Payment(
            loan_id=loan.id, user_id=uid, amount=amount,
            method=d.get("method") or "M-Pesa code",
            code=d.get("code") or "",
            source=d.get("source") or "",
            status="confirm",
            submitted_at=datetime.utcnow(),
            due_date=loan.due_date,
        )
        db.session.add(p)
        db.session.commit()

        user = db.session.get(User, uid)
        if user:
            alerts.alert_new_payment(p, loan, user)

        return {"payment": {"id": p.id, "status": p.status}}, 201