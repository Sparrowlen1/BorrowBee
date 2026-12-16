from flask_restful import Resource
from flask_jwt_extended import jwt_required, get_jwt
from app.models.loan import Loan
from app.models.payment import Payment
from app.models.support import SupportTicket


class AdminCounts(Resource):
    @jwt_required()
    def get(self):
        if get_jwt().get("role") != "developer":
            return {"error": "Developer access required"}, 403
        return {
            "requests": Loan.query.filter_by(status="PENDING").count(),
            "payments": Payment.query.filter_by(status="confirm").count(),
            "support":  SupportTicket.query.filter_by(admin_unread=True).count(),
        }