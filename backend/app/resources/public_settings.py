from flask_restful import Resource
from app.extensions import db
from app.models.setting import Setting, DEFAULTS


class PublicSettings(Resource):
    """Unauthenticated: borrower pages read current M-Pesa number, interest etc."""
    def get(self):
        def get(key):
            s = db.session.get(Setting, key)
            return s.value if s else DEFAULTS.get(key, {})
        return {
            "payment":    get("payment"),
            "loan_terms": get("loan_terms"),
            "reminders":  get("reminders"),
            "agreement":  get("agreement"),
            "support":    get("support"),   # NEW
        }