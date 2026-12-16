from flask_restful import Api

from app.resources.auth import Register, Login, Refresh, Logout, Me
from app.resources.loans import (
    Health, LoanList, LoanItem,
    LoanApprove, LoanDecline, LoanDisburse, LoanRepay, LoanSubmitPayout,
)
from app.resources.receipts import PaymentReceipt
from app.resources.password_reset import ForgotPin, ResetPin

# Admin console
from app.resources.admin_counts import AdminCounts
from app.resources.admin_chart import AdminChart
from app.resources.admin_borrowers import (
    AdminBorrowers, AdminBorrowerLimit, AdminBorrowerBlock, AdminBorrowerUnblock,
)
from app.resources.admin_payments import (
    AdminPayments, AdminPaymentConfirm, AdminPaymentReject,
    AdminPaymentPaid, AdminPaymentRemind,
)
from app.resources.admin_support import (
    AdminSupportList, AdminSupportReply, AdminSupportResolve, AdminSupportReopen,
)
from app.resources.admin_settings import (
    AdminSettingPayment, AdminSettingLoanTerms, AdminSettingReminders,
    AdminSettingAgreement, AdminSettingEmailAlerts, AdminSettingSupport,
    AdminChangePassword, AdminLogoutAll,
)

# Borrower side
from app.resources.payments import UserPayments
from app.resources.support import UserSupportTickets, UserSupportReply
from app.resources.public_settings import PublicSettings


def register_routes(app):
    api = Api(app, prefix="/api")

    api.add_resource(Health, "/health")

    # Auth
    api.add_resource(Register,  "/auth/register")
    api.add_resource(Login,     "/auth/login")
    api.add_resource(Refresh,   "/auth/refresh")
    api.add_resource(Logout,    "/auth/logout")
    api.add_resource(Me,        "/auth/me")
    api.add_resource(ForgotPin, "/auth/forgot-pin")
    api.add_resource(ResetPin,  "/auth/reset-pin")

    # Loans
    api.add_resource(LoanList,         "/loans")
    api.add_resource(LoanItem,         "/loans/<string:loan_id>")
    api.add_resource(LoanApprove,      "/loans/<string:loan_id>/approve")
    api.add_resource(LoanDecline,      "/loans/<string:loan_id>/decline")
    api.add_resource(LoanDisburse,     "/loans/<string:loan_id>/disburse")
    api.add_resource(LoanRepay,        "/loans/<string:loan_id>/repay")
    api.add_resource(LoanSubmitPayout, "/loans/<string:loan_id>/payout-number")

    # Borrower side
    api.add_resource(UserPayments,       "/payments")
    api.add_resource(UserSupportTickets, "/support/tickets")
    api.add_resource(UserSupportReply,   "/support/tickets/<int:ticket_id>/reply")
    api.add_resource(PublicSettings,     "/settings/public")
    api.add_resource(PaymentReceipt,     "/payments/<int:payment_id>/receipt")

    # Admin console
    api.add_resource(AdminCounts,          "/admin/counts")
    api.add_resource(AdminChart,           "/admin/chart")
    api.add_resource(AdminBorrowers,       "/admin/borrowers")
    api.add_resource(AdminBorrowerLimit,   "/admin/borrowers/<int:user_id>/limit")
    api.add_resource(AdminBorrowerBlock,   "/admin/borrowers/<int:user_id>/block")
    api.add_resource(AdminBorrowerUnblock, "/admin/borrowers/<int:user_id>/unblock")

    api.add_resource(AdminPayments,        "/admin/payments")
    api.add_resource(AdminPaymentConfirm,  "/admin/payments/<int:payment_id>/confirm")
    api.add_resource(AdminPaymentReject,   "/admin/payments/<int:payment_id>/reject")
    api.add_resource(AdminPaymentPaid,     "/admin/payments/<int:payment_id>/paid")
    api.add_resource(AdminPaymentRemind,   "/admin/payments/<int:payment_id>/remind")

    api.add_resource(AdminSupportList,     "/admin/support")
    api.add_resource(AdminSupportReply,    "/admin/support/<int:ticket_id>/reply")
    api.add_resource(AdminSupportResolve,  "/admin/support/<int:ticket_id>/resolve")
    api.add_resource(AdminSupportReopen,   "/admin/support/<int:ticket_id>/reopen")

    api.add_resource(AdminSettingPayment,     "/admin/settings/payment-details")
    api.add_resource(AdminSettingLoanTerms,   "/admin/settings/loan-terms")
    api.add_resource(AdminSettingReminders,   "/admin/settings/reminders")
    api.add_resource(AdminSettingAgreement,   "/admin/settings/agreement-template")
    api.add_resource(AdminSettingEmailAlerts, "/admin/settings/email-alerts")
    api.add_resource(AdminSettingSupport,     "/admin/settings/support")
    api.add_resource(AdminChangePassword,     "/admin/auth/change-password")
    api.add_resource(AdminLogoutAll,          "/admin/auth/logout-all")

    return api