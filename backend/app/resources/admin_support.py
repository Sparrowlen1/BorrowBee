from datetime import datetime
from flask import request
from flask_restful import Resource
from flask_jwt_extended import jwt_required, get_jwt
from app.extensions import db
from app.models.support import SupportTicket, SupportMessage
from app.models.user import User


class AdminSupportList(Resource):
    @jwt_required()
    def get(self):
        if get_jwt().get("role") != "developer":
            return {"error": "Developer access required"}, 403
        tickets = SupportTicket.query.order_by(SupportTicket.updated_at.desc()).all()
        items = []
        for t in tickets:
            user = db.session.get(User, t.user_id)
            items.append(t.to_admin_dict(user))
        return {"items": items}


class AdminSupportReply(Resource):
    @jwt_required()
    def post(self, ticket_id):
        if get_jwt().get("role") != "developer":
            return {"error": "Developer access required"}, 403
        ticket = db.session.get(SupportTicket, ticket_id)
        if not ticket: return {"error": "Ticket not found"}, 404
        data = request.get_json(silent=True) or {}
        text = (data.get("text") or "").strip()
        if not text: return {"error": "text is required"}, 400

        db.session.add(SupportMessage(ticket_id=ticket.id, role="a", body=text))
        ticket.admin_unread = False
        ticket.updated_at = datetime.utcnow()
        db.session.commit()
        return {"ok": True}


class AdminSupportResolve(Resource):
    @jwt_required()
    def post(self, ticket_id):
        if get_jwt().get("role") != "developer":
            return {"error": "Developer access required"}, 403
        ticket = db.session.get(SupportTicket, ticket_id)
        if not ticket: return {"error": "Ticket not found"}, 404
        ticket.status = "resolved"
        ticket.admin_unread = False
        db.session.commit()
        return {"ok": True}


class AdminSupportReopen(Resource):
    @jwt_required()
    def post(self, ticket_id):
        if get_jwt().get("role") != "developer":
            return {"error": "Developer access required"}, 403
        ticket = db.session.get(SupportTicket, ticket_id)
        if not ticket: return {"error": "Ticket not found"}, 404
        ticket.status = "open"
        db.session.commit()
        return {"ok": True}