import { Navigate } from "react-router-dom";
import { useLoan } from "../../context/LoanContext";
import { STATUS } from "../../utils/constants";
import ActiveLoanPage from "./ActiveLoanPage";

export default function HomeRedirect() {
  const { loan } = useLoan();
  const status = loan?.status;

  // Loan is being reviewed → waiting page
  if (status === STATUS.PENDING) {
    return <Navigate to="/app/waiting" replace />;
  }

  // Admin approved → borrower must enter M-Pesa number here.
  // Once they submit, /app/payout shows the "waiting for confirmation" state.
  if (status === STATUS.APPROVED) {
    return <Navigate to="/app/payout" replace />;
  }

  // Declined → show the decline reason on the status page so the borrower
  // can read it and click "Apply Again".
  if (status === STATUS.DECLINED) {
    return <Navigate to="/app/waiting" replace />;
  }

  // Repaid → done, show history so they can see past loans.
  if (status === STATUS.REPAID) {
    return <Navigate to="/app/history" replace />;
  }

  // DISBURSED → active loan dashboard.
  // No loan at all → ActiveLoanPage shows its empty state.
  return <ActiveLoanPage />;
}