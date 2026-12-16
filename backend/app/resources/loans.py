import re
from datetime import datetime, timedelta
from flask import request
from flask_restful import Resource
from flask_jwt_extended import jwt_required, get_jwt, get_jwt_identity
from app.extensions import db
from app.models.loan import Loan, LOAN_TERM_DAYS, MAX_LOAN_AMOUNT, INTEREST_RATE
from app.models.user import User
from app.models.payment import Payment
from app.models.setting import Setting, DEFAULTS
from app.utils import alerts


def _is_developer():
    return get_jwt().get("role") == "developer"


def _normalize_phone(raw):
    s = re.sub(r"\D", "", raw or "")
    if s.startswith("254") and len(s) == 12:
        s = "0" + s[3:]
    if re.fullmatch(r"(07|01)\d{8}", s):
        return s
    return None


def _current_interest_rate():
    """Read the current interest rate from settings, as a decimal (0.15)."""
    s = db.session.get(Setting, "loan_terms")
    terms = s.value if s else DEFAULTS["loan_terms"]
    pct = float(terms.get("interestPct", 15))
    return round(pct / 100.0, 4)


def _not_borrower():
    return {
        "error": "Only borrowers can use this endpoint. You're signed in as a developer.",
        "code": "NOT_BORROWER",
    }, 403


def _not_developer():
    return {"error": "Developer access required", "code": "NOT_DEVELOPER"}, 403


class Health(Resource):
    def get(self):
        return {"ok": True, "mode": "real"}


class LoanList(Resource):
    @jwt_required()
    def get(self):
        if _is_developer():
            loans = Loan.query.order_by(Loan.created_at.desc()).all()
        else:
            uid = int(get_jwt_identity())
            loans = (Loan.query.filter_by(user_id=uid)
                     .order_by(Loan.created_at.desc()).all())
        return [l.to_dict() for l in loans]

    @jwt_required()
    def post(self):
        if _is_developer():
            return _not_borrower()
        user = db.session.get(User, int(get_jwt_identity()))
        d = request.get_json(silent=True) or {}

        required = ["borrowerName", "idNumber", "phone", "amount", "guarantor"]
        missing = [f for f in required if d.get(f) in (None, "")]
        if missing:
            return {"error": f"Missing required fields: {', '.join(missing)}"}, 400

        try:
            amount = float(d["amount"])
            if amount <= 0:
                raise ValueError
        except (TypeError, ValueError):
            return {"error": "amount must be a positive number"}, 400

        if amount > MAX_LOAN_AMOUNT:
            return {"error": f"Maximum loan amount is KES {MAX_LOAN_AMOUNT:,}"}, 400

        # Pin the interest rate at creation time from the current settings.
        rate = _current_interest_rate()

        loan = Loan(
            user_id=user.id,
            borrower_name=d["borrowerName"],
            borrower_id_number=d["idNumber"],
            borrower_phone=d["phone"],
            amount=amount,
            interest_rate=rate,
            guarantor=d["guarantor"],
            agreement_url=d.get("agreementUrl"),
            status="PENDING",
        )
        db.session.add(loan)
        db.session.commit()
        alerts.alert_new_loan(loan, user)
        return loan.to_dict(), 201


class LoanItem(Resource):
    @jwt_required()
    def get(self, loan_id):
        loan = db.session.get(Loan, loan_id)
        if not loan:
            return {"error": "Loan not found"}, 404
        if not _is_developer() and loan.user_id != int(get_jwt_identity()):
            return {"error": "Loan not found"}, 404
        return loan.to_dict()

    @jwt_required()
    def delete(self, loan_id):
        if not _is_developer():
            return _not_developer()
        loan = db.session.get(Loan, loan_id)
        if not loan:
            return {"error": "Loan not found"}, 404
        if loan.status not in ("APPROVED", "DECLINED"):
            return {"error": (
                f"Only APPROVED or DECLINED loans can be deleted. "
                f"This loan is {loan.status}.")}, 409
        if Payment.query.filter_by(loan_id=loan_id).first():
            return {"error": "Cannot delete a loan that has payments recorded."}, 409
        db.session.delete(loan)
        db.session.commit()
        return {"ok": True}


class LoanApprove(Resource):
    @jwt_required()
    def post(self, loan_id):
        if not _is_developer():
            return _not_developer()
        loan = db.session.get(Loan, loan_id)
        if not loan:
            return {"error": "Loan not found"}, 404
        if loan.status != "PENDING":
            return {"error": f"Cannot approve a loan in status {loan.status}"}, 409

        d = request.get_json(silent=True) or {}
        try:
            override = d.get("amount")
            if override is not None and override != "":
                approved = float(override)
                if approved <= 0:
                    return {"error": "amount must be positive"}, 400
            else:
                approved = float(loan.amount)
        except (TypeError, ValueError):
            return {"error": "amount must be a number"}, 400

        if approved > MAX_LOAN_AMOUNT:
            return {"error": f"Maximum approved amount is KES {MAX_LOAN_AMOUNT:,}"}, 400

        loan.amount          = approved
        loan.approved_amount = approved
        loan.status          = "APPROVED"
        loan.approved_at     = datetime.utcnow()

        borrower = db.session.get(User, loan.user_id)
        if borrower and approved > float(borrower.limit_amount or 0):
            borrower.limit_amount = approved

        db.session.commit()

        if borrower:
            alerts.alert_loan_approved(loan, borrower)

        return loan.to_dict()


class LoanDecline(Resource):
    @jwt_required()
    def post(self, loan_id):
        if not _is_developer():
            return _not_developer()
        loan = db.session.get(Loan, loan_id)
        if not loan:
            return {"error": "Loan not found"}, 404
        if loan.status != "PENDING":
            return {"error": f"Cannot decline a loan in status {loan.status}"}, 409
        d = request.get_json(silent=True) or {}
        loan.status         = "DECLINED"
        loan.declined_at    = datetime.utcnow()
        loan.decline_reason = d.get("reason")
        db.session.commit()

        borrower = db.session.get(User, loan.user_id)
        if borrower:
            alerts.alert_loan_declined(loan, borrower)

        return loan.to_dict()


class LoanSubmitPayout(Resource):
    @jwt_required()
    def post(self, loan_id):
        if _is_developer():
            return _not_borrower()
        loan = db.session.get(Loan, loan_id)
        if not loan:
            return {"error": "Loan not found"}, 404
        if loan.user_id != int(get_jwt_identity()):
            return {
                "error": "This loan belongs to a different account. Please sign in as its owner.",
                "code": "NOT_OWNER",
            }, 403
        if loan.status != "APPROVED":
            return {"error": (
                f"Loan is {loan.status}. Payout number can only be submitted "
                f"after the loan is APPROVED.")}, 409

        d = request.get_json(silent=True) or {}
        phone = _normalize_phone(d.get("phone"))
        if not phone:
            return {"error": "Enter a valid 10-digit M-Pesa number (07XX or 01XX)"}, 400

        loan.payout_phone        = phone
        loan.payout_submitted_at = datetime.utcnow()
        db.session.commit()
        return loan.to_dict()


class LoanDisburse(Resource):
    @jwt_required()
    def post(self, loan_id):
        if not _is_developer():
            return _not_developer()
        loan = db.session.get(Loan, loan_id)
        if not loan:
            return {"error": "Loan not found"}, 404
        if loan.status != "APPROVED":
            return {"error": f"Cannot disburse a loan in status {loan.status}"}, 409

        d = request.get_json(silent=True) or {}
        admin_phone = _normalize_phone(d.get("phone"))
        if d.get("phone") and not admin_phone:
            return {"error": "Admin override phone is not a valid 10-digit M-Pesa number"}, 400

        phone_to_use = admin_phone or loan.payout_phone or loan.borrower_phone
        now = datetime.utcnow()
        loan.status       = "DISBURSED"
        loan.disbursed_at = now
        loan.due_date     = now + timedelta(days=LOAN_TERM_DAYS)
        loan.payout_phone = phone_to_use
        db.session.commit()

        borrower = db.session.get(User, loan.user_id)
        if borrower:
            alerts.alert_loan_disbursed(loan, borrower)

        return loan.to_dict()


class LoanRepay(Resource):
    @jwt_required()
    def post(self, loan_id):
        loan = db.session.get(Loan, loan_id)
        if not loan:
            return {"error": "Loan not found"}, 404
        if not _is_developer() and loan.user_id != int(get_jwt_identity()):
            return {"error": "Loan not found"}, 404
        if loan.status != "DISBURSED":
            return {"error": f"Cannot repay a loan in status {loan.status}"}, 409
        loan.status    = "REPAID"
        loan.repaid_at = datetime.utcnow()
        db.session.commit()
        return loan.to_dict()