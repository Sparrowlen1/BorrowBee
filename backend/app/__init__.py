from flask import Flask, jsonify
import click

from app.config import Config
from app.extensions import db, migrate, jwt, bcrypt, cors, limiter


def create_app(config_class=Config):
    app = Flask(__name__)
    app.config.from_object(config_class)

    db.init_app(app)
    migrate.init_app(app, db)
    jwt.init_app(app)
    bcrypt.init_app(app)
    cors.init_app(app, supports_credentials=True, origins=app.config["CORS_ORIGINS"])
    limiter.init_app(app)

    # ---- JWT revocation: blocklist + epoch ----
    from app.models.token_blocklist import TokenBlocklist

    @jwt.token_in_blocklist_loader
    def is_revoked(jwt_header, jwt_payload):
        # 1) Explicit blocklist (per-token logout)
        if db.session.query(TokenBlocklist.id).filter_by(
                jti=jwt_payload["jti"]).first() is not None:
            return True

        # 2) Epoch check — "sign out all devices" bumps User.token_epoch.
        #    If the token's epoch claim ≠ the user's current epoch, it's stale.
        epoch_claim = jwt_payload.get("epoch")
        if epoch_claim is not None:
            uid = jwt_payload.get("sub")
            if uid:
                from app.models.user import User
                user = db.session.get(User, int(uid))
                if user and (user.token_epoch or 0) != epoch_claim:
                    return True

        return False

    @jwt.revoked_token_loader
    def revoked_callback(jwt_header, jwt_payload):
        return jsonify(error="Token has been revoked"), 401

    # ---- Ensure every model is imported for alembic autogenerate ----
    # IMPORTANT: use `from app import models` NOT `import app.models`.
    from app import models  # noqa: F401

    # ---- Routes ----
    from app.routes import register_routes
    register_routes(app)

    # ================================================================
    # CLI COMMANDS
    # ================================================================

    @app.cli.command("create-developer")
    @click.option("--email", required=True)
    @click.option("--password", required=True)
    @click.option("--name", required=True)
    def create_developer(email, password, name):
        """Create a developer (admin) account. Use for bootstrapping the first admin."""
        from app.models.user import User
        email = email.lower().strip()
        if User.query.filter_by(email=email).first():
            click.echo(f"User {email} already exists.")
            return
        u = User(email=email, full_name=name, role="developer")
        u.set_password(password)
        db.session.add(u)
        db.session.commit()
        click.echo(f"Developer created: {email}")

    @app.cli.command("send-reminders")
    def send_reminders_cmd():
        """Send due-soon / due-today / overdue email reminders to borrowers.

        Run via cron daily (see backend/logs/ for example crontab):
            0 9 * * * cd /path/backend && flask --app run.py send-reminders
        """
        from app.utils.reminders import send_reminders
        result = send_reminders()
        click.echo(f"Checked {result['checked']} disbursed loan(s).")
        sent = result["sent"]
        click.echo(
            f"Sent: {sent['before']} before-due, "
            f"{sent['due']} due-today, "
            f"{sent['after']} overdue"
        )
        skipped = result["skipped"]
        click.echo(
            f"Skipped: {skipped['no_email']} (no email), "
            f"{skipped['disabled']} (disabled in settings), "
            f"{skipped['already_sent']} (already sent)"
        )

    @app.cli.command("prune-tokens")
    def prune_tokens_cmd():
        """Delete expired rows from token_blocklist (run weekly via cron)."""
        from datetime import datetime
        from app.models.token_blocklist import TokenBlocklist
        cutoff = datetime.utcnow()
        n = TokenBlocklist.query.filter(
            TokenBlocklist.expires_at < cutoff
        ).delete(synchronize_session=False)
        db.session.commit()
        click.echo(f"Deleted {n} expired token(s).")

    @app.cli.command("seed-settings")
    def seed_settings_cmd():
        """Insert any missing default settings keys (safe to re-run)."""
        from app.models.setting import ensure_defaults
        ensure_defaults()
        click.echo("Settings defaults ensured.")

    return app