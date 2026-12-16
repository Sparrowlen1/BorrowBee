from flask import jsonify, request
from flask_restful import Resource
from flask_jwt_extended import (
    jwt_required, get_jwt, get_jwt_identity,
    create_access_token, create_refresh_token,
    set_access_cookies, set_refresh_cookies,
)
from app.extensions import db
from app.models.setting import Setting
from app.models.user import User


def _set_setting(key, value, user_id):
    s = db.session.get(Setting, key)
    if s:
        s.value = value
        s.updated_by = user_id
    else:
        db.session.add(Setting(key=key, value=value, updated_by=user_id))
    db.session.commit()


class AdminSettingPayment(Resource):
    @jwt_required()
    def post(self):
        if get_jwt().get("role") != "developer":
            return {"error": "Developer access required"}, 403
        d = request.get_json(silent=True) or {}
        mpesa = (d.get("mpesa") or "").strip()
        if not mpesa:
            return {"error": "mpesa number required"}, 400
        _set_setting("payment", {
            "mpesa": mpesa,
            "name":  (d.get("name") or "BorrowBee").strip(),
            "card":  bool(d.get("card", True)),
        }, int(get_jwt_identity()))
        return {"ok": True}


class AdminSettingLoanTerms(Resource):
    @jwt_required()
    def post(self):
        if get_jwt().get("role") != "developer":
            return {"error": "Developer access required"}, 403
        d = request.get_json(silent=True) or {}
        try:
            ir = float(d.get("interestPct", 15))
            td = int(d.get("termDays", 30))
            nl = float(d.get("newBorrowerLimit", 5000))
            aw = int(d.get("approvalMinutes", 30))
        except (TypeError, ValueError):
            return {"error": "invalid numbers"}, 400
        if not (0 <= ir <= 100) or not (1 <= td <= 365) or nl < 500 or aw < 5:
            return {"error": "out of range"}, 400
        _set_setting("loan_terms", {
            "interestPct": ir, "termDays": td,
            "newBorrowerLimit": nl, "approvalMinutes": aw,
        }, int(get_jwt_identity()))
        return {"ok": True}


class AdminSettingReminders(Resource):
    @jwt_required()
    def post(self):
        if get_jwt().get("role") != "developer":
            return {"error": "Developer access required"}, 403
        d = request.get_json(silent=True) or {}
        _set_setting("reminders", {
            "before3": bool(d.get("before3", True)),
            "onDue":   bool(d.get("onDue", True)),
            "after1":  bool(d.get("after1", True)),
            "template": d.get("template") or "",
        }, int(get_jwt_identity()))
        return {"ok": True}


class AdminSettingAgreement(Resource):
    @jwt_required()
    def post(self):
        if get_jwt().get("role") != "developer":
            return {"error": "Developer access required"}, 403
        d = request.get_json(silent=True) or {}
        name = (d.get("name") or "").strip()
        if not name:
            return {"error": "name is required"}, 400

        s = db.session.get(Setting, "agreement")
        versions = list(s.value.get("versions", [])) if s and s.value else []
        for v in versions:
            v["current"] = False
        versions.insert(0, {"name": name, "date": "Just now", "current": True})

        _set_setting("agreement", {
            "current": name, "publishedAt": "Just now", "versions": versions,
        }, int(get_jwt_identity()))
        return {"ok": True}


class AdminSettingEmailAlerts(Resource):
    @jwt_required()
    def post(self):
        if get_jwt().get("role") != "developer":
            return {"error": "Developer access required"}, 403
        d = request.get_json(silent=True) or {}
        _set_setting("email_alerts", {
            "newRequest": bool(d.get("newRequest", True)),
            "mpesaCode":  bool(d.get("mpesaCode", True)),
            "supportMsg": bool(d.get("supportMsg", True)),
        }, int(get_jwt_identity()))
        return {"ok": True}


class AdminSettingSupport(Resource):
    """POST /api/admin/settings/support — edit the public support email."""
    @jwt_required()
    def post(self):
        if get_jwt().get("role") != "developer":
            return {"error": "Developer access required"}, 403
        d = request.get_json(silent=True) or {}
        email = (d.get("email") or "").strip().lower()
        # Lightweight email check
        if "@" not in email or "." not in email.split("@")[-1] or len(email) < 5:
            return {"error": "Enter a valid support email"}, 400
        _set_setting("support", {"email": email}, int(get_jwt_identity()))
        return {"ok": True}


class AdminChangePassword(Resource):
    @jwt_required()
    def post(self):
        if get_jwt().get("role") != "developer":
            return {"error": "Developer access required"}, 403
        user = db.session.get(User, int(get_jwt_identity()))
        if not user:
            return {"error": "Not found"}, 404
        d = request.get_json(silent=True) or {}
        if not user.check_password(d.get("currentPassword") or ""):
            return {"error": "Current password is incorrect"}, 400
        new_pw = d.get("newPassword") or ""
        if len(new_pw) < 12:
            return {"error": "New password must be at least 12 characters"}, 400
        user.set_password(new_pw)
        db.session.commit()
        return {"ok": True}


class AdminLogoutAll(Resource):
    @jwt_required()
    def post(self):
        if get_jwt().get("role") != "developer":
            return {"error": "Developer access required"}, 403
        user = db.session.get(User, int(get_jwt_identity()))
        if not user:
            return {"error": "Not found"}, 404
        user.token_epoch = (user.token_epoch or 0) + 1
        db.session.commit()

        resp = jsonify({"ok": True})
        access = create_access_token(
            identity=str(user.id),
            additional_claims={
                "role": user.role, "email": user.email, "epoch": user.token_epoch,
            },
        )
        refresh = create_refresh_token(
            identity=str(user.id),
            additional_claims={"epoch": user.token_epoch},
        )
        set_access_cookies(resp, access)
        set_refresh_cookies(resp, refresh)
        return resp