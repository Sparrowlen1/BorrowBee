"""
Brevo SMTP sender.

If EMAIL_ENABLED is False (no SMTP creds), send_email logs the message
to stdout and returns False — no crash, no hang. Callers can check the
return value but most ignore it.

`send_email_async` is the fire-and-forget version used by alerts — it
spawns a daemon thread and returns immediately, so HTTP responses stay
fast even when SMTP is slow.
"""
import smtplib
import logging
from email.mime.multipart import MIMEMultipart
from email.mime.text import MIMEText
from flask import current_app

log = logging.getLogger(__name__)


def send_email(to_email: str, subject: str, html_body: str, text_body: str | None = None) -> bool:
    """Send an HTML email via Brevo SMTP. Returns True on success."""
    if not to_email:
        log.warning("[email] no recipient — skipping")
        return False

    cfg = current_app.config
    enabled = cfg.get("EMAIL_ENABLED", False)
    sender_email = cfg["BREVO_SENDER_EMAIL"]
    sender_name  = cfg["BREVO_SENDER_NAME"]

    if not enabled:
        log.info("[email:disabled] to=%s subject=%r", to_email, subject)
        log.info("[email:disabled] body=%s", (text_body or html_body)[:200])
        return False

    msg = MIMEMultipart("alternative")
    msg["Subject"] = subject
    msg["From"]    = f"{sender_name} <{sender_email}>"
    msg["To"]      = to_email

    if text_body:
        msg.attach(MIMEText(text_body, "plain"))
    msg.attach(MIMEText(html_body, "html"))

    try:
        with smtplib.SMTP(cfg["BREVO_SMTP_HOST"], cfg["BREVO_SMTP_PORT"]) as srv:
            srv.starttls()
            srv.login(cfg["BREVO_SMTP_LOGIN"], cfg["BREVO_SMTP_PASSWORD"])
            srv.sendmail(sender_email, [to_email], msg.as_string())
        log.info("[email] sent to=%s subject=%r", to_email, subject)
        return True
    except Exception as e:
        log.exception("[email] failed to=%s: %s", to_email, e)
        return False


def send_email_async(to_email: str, subject: str, html_body: str, text_body: str | None = None):
    """Fire-and-forget email. Returns immediately. Does not block the request."""
    import threading
    from flask import current_app as _current_app

    try:
        app = _current_app._get_current_object()
    except RuntimeError:
        return  # not in app context — cannot send

    def _run():
        try:
            with app.app_context():
                send_email(to_email, subject, html_body, text_body)
        except Exception as e:
            log.exception("[email:async] failed to=%s: %s", to_email, e)

    threading.Thread(target=_run, daemon=True).start()


def build_email(title: str, body_html: str, cta_text: str = None, cta_url: str = None) -> str:
    """Wrap content in a branded HTML shell."""
    cta = ""
    if cta_text and cta_url:
        cta = f'''
        <div style="text-align:center;margin:28px 0">
          <a href="{cta_url}" style="display:inline-block;background:#FFB300;color:#0F172A;
             font-weight:800;text-decoration:none;padding:14px 32px;border-radius:12px;
             font-family:Arial,sans-serif">{cta_text}</a>
        </div>'''
    return f'''
<!doctype html>
<html><body style="margin:0;padding:0;background:#f6f9f8;font-family:Arial,sans-serif">
  <div style="max-width:560px;margin:0 auto;padding:24px">
    <div style="background:#004D40;border-radius:16px 16px 0 0;padding:28px 28px 24px 28px;text-align:center">
      <div style="font-size:22px;font-weight:800;color:#FFB300">BorrowBee</div>
    </div>
    <div style="background:#ffffff;padding:28px;border-radius:0 0 16px 16px">
      <h1 style="margin:0 0 16px 0;font-size:20px;color:#0F172A">{title}</h1>
      <div style="color:#3a4a48;font-size:15px;line-height:1.6">{body_html}</div>
      {cta}
      <hr style="border:0;border-top:1px solid #e6ecea;margin:24px 0"/>
      <p style="color:#8da9a3;font-size:12px;margin:0">
        BorrowBee Technologies Ltd. · Made in Kenya
      </p>
    </div>
  </div>
</body></html>'''