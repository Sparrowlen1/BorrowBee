from datetime import datetime
from app.extensions import db, bcrypt


class User(db.Model):
    __tablename__ = "users"

    id            = db.Column(db.Integer, primary_key=True)
    email         = db.Column(db.String(255), unique=True, nullable=True, index=True)
    password_hash = db.Column(db.String(255), nullable=False)
    full_name     = db.Column(db.String(120), nullable=False)
    phone         = db.Column(db.String(20))
    id_number     = db.Column(db.String(30), unique=True, index=True)
    role          = db.Column(db.String(20), default="borrower",
                              server_default="borrower", nullable=False)
    is_active     = db.Column(db.Boolean, default=True,
                              server_default=db.text("1"), nullable=False)
    created_at    = db.Column(db.DateTime, default=datetime.utcnow, nullable=False)

    # ---- admin console additions ----
    limit_amount  = db.Column(db.Numeric(12, 2), default=5000,
                              server_default="5000", nullable=False)
    is_blocked    = db.Column(db.Boolean, default=False,
                              server_default=db.text("0"), nullable=False)
    level         = db.Column(db.String(20), default="New",
                              server_default="New", nullable=False)   # New | Gold | Trusted
    token_epoch   = db.Column(db.Integer, default=0,
                              server_default="0", nullable=False)     # bumped on logout-all

    loans = db.relationship("Loan", backref="borrower", lazy="dynamic")

    def set_password(self, pw):
        self.password_hash = bcrypt.generate_password_hash(pw).decode()

    def check_password(self, pw):
        return bcrypt.check_password_hash(self.password_hash, pw)

    def to_dict(self):
        return {
            "id":       self.id,
            "email":    self.email,
            "name":     self.full_name,
            "phone":    self.phone,
            "idNumber": self.id_number,
            "role":     self.role,
            "level":    self.level,
            "limit":    int(float(self.limit_amount)),
        }