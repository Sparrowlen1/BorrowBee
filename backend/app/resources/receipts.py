import io
import os
import math
from datetime import datetime
from flask import send_file
from flask_restful import Resource
from flask_jwt_extended import jwt_required, get_jwt, get_jwt_identity
from reportlab.lib.pagesizes import A4
from reportlab.lib.units import cm
from reportlab.lib import colors
from reportlab.pdfgen import canvas

from app.extensions import db
from app.models.payment import Payment
from app.models.loan import Loan
from app.models.user import User

LOGO_PATH = os.path.join(os.path.dirname(__file__), "..", "static", "logob.png")

BRAND_GREEN = colors.HexColor("#00BFA5")
BRAND_DARK  = colors.HexColor("#004D40")
BRAND_GOLD  = colors.HexColor("#FFB300")
BRAND_INK   = colors.HexColor("#0F172A")
BRAND_MUTED = colors.HexColor("#5A7A72")
BRAND_SOFT  = colors.HexColor("#D0E0DC")


def fmt_date(dt):
    if dt is None:
        return "—"
    return dt.strftime("%d %b %Y")


def fmt_datetime(dt):
    if dt is None:
        return "—"
    return dt.strftime("%d %b %Y, %H:%M")


def receipt_number(payment_id):
    return f"RCPT-{payment_id:08d}"


def _draw_logo(c, x, y, size):
    """Draw the BorrowBee logo, or a honeycomb fallback if the file is missing."""
    if os.path.exists(LOGO_PATH):
        try:
            c.drawImage(LOGO_PATH, x, y, width=size, height=size, mask="auto")
            return
        except Exception:
            pass
    # Fallback — yellow hexagon with a B
    c.saveState()
    c.setFillColor(BRAND_GOLD)
    r = size / 2
    cx, cy = x + r, y + r
    p = c.beginPath()
    for i in range(6):
        ang = math.pi / 3 * i - math.pi / 2
        px = cx + math.cos(ang) * r * 0.9
        py = cy + math.sin(ang) * r * 0.9
        p.moveTo(px, py) if i == 0 else p.lineTo(px, py)
    p.close()
    c.drawPath(p, fill=1, stroke=0)
    c.setFillColor(BRAND_DARK)
    c.setFont("Helvetica-Bold", size * 0.55)
    c.drawCentredString(cx, cy - size * 0.16, "B")
    c.restoreState()


def build_receipt_pdf(payment, loan, user):
    """Return a BytesIO with the receipt PDF. Reused by both borrower + admin."""
    buf = io.BytesIO()
    W, H = A4
    c = canvas.Canvas(buf, pagesize=A4)
    c.setTitle(f"BorrowBee Receipt {receipt_number(payment.id)}")

    # ============ HEADER BAND ============
    c.setFillColor(BRAND_DARK)
    c.rect(0, H - 4 * cm, W, 4 * cm, fill=1, stroke=0)
    c.setFillColor(BRAND_GOLD)
    c.rect(0, H - 4 * cm, W, 0.15 * cm, fill=1, stroke=0)

    _draw_logo(c, 1.5 * cm, H - 3.2 * cm, 2 * cm)

    c.setFillColor(colors.white)
    c.setFont("Helvetica-Bold", 20)
    c.drawString(4 * cm, H - 2 * cm, "BorrowBee")
    c.setFont("Helvetica", 10)
    c.setFillColor(BRAND_GOLD)
    c.drawString(4 * cm, H - 2.6 * cm, "PAYMENT RECEIPT")

    # Receipt number — top right
    c.setFillColor(colors.white)
    c.setFont("Helvetica-Bold", 8)
    c.drawRightString(W - 1.5 * cm, H - 1.4 * cm, "RECEIPT NO.")
    c.setFont("Helvetica-Bold", 14)
    c.drawRightString(W - 1.5 * cm, H - 2.05 * cm, receipt_number(payment.id))
    c.setFont("Helvetica", 8)
    c.setFillColor(BRAND_GOLD)
    issued = payment.confirmed_at or payment.submitted_at or datetime.utcnow()
    c.drawRightString(W - 1.5 * cm, H - 2.6 * cm, f"Issued {fmt_date(issued)}")

    # ============ STATUS BADGE ============
    M = 1.8 * cm
    y = H - 5 * cm
    c.setFillColor(colors.HexColor("#E6F7F3"))
    c.roundRect(M, y - 1.1 * cm, 5.5 * cm, 0.85 * cm, 0.2 * cm, fill=1, stroke=0)
    c.setFillColor(BRAND_GREEN)
    c.circle(M + 0.5 * cm, y - 0.65 * cm, 0.15 * cm, fill=1, stroke=0)
    c.setFillColor(BRAND_DARK)
    c.setFont("Helvetica-Bold", 10)
    c.drawString(M + 0.9 * cm, y - 0.75 * cm, "PAID IN FULL")

    y -= 2 * cm

    # ============ PAID BY ============
    c.setFillColor(BRAND_MUTED)
    c.setFont("Helvetica-Bold", 8)
    c.drawString(M, y, "PAID BY")
    y -= 0.5 * cm

    c.setFillColor(BRAND_INK)
    c.setFont("Helvetica-Bold", 13)
    c.drawString(M, y, (user.full_name if user else "—") or "—")
    y -= 0.55 * cm

    c.setFont("Helvetica", 10)
    c.setFillColor(BRAND_MUTED)
    c.drawString(M, y, f"ID Number:  {(user.id_number if user else None) or '—'}")
    c.drawString(M + 8 * cm, y, f"Phone:  {(user.phone if user else None) or '—'}")

    y -= 1.4 * cm
    c.setStrokeColor(BRAND_SOFT)
    c.setLineWidth(0.7)
    c.line(M, y, W - M, y)
    y -= 0.9 * cm

    # ============ ROW HELPER ============
    def row(label, value, yy, bold=False, color=BRAND_INK):
        c.setFont("Helvetica", 10)
        c.setFillColor(BRAND_MUTED)
        c.drawString(M, yy, label)
        c.setFont("Helvetica-Bold" if bold else "Helvetica", 10)
        c.setFillColor(color)
        c.drawRightString(W - M, yy, value)
        return yy - 0.55 * cm

    # ============ LOAN DETAILS ============
    c.setFillColor(BRAND_MUTED)
    c.setFont("Helvetica-Bold", 8)
    c.drawString(M, y, "LOAN DETAILS")
    y -= 0.7 * cm

    amount = float(loan.amount) if loan else float(payment.amount)
    interest = round(amount * 0.15)
    total = round(amount * 1.15)

    y = row("Loan ID", loan.id if loan else "—", y)
    y = row("Amount borrowed", f"KES {amount:,.0f}", y)
    y = row("Interest (15%)", f"KES {interest:,.0f}", y)
    y = row("Total to repay", f"KES {total:,.0f}", y, bold=True)

    y -= 1 * cm

    # ============ PAYMENT DETAILS ============
    c.setFillColor(BRAND_MUTED)
    c.setFont("Helvetica-Bold", 8)
    c.drawString(M, y, "PAYMENT DETAILS")
    y -= 0.7 * cm

    y = row("Amount paid", f"KES {float(payment.amount):,.0f}", y, bold=True, color=BRAND_DARK)
    y = row("Method", payment.method or "—", y)
    y = row("Reference", payment.code or "—", y)
    y = row("Submitted", fmt_datetime(payment.submitted_at), y)
    y = row("Confirmed", fmt_datetime(payment.confirmed_at), y)

    y -= 1.2 * cm
    c.setStrokeColor(BRAND_SOFT)
    c.line(M, y, W - M, y)
    y -= 0.9 * cm

    # ============ FOOTER ============
    c.setFillColor(BRAND_DARK)
    c.setFont("Helvetica-Bold", 11)
    c.drawString(M, y, "Thank you for banking with BorrowBee.")
    y -= 0.55 * cm

    c.setFont("Helvetica", 9)
    c.setFillColor(BRAND_MUTED)
    c.drawString(M, y, "This is an official receipt for your records. Keep it for future reference.")
    y -= 0.45 * cm
    c.drawString(M, y, "Questions? Message support in the app.")
    y -= 0.45 * cm
    c.drawString(M, y, "BorrowBee Technologies Ltd. · Made in Kenya")

    # Bottom brand lines
    c.setStrokeColor(BRAND_GREEN)
    c.setLineWidth(2)
    c.line(M, 1.4 * cm, W - M, 1.4 * cm)
    c.setStrokeColor(BRAND_GOLD)
    c.setLineWidth(0.5)
    c.line(M, 1.1 * cm, W - M, 1.1 * cm)

    c.showPage()
    c.save()
    buf.seek(0)
    return buf


class PaymentReceipt(Resource):
    """GET /api/payments/<id>/receipt — returns a PDF.

    Access:
      - Developer: any payment
      - Borrower: only their own payment
    Only 'received' payments have receipts.
    """
    @jwt_required()
    def get(self, payment_id):
        payment = db.session.get(Payment, payment_id)
        if not payment:
            return {"error": "Payment not found"}, 404

        is_dev = get_jwt().get("role") == "developer"
        if not is_dev and payment.user_id != int(get_jwt_identity()):
            return {"error": "Payment not found"}, 404

        if payment.status != "received":
            return {
                "error": f"Receipt only available for confirmed payments (current: {payment.status})"
            }, 409

        loan = db.session.get(Loan, payment.loan_id)
        user = db.session.get(User, payment.user_id)

        pdf = build_receipt_pdf(payment, loan, user)
        filename = f"BorrowBee-Receipt-{receipt_number(payment.id)}.pdf"
        return send_file(
            pdf,
            mimetype="application/pdf",
            as_attachment=True,
            download_name=filename,
        )