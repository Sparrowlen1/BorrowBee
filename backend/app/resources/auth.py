from datetime import datetime, timezone
from flask import request, jsonify
from flask_restful import Resource
from flask_jwt_extended import (
    create_access_token, create_refresh_token,
    jwt_required, get_jwt_identity, get_jwt,
    set_access_cookies, set_refresh_cookies, unset_jwt_cookies,
)
from app.extensions import db, limiter
from app.models.user import User
from app.models.token_blocklist import TokenBlocklist


def _issue_cookies(resp, user):
    """Cookie-based auth — for borrowers only."""
    access = create_access_token(
        identity=str(user.id),
        additional_claims={
            "role": user.role, "email": user.email,
            "epoch": user.token_epoch or 0,
        },
    )
    refresh = create_refresh_token(
        identity=str(user.id),
        additional_claims={"epoch": user.token_epoch or 0},
    )
    set_access_cookies(resp, access)
    set_refresh_cookies(resp, refresh)
    return resp


def _issue_bearer(user):
    """Bearer-token auth — for developers only."""
    access = create_access_token(
        identity=str(user.id),
        additional_claims={
            "role": user.role, "email": user.email,
            "epoch": user.token_epoch or 0,
        },
    )
    refresh = create_refresh_token(
        identity=str(user.id),
        additional_claims={"epoch": user.token_epoch or 0},
    )
    return access, refresh


class Register(Resource):
    decorators = [limiter.limit("10 per hour")]

    def post(self):
        d = request.get_json(silent=True) or {}

        email     = (d.get("email") or "").strip().lower()
        id_number = (d.get("id_number") or d.get("idNumber") or "").strip()
        password  = d.get("password") or d.get("pin") or ""
        name      = (d.get("full_name") or d.get("name") or d.get("borrowerName") or "").strip()
        phone     = (d.get("phone") or "").strip()

        if not password or len(password) < 4:
            return {"error": "password/PIN required (min 4 characters)"}, 400
        if not name:
            return {"error": "Full name is required"}, 400
        if not email and not id_number:
            return {"error": "Provide an email OR an ID number"}, 400
        if id_number and len(id_number) < 6:
            return {"error": "ID number looks too short"}, 400

        if email and User.query.filter_by(email=email).first():
            return {"error": "Email already registered"}, 409
        if id_number and User.query.filter_by(id_number=id_number).first():
            return {"error": "ID number already registered"}, 409

        user = User(
            email=email or None,
            full_name=name,
            phone=phone,
            id_number=id_number or None,
            role="borrower",   # self-registration is always a borrower
        )
        user.set_password(password)
        db.session.add(user)
        db.session.commit()

        resp = jsonify({"user": user.to_dict()})
        return _issue_cookies(resp, user)


class Login(Resource):
    decorators = [limiter.limit("20 per minute")]

    def post(self):
        d = request.get_json(silent=True) or {}

        email     = (d.get("email") or "").strip().lower()
        id_number = (d.get("id_number") or d.get("idNumber") or "").strip()
        password  = d.get("password") or d.get("pin") or ""

        user = None
        if email:
            user = User.query.filter_by(email=email).first()
        elif id_number:
            user = User.query.filter_by(id_number=id_number).first()

        if not user or not user.check_password(password):
            return {"error": "Invalid credentials"}, 401
        if not user.is_active:
            return {"error": "Account disabled"}, 403

        # ---------- Developer → bearer token, no cookies ----------
        if user.role == "developer":
            access, refresh = _issue_bearer(user)
            return {
                "user": user.to_dict(),
                "access_token": access,
                "refresh_token": refresh,
                "token_type": "bearer",
            }

        # ---------- Borrower → cookies ----------
        resp = jsonify({"user": user.to_dict()})
        return _issue_cookies(resp, user)


class Refresh(Resource):
    @jwt_required(refresh=True)
    def post(self):
        user = db.session.get(User, int(get_jwt_identity()))
        if not user or not user.is_active:
            return {"error": "User unavailable"}, 401

        access = create_access_token(
            identity=str(user.id),
            additional_claims={
                "role": user.role, "email": user.email,
                "epoch": user.token_epoch or 0,
            },
        )

        # Developer → return access token in body (bearer mode)
        if user.role == "developer":
            return {"user": user.to_dict(), "access_token": access}

        # Borrower → set cookie
        resp = jsonify({"user": user.to_dict()})
        set_access_cookies(resp, access)
        return resp


class Logout(Resource):
    @jwt_required(verify_type=False)
    def post(self):
        t = get_jwt()
        role = t.get("role")

        db.session.add(TokenBlocklist(
            jti=t["jti"],
            token_type=t["type"],
            user_id=int(get_jwt_identity()) if get_jwt_identity() else None,
            expires_at=datetime.fromtimestamp(t["exp"], tz=timezone.utc),
        ))
        db.session.commit()

        resp = jsonify({"message": "Logged out"})
        # Only unset cookies for cookie-based (borrower) sessions.
        # Developer's bearer token is blocklisted above; their client
        # discards the local token on its side.
        if role != "developer":
            unset_jwt_cookies(resp)
        return resp


class Me(Resource):
    @jwt_required()
    def get(self):
        user = db.session.get(User, int(get_jwt_identity()))
        if not user:
            return {"error": "Not found"}, 404
        return {"user": user.to_dict()}

    @jwt_required()
    def patch(self):
        user = db.session.get(User, int(get_jwt_identity()))
        if not user:
            return {"error": "Not found"}, 404
        d = request.get_json(silent=True) or {}
        if "full_name" in d and d["full_name"]: user.full_name = d["full_name"]
        if "phone"     in d and d["phone"]:     user.phone     = d["phone"]
        if "id_number" in d and d["id_number"]: user.id_number = d["id_number"]
        db.session.commit()
        return {"user": user.to_dict()}