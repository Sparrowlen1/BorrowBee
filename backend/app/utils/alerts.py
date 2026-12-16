"""
Real-time alerts — fires emails on key events via Brevo.

Developer alerts (respect settings.email_alerts toggles):
  - new loan application
  - new payment submitted
  - new support ticket

Borrower alerts (always send — transactional):
  - loan approved
  - loan declined
  - money disbursed
  - payment confirmed

All sends go through `send_email_async` so they don't block the HTTP response.
"""
import logging
from flask import current_app

from app.extensions import db
from app.models.setting import Setting, DEFAULTS
from app.utils.email_brevo import send_email_async, build_email

log = logging.getLogger(__name__)


def _fmt_kes(n):
    return f"KES {int(round(float(n))):,}"


def _fmt_date(dt):
    return dt.strftime("%d %b %Y") if dt else "—"


def _frontend_url(path=""):
    base = current_app.config.get("FRONTEND_URL", "").rstrip("/")
    return base + path


def _dev_email():
    """Developer notification address — uses settings.support.email."""
    s = db.session.get(Setting, "support")
    if s and s.value:
        return s.value.get("email") or "sparrowlen13@gmail.com"
    return DEFAULTS["support"]["email"]


def _alert_enabled(key):
    """Read email_alerts toggle. Keys: newRequest, mpesaCode, supportMsg."""
    s = db.session.get(Setting, "email_alerts")
    if not s or not s.value:
        return True
    return bool(s.value.get(key, True))


def _cta(text, path):
    return {"cta_text": text, "cta_url": _frontend_url(path)}


# ================================================================
# DEVELOPER ALERTS (the lender's inbox)
# ================================================================

def alert_new_loan(loan, user):
    if not _alert_enabled("newRequest"):
        return
    to = _dev_email()
    amount = float(loan.amount)
    html = build_email(
        title=f"New loan application — {_fmt_kes(amount)}",
        body_html=(
            f"<p><strong>{user.full_name}</strong> just applied for a loan.</p>"
            f"<p><strong>Amount:</strong> {_fmt_kes(amount)}</p>"
            f"<p><strong>Loan ID:</strong> {loan.id}</p>"
            f"<p><strong>ID Number:</strong> {user.id_number or '—'}</p>"
            f"<p><strong>Phone:</strong> {user.phone or '—'}</p>"
            f"<p>Review the application and signed agreement in the admin console.</p>"
        ),
        **_cta("Review request", "/admin/requests"),
    )
    send_email_async(to, f"New loan application — {user.full_name} ({_fmt_kes(amount)})", html)


def alert_new_payment(payment, loan, user):
    if not _alert_enabled("mpesaCode"):
        return
    to = _dev_email()
    html = build_email(
        title=f"New payment submitted — {_fmt_kes(payment.amount)}",
        body_html=(
            f"<p><strong>{user.full_name}</strong> submitted a payment.</p>"
            f"<p><strong>Amount:</strong> {_fmt_kes(payment.amount)}</p>"
            f"<p><strong>Method:</strong> {payment.method}</p>"
            f"<p><strong>Reference:</strong> {payment.code or '—'}</p>"
            f"<p><strong>Loan:</strong> {payment.loan_id}</p>"
            f"<p>Confirm it in the admin console.</p>"
        ),
        **_cta("Confirm payment", "/admin/payments"),
    )
    send_email_async(to, f"New payment — {user.full_name} ({_fmt_kes(payment.amount)})", html)


def alert_new_support(ticket, user):
    if not _alert_enabled("supportMsg"):
        return
    to = _dev_email()
    preview = ""
    if ticket.messages:
        preview = ticket.messages[0].body[:200]
        if len(ticket.messages[0].body) > 200:
            preview += "…"
    html = build_email(
        title=f"New support ticket — {ticket.subject}",
        body_html=(
            f"<p><strong>{user.full_name}</strong> opened a ticket.</p>"
            f"<p><strong>Subject:</strong> {ticket.subject}</p>"
            f"<p><strong>Message:</strong></p>"
            f"<blockquote style='border-left:3px solid #00BFA5;padding-left:12px;"
            f"color:#3a4a48;margin:12px 0'>{preview}</blockquote>"
            f"<p>Reply in the admin console.</p>"
        ),
        **_cta("Open support", "/admin/support"),
    )
    send_email_async(to, f"New support ticket — {user.full_name}: {ticket.subject}", html)


# ================================================================
# BORROWER ALERTS (transactional)
# ================================================================

def alert_loan_approved(loan, user):
    if not user.email:
        return
    amount = float(loan.approved_amount or loan.amount)
    html = build_email(
        title="Your BorrowBee loan is approved",
        body_html=(
            f"<p>Hello {user.full_name},</p>"
            f"<p>Good news — your loan of <strong>{_fmt_kes(amount)}</strong> has been "
            f"approved.</p>"
            f"<p><strong>Next step:</strong> enter the M-Pesa number you want the "
            f"money sent to. As soon as you do, we'll disburse the funds — usually "
            f"within a few minutes.</p>"
        ),
        **_cta("Enter payout number", "/app/payout"),
    )
    send_email_async(user.email, f"Loan approved — {_fmt_kes(amount)}", html)


def alert_loan_declined(loan, user):
    if not user.email:
        return
    reason = loan.decline_reason or "No reason was provided."
    html = build_email(
        title="Your BorrowBee loan was declined",
        body_html=(
            f"<p>Hello {user.full_name},</p>"
            f"<p>Unfortunately your loan application was declined.</p>"
            f"<p><strong>Reason:</strong> {reason}</p>"
            f"<p>You can apply again at any time. Message support if you have "
            f"questions.</p>"
        ),
        **_cta("Apply again", "/app/apply"),
    )
    send_email_async(user.email, "Loan application declined", html)


def alert_loan_disbursed(loan, user):
    if not user.email:
        return
    amount = float(loan.approved_amount or loan.amount)
    rate = float(loan.interest_rate) if loan.interest_rate is not None else 0.15
    total = round(amount * (1 + rate))
    html = build_email(
        title=f"Money sent — {_fmt_kes(amount)}",
        body_html=(
            f"<p>Hello {user.full_name},</p>"
            f"<p><strong>{_fmt_kes(amount)}</strong> has been sent to your "
            f"M-Pesa <strong>{loan.payout_phone}</strong>.</p>"
            f"<p><strong>Total to repay:</strong> {_fmt_kes(total)}</p>"
            f"<p><strong>Due date:</strong> {_fmt_date(loan.due_date)}</p>"
            f"<p>Check your phone — M-Pesa will send an SMS confirming the deposit.</p>"
        ),
        **_cta("View my loan", "/app/loan"),
    )
    send_email_async(user.email, f"Money sent to your M-Pesa — {_fmt_kes(amount)}", html)


def alert_payment_confirmed(payment, loan, user):
    if not user.email:
        return
    receipt_number = f"RCPT-{payment.id:08d}"
    html = build_email(
        title=f"Payment received — {_fmt_kes(payment.amount)}",
        body_html=(
            f"<p>Hello {user.full_name},</p>"
            f"<p>We've received your payment of <strong>{_fmt_kes(payment.amount)}"
            f"</strong>. Your loan is now repaid.</p>"
            f"<p><strong>Receipt number:</strong> {receipt_number}</p>"
            f"<p>You can download the full receipt from your history page.</p>"
        ),
        **_cta("Download receipt", "/app/history"),
    )
    send_email_async(user.email, f"Payment received — {_fmt_kes(payment.amount)}", html)