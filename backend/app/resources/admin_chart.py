from datetime import datetime, timedelta
from flask_restful import Resource
from flask_jwt_extended import jwt_required, get_jwt
from app.extensions import db
from app.models.loan import Loan
from app.models.payment import Payment


class AdminChart(Resource):
    """GET /api/admin/chart

    Returns per-month totals for the last 5 calendar months:
      - disbursed: sum of Loan.amount for loans disbursed in that month
      - collected: sum of Payment.amount for payments confirmed in that month

    Empty months show 0. If the whole series is empty, the frontend renders
    a "no data yet" state.
    """
    @jwt_required()
    def get(self):
        if get_jwt().get("role") != "developer":
            return {"error": "Developer access required"}, 403

        now   = datetime.utcnow()
        start = now.replace(day=1) - timedelta(days=130)   # ~4.5 months back

        # Bucket disbursed amounts by (year, month) of disbursed_at
        disb_map = {}
        for l in Loan.query.filter(Loan.disbursed_at >= start).all():
            if not l.disbursed_at:
                continue
            k = (l.disbursed_at.year, l.disbursed_at.month)
            disb_map[k] = disb_map.get(k, 0) + float(l.amount or 0)

        # Bucket received payments by (year, month) of confirmed_at
        coll_map = {}
        for p in Payment.query.filter(
            Payment.status == "received",
            Payment.confirmed_at >= start,
        ).all():
            if not p.confirmed_at:
                continue
            k = (p.confirmed_at.year, p.confirmed_at.month)
            coll_map[k] = coll_map.get(k, 0) + float(p.amount or 0)

        # Build the last 5 months, oldest first
        cursor = now.replace(day=1)
        for _ in range(4):
            if cursor.month == 1:
                cursor = cursor.replace(year=cursor.year - 1, month=12)
            else:
                cursor = cursor.replace(month=cursor.month - 1)

        months, disbursed, collected = [], [], []
        for _ in range(5):
            k = (cursor.year, cursor.month)
            months.append(cursor.strftime("%b"))
            disbursed.append(disb_map.get(k, 0.0))
            collected.append(coll_map.get(k, 0.0))
            if cursor.month == 12:
                cursor = cursor.replace(year=cursor.year + 1, month=1)
            else:
                cursor = cursor.replace(month=cursor.month + 1)

        return {
            "months":    months,
            "disbursed": disbursed,
            "collected": collected,
        }