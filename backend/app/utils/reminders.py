"""
Reminder sender — invoked by `flask send-reminders`.

For each DISBURSED loan whose due date is approaching or past, send an
email reminder via Brevo. Each reminder type is sent at most once per loan
(tracked by `reminder_*_sent` booleans on the Loan row).

Reminder types:
  - before : 3 days before due (triggered when days_to_due <= 3)
  - due    : on due date      (triggered when days_to_due <= 0)
  - after  : 1 day after due  (triggered when days_to_due <= -1)

Settings can disable any type via settings.reminders.{before3, onDue, after1}.
"""
from datetime import datetime
from app.extensions import db
from app.models.loan import Loan, INTEREST_RATE
from app.models.user import User
from app.models.setting import Setting, DEFAULTS
from app.utils.email_brevo import send_email, build_email


def _get_reminder_settings():
    s = db.session.get(Setting, "reminders")
    return s.value if s else DEFAULTS["reminders"]


def _fmt_kes(n):
    return f"KES {int(round(float(n))):,}"


def _fmt_date(dt):
    if not dt:
        return "—"
    return dt.strftime("%d %b %Y")


def _render_template(template: str, loan: Loan, user: User):
    rate = float(loan.interest_rate) if loan.interest_rate is not None else INTEREST_RATE
    total = round(float(loan.amount) * (1 + rate))
    return (template
            .replace("{name}",   user.full_name or "customer")
            .replace("{amount}", _fmt_kes(total))
            .replace("{date}",   _fmt_date(loan.due_date)))


def send_reminders() -> dict:
    """Walk DISBURSED loans, send applicable reminders. Returns counts."""
    settings = _get_reminder_settings()
    enabled = {
        "before": bool(settings.get("before3", True)),
        "due":    bool(settings.get("onDue", True)),
        "after":  bool(settings.get("after1", True)),
    }
    template = settings.get("template") or (
        "Hello {name}, your BorrowBee payment of {amount} is due on {date}."
    )

    now = datetime.utcnow()
    sent = {"before": 0, "due": 0, "after": 0}
    skipped = {"no_email": 0, "disabled": 0, "already_sent": 0}

    loans = Loan.query.filter(
        Loan.status == "DISBURSED",
        Loan.due_date.isnot(None),
    ).all()

    for loan in loans:
        days = (loan.due_date - now).days
        user = db.session.get(User, loan.user_id)
        if not user or not user.email:
            skipped["no_email"] += 1
            continue

        # Which types are due for this loan?
        to_send = []
        if days <= 3  and not loan.reminder_before_sent: to_send.append("before")
        if days <= 0  and not loan.reminder_due_sent:    to_send.append("due")
        if days <= -1 and not loan.reminder_after_sent:  to_send.append("after")

        for kind in to_send:
            if not enabled[kind]:
                skipped["disabled"] += 1
                continue

            body = _render_template(template, loan, user)
            # Add a stronger tone for 'after'
            if kind == "after":
                title = "Your BorrowBee payment is overdue"
                prefix = "<p><strong>This payment is now past due.</strong></p>"
            elif kind == "due":
                title = "Your BorrowBee payment is due today"
                prefix = "<p>This payment is due <strong>today</strong>.</p>"
            else:
                title = "BorrowBee payment reminder"
                prefix = ""

            html = build_email(
                title=title,
                body_html=(
                    f"<p>Hello {user.full_name},</p>"
                    f"{prefix}"
                    f"<p>{body}</p>"
                    f"<p><strong>Amount:</strong> {_fmt_kes(round(float(loan.amount) * (1 + (float(loan.interest_rate) if loan.interest_rate is not None else INTEREST_RATE))))}</p>"
                    f"<p><strong>Due:</strong> {_fmt_date(loan.due_date)}</p>"
                ),
                cta_text="Pay now",
                cta_url="http://localhost:5173/app/pay",
            )
            ok = send_email(user.email, title, html)
            if ok:
                if kind == "before": loan.reminder_before_sent = True
                if kind == "due":    loan.reminder_due_sent    = True
                if kind == "after":  loan.reminder_after_sent  = True
                sent[kind] += 1
        db.session.commit()

    return {"sent": sent, "skipped": skipped, "checked": len(loans)}