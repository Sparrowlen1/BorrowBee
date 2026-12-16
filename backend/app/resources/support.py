from datetime import datetime
from flask import request
from flask_restful import Resource
from flask_jwt_extended import jwt_required, get_jwt, get_jwt_identity
from app.extensions import db
from app.models.support import SupportTicket, SupportMessage
from app.models.user import User
from app.utils import alerts


class UserSupportTickets(Resource):
    @jwt_required()
    def get(self):
        uid = int(get_jwt_identity())
        tickets = (SupportTicket.query.filter_by(user_id=uid)
                   .order_by(SupportTicket.updated_at.desc()).all())
        return {"items": [t.to_user_dict() for t in tickets]}

    @jwt_required()
    def post(self):
        if get_jwt().get("role") != "borrower":
            return {"error": "Only borrowers can create tickets"}, 403
        uid = int(get_jwt_identity())
        d = request.get_json(silent=True) or {}
        subject = (d.get("subject") or "").strip()
        body    = (d.get("body") or d.get("text") or "").strip()
        context = (d.get("context") or "").strip() or None

        if not subject: return {"error": "subject is required"}, 400
        if not body:    return {"error": "body is required"}, 400

        ticket = SupportTicket(
            user_id=uid, subject=subject, context=context,
            status="open", admin_unread=True,
        )
        db.session.add(ticket)
        db.session.flush()
        db.session.add(SupportMessage(ticket_id=ticket.id, role="u", body=body))
        db.session.commit()

        user = db.session.get(User, uid)
        if user:
            alerts.alert_new_support(ticket, user)

        return {"ticket": ticket.to_user_dict()}, 201


class UserSupportReply(Resource):
    @jwt_required()
    def post(self, ticket_id):
        uid = int(get_jwt_identity())
        ticket = db.session.get(SupportTicket, ticket_id)
        if not ticket or ticket.user_id != uid:
            return {"error": "Ticket not found"}, 404
        d = request.get_json(silent=True) or {}
        text = (d.get("text") or d.get("body") or "").strip()
        if not text: return {"error": "text is required"}, 400

        db.session.add(SupportMessage(ticket_id=ticket.id, role="u", body=text))
        ticket.admin_unread = True
        ticket.updated_at = datetime.utcnow()
        db.session.commit()
        return {"ok": True}