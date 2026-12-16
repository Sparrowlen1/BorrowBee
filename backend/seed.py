"""
Seed a developer account and a test borrower.

Usage (from backend/, with venv active):
    python seed.py

Credentials created:
    Developer : admin@borrowbee.dev / ChangeMe123!
    Borrower  : 12345678 (ID)        / 1234          (PIN)   — Amina Wanjiru
                amina@example.com is also set (can sign in with email too)

Safe to re-run — skips users that already exist.
"""
from app import create_app
from app.extensions import db
from app.models.user import User

app = create_app()

with app.app_context():
    created = []

    # ---- Developer (admin) ----
    dev_email = "sparrowlen13@gmail.com"
    if not User.query.filter_by(email=dev_email).first():
        dev = User(
            email=dev_email,
            full_name="Sparrowlen",
            phone="0700000000",
            role="developer",
        )
        dev.set_password("Sparrowlen")
        db.session.add(dev)
        created.append(("developer", dev_email, "Sparrowlen"))
    else:
        print(f"[skip] developer {dev_email} already exists")

    # ---- Test borrower ----
    if not User.query.filter_by(id_number="12345678").first():
        borrower = User(
            email="amina@example.com",
            full_name="Amina Wanjiru",
            phone="0712345678",
            id_number="12345678",
            role="borrower",
        )
        borrower.set_password("1234")
        db.session.add(borrower)
        created.append(("borrower",  "12345678 (ID)", "1234 (PIN)"))
    else:
        print("[skip] borrower ID 12345678 already exists")

    db.session.commit()

    print("\n=== BorrowBee accounts ===")
    if created:
        print("Created:")
        for role, ident, secret in created:
            print(f"  {role:10}  {ident:25}  {secret}")
    print("\nAll users in DB:")
    for u in User.query.order_by(User.id).all():
        print(f"  {u.role:10}  email={u.email or '-':30}  id={u.id_number or '-':12}  {u.full_name}")