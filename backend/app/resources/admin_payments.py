from datetime import datetime
from flask import request
from flask_restful import Resource
from flask_jwt_extended import jwt_required, get_jwt
from app.extensions import db
from app.models.payment import Payment
from app.models.user import User
from app.models.loan import Loan, INTEREST_RATE
from app.utils import alerts


class AdminPayments(Resource):
    @jwt_required()
    def get(self):
        if get_jwt().get("role") != "developer":
            return {"error": "Developer access required"}, 403
        payments = Payment.query.order_by(Payment.submitted_at.desc()).all()
        items = []
        for p in payments:
            user = db.session.get(User, p.user_id)
            items.append(p.to_admin_dict(user))
        return {"items": items}


class AdminPaymentConfirm(Resource):
    @jwt_required()
    def post(self, payment_id):
        if get_jwt().get("role") != "developer":
            return {"error": "Developer access required"}, 403
        p = db.session.get(Payment, payment_id)
        if not p:
            return {"error": "Payment not found"}, 404
        if p.status != "confirm":
            return {"error": f"Cannot confirm a payment in status {p.status}"}, 409

        loan = db.session.get(Loan, p.loan_id)
        d = request.get_json(silent=True) or {}
        force = bool(d.get("force"))

        # ---- Underpayment check ----
        warning = None
        if loan:
            rate = float(loan.interest_rate) if loan.interest_rate is not None else INTEREST_RATE
            expected = round(float(loan.amount) * (1 + rate), 2)
            paid = round(float(p.amount), 2)
            shortfall = round(expected - paid, 2)
            if shortfall > 0.01:
                if not force:
                    return {
                        "error": (
                            f"Underpayment: borrower paid KES {paid:,.0f} but the loan "
                            f"expects KES {expected:,.0f} (short by KES {shortfall:,.0f}). "
                            f"Pass force=true to confirm anyway, or reject this payment."
                        ),
                        "code": "UNDERPAID",
                        "shortfall": shortfall,
                        "expected":  expected,
                        "paid":      paid,
                    }, 409
                warning = f"Underpaid by KES {shortfall:,.0f} — accepted with force."

        p.status = "received"
        p.confirmed_at = datetime.utcnow()
        if loan and loan.status == "DISBURSED":
            loan.status = "REPAID"
            loan.repaid_at = datetime.utcnow()
        db.session.commit()

        # Alert the borrower that their payment was confirmed + loan repaid
        if loan:
            borrower = db.session.get(User, loan.user_id)
            if borrower:
                alerts.alert_payment_confirmed(p, loan, borrower)

        resp = {"ok": True}
        if warning:
            resp["warning"] = warning
        return resp


class AdminPaymentReject(Resource):
    @jwt_required()
    def post(self, payment_id):
        if get_jwt().get("role") != "developer":
            return {"error": "Developer access required"}, 403
        p = db.session.get(Payment, payment_id)
        if not p:
            return {"error": "Payment not found"}, 404
        if p.status != "confirm":
            return {"error": f"Cannot reject a payment in status {p.status}"}, 409
        p.status = "rejected"
        p.rejected_at = datetime.utcnow()
        db.session.commit()
        return {"ok": True}


class AdminPaymentPaid(Resource):
    @jwt_required()
    def post(self, payment_id):
        if get_jwt().get("role") != "developer":
            return {"error": "Developer access required"}, 403
        p = db.session.get(Payment, payment_id)
        if not p:
            return {"error": "Payment not found"}, 404
        if p.status != "overdue":
            return {"error": f"Cannot mark paid a payment in status {p.status}"}, 409
        p.status = "received"
        p.confirmed_at = datetime.utcnow()
        p.notes = "Marked paid by developer"
        loan = db.session.get(Loan, p.loan_id)
        if loan and loan.status == "DISBURSED":
            loan.status = "REPAID"
            loan.repaid_at = datetime.utcnow()
        db.session.commit()
        return {"ok": True}


class AdminPaymentRemind(Resource):
    @jwt_required()
    def post(self, payment_id):
        if get_jwt().get("role") != "developer":
            return {"error": "Developer access required"}, 403
        p = db.session.get(Payment, payment_id)
        if not p:
            return {"error": "Payment not found"}, 404
        data = request.get_json(silent=True) or {}

        # Send real email via Brevo to the borrower
        from app.utils.email_brevo import send_email, build_email
        user = db.session.get(User, p.user_id)
        sent = False
        if user and user.email:
            html = build_email(
                title="Payment reminder",
                body_html=(
                    f"<p>Hello {user.full_name},</p>"
                    f"<p>{data.get('message', '')}</p>"
                    f"<p><strong>Amount:</strong> KES {float(p.amount):,.0f}</p>"
                    f"<p>Please pay in the app or to the BorrowBee M-Pesa number.</p>"
                ),
                cta_text="Open BorrowBee",
                cta_url="http://localhost:5173/app/pay",
            )
            sent = send_email(user.email, "BorrowBee payment reminder", html)

        return {"ok": True, "email_sent": sent}