from datetime import datetime
from flask import request
from flask_restful import Resource
from flask_jwt_extended import jwt_required, get_jwt
from app.extensions import db
from app.models.user import User
from app.models.loan import Loan


def _loan_status_label(loan):
    if loan.status == "PENDING":   return "Pending"
    if loan.status == "APPROVED":  return "Approved"
    if loan.status == "DECLINED":  return "Declined"
    if loan.status == "REPAID":    return "Repaid on time"
    if loan.status == "DISBURSED":
        if loan.due_date and loan.due_date < datetime.utcnow():
            return "Overdue"
        return "Active"
    return loan.status


def _loan_is_overdue(loan):
    return (loan.status == "DISBURSED"
            and loan.due_date is not None
            and loan.due_date < datetime.utcnow())


def _date_str(dt):
    if dt is None: return ""
    return f"{dt.day} {dt.strftime('%b %Y')}"


def _guarantor_str(loan):
    if not loan or not loan.guarantor: return "—"
    g = loan.guarantor
    name = g.get("name", "")
    phone = g.get("phone", "")
    return f"{name} · {phone}" if name else "—"


class AdminBorrowers(Resource):
    @jwt_required()
    def get(self):
        if get_jwt().get("role") != "developer":
            return {"error": "Developer access required"}, 403

        users = (User.query.filter_by(role="borrower")
                 .order_by(User.created_at.desc()).all())

        items = []
        for u in users:
            loans = (Loan.query.filter_by(user_id=u.id)
                     .order_by(Loan.created_at.desc()).all())

            loan_rows = []
            for l in loans:
                amt = float(l.amount)
                loan_rows.append({
                    "d": _date_str(l.created_at),
                    "a": amt,
                    "s": _loan_status_label(l),
                    "t": round(amt * 1.15),
                })

            items.append({
                "id":        u.id,
                "name":      u.full_name,
                "nid":       u.id_number or "-",
                "phone":     u.phone or "-",
                "joined":    _date_str(u.created_at),
                "status":    "blocked" if u.is_blocked else "active",
                "limit":     int(float(u.limit_amount)),
                "level":     u.level,
                "loans":     loan_rows,
                "guarantor": _guarantor_str(loans[0] if loans else None),
                "overdue":   any(_loan_is_overdue(l) for l in loans),
            })

        return {"items": items}


class AdminBorrowerLimit(Resource):
    @jwt_required()
    def post(self, user_id):
        if get_jwt().get("role") != "developer":
            return {"error": "Developer access required"}, 403
        user = db.session.get(User, user_id)
        if not user or user.role != "borrower":
            return {"error": "Borrower not found"}, 404

        data = request.get_json(silent=True) or {}
        try:
            limit = float(data.get("limit"))
            if limit < 500: raise ValueError
        except (TypeError, ValueError):
            return {"error": "limit must be a number >= 500"}, 400

        user.limit_amount = limit
        db.session.commit()
        return {"ok": True, "limit": int(limit)}


class AdminBorrowerBlock(Resource):
    @jwt_required()
    def post(self, user_id):
        if get_jwt().get("role") != "developer":
            return {"error": "Developer access required"}, 403
        user = db.session.get(User, user_id)
        if not user or user.role != "borrower":
            return {"error": "Borrower not found"}, 404
        user.is_blocked = True
        db.session.commit()
        return {"ok": True}


class AdminBorrowerUnblock(Resource):
    @jwt_required()
    def post(self, user_id):
        if get_jwt().get("role") != "developer":
            return {"error": "Developer access required"}, 403
        user = db.session.get(User, user_id)
        if not user or user.role != "borrower":
            return {"error": "Borrower not found"}, 404
        user.is_blocked = False
        db.session.commit()
        return {"ok": True}