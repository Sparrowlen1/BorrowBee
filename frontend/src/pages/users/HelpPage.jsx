// src/pages/users/HelpPage.jsx
//
// Form submits a real ticket via POST /api/support/tickets — admin sees it on
// /admin/support. On mount, GET /api/support/tickets loads the borrower's
// ticket history (with admin replies threaded in).
//
// Contact info (M-Pesa number, support email) is read from /api/settings/public
// — admin can change them on /admin/settings.

import { useEffect, useState } from "react";
import { apiFetch } from "../../utils/api";
import { toast } from "sonner";

const TOPIC_LABELS = {
  "my-loan":       "My loan",
  "payment-issue": "Payment issue",
  "account":       "Account & Profile",
  "other":         "Other",
};

const fmtDate = (iso) => {
  if (!iso) return "";
  const d = new Date(iso);
  return d.toLocaleDateString("en-GB", { day: "numeric", month: "short" });
};

export default function HelpPage() {
  const faqs = [
    { q: "How much can I borrow?", a: "New borrowers can borrow up to KES 5,000. Repaying on time helps you qualify for more." },
    { q: "How much interest do I pay?", a: "A flat 15% for the 30-day loan period. The total is shown before you apply." },
    { q: "How long does approval take?", a: "Once you submit your agreement, the lender usually reviews and approves it within 30 minutes." },
    { q: "How do I pay?", a: "Use Pay now on My loan. Your payment is detected automatically, and the lender can also record it manually." },
    { q: "What if I cannot pay on time?", a: "You will get reminders before and after the due date. Message support if you need to talk about your options." },
    { q: "Why do I need a guarantor?", a: "A guarantor confirms they will support you if you cannot repay." },
  ];

  const [topic, setTopic]         = useState("my-loan");
  const [body, setBody]           = useState("");
  const [submitting, setSubmitting] = useState(false);

  const [tickets, setTickets]     = useState([]);
  const [loading, setLoading]     = useState(true);

  // Contact info from settings
  const [supportPhone, setSupportPhone] = useState("");
  const [supportEmail, setSupportEmail] = useState("");

  const loadTickets = async () => {
    try {
      const data = await apiFetch("/api/support/tickets");
      setTickets(data?.items || []);
    } catch {
      /* silent */
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadTickets();
    // Load contact info from public settings
    apiFetch("/api/settings/public")
      .then((d) => {
        setSupportPhone(d?.payment?.mpesa || "");
        setSupportEmail(d?.support?.email || "");
      })
      .catch(() => {});
  }, []);

  async function handleSubmit() {
    const text = body.trim();
    if (!text) return toast.error("Write your message first.");
    if (submitting) return;

    setSubmitting(true);
    try {
      await apiFetch("/api/support/tickets", {
        method: "POST",
        body: JSON.stringify({
          subject: TOPIC_LABELS[topic] || "Support request",
          context: `From the Help page · topic: ${TOPIC_LABELS[topic] || topic}`,
          body:    text,
        }),
      });
      toast.success("Message sent to support.");
      setBody("");
      await loadTickets();
    } catch (e) {
      toast.error(e.message || "Could not send message.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="flex flex-col gap-5 mt-2 w-full max-w-[1100px]">

      {/* Top Grid: Form & Side Cards */}
      <div className="grid grid-cols-1 lg:grid-cols-[1.5fr_1fr] gap-5 items-start">

        {/* Message Support Form */}
        <div className="bg-[#111A17] border border-white/5 rounded-[24px] p-6 md:p-8 flex flex-col gap-5">
          <h2 className="text-[20px] font-extrabold text-white">Message support</h2>

          <div className="flex flex-col gap-2">
            <label className="text-[14px] font-semibold text-white">Topic</label>
            <div className="relative">
              <select
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                disabled={submitting}
                className="w-full h-12 bg-transparent border border-white/20 rounded-xl px-4 text-white text-[15px] appearance-none focus:outline-none focus:border-brand-accent transition-colors cursor-pointer disabled:opacity-60"
              >
                <option className="bg-[#111A17] text-white" value="my-loan">My loan</option>
                <option className="bg-[#111A17] text-white" value="payment-issue">Payment issue</option>
                <option className="bg-[#111A17] text-white" value="account">Account & Profile</option>
                <option className="bg-[#111A17] text-white" value="other">Other</option>
              </select>
              <div className="absolute right-4 top-3.5 pointer-events-none text-white/50">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="m6 9 6 6 6-6" />
                </svg>
              </div>
            </div>
          </div>

          <div className="flex flex-col gap-2">
            <label className="text-[14px] font-semibold text-white">Your message</label>
            <textarea
              value={body}
              onChange={(e) => setBody(e.target.value)}
              disabled={submitting}
              className="w-full h-[140px] bg-transparent border border-white/20 rounded-xl p-4 text-white placeholder-white/30 text-[15px] resize-none focus:outline-none focus:border-brand-accent transition-colors disabled:opacity-60"
              placeholder="Tell us what happened"
            />
          </div>

          <button
            onClick={handleSubmit}
            disabled={submitting}
            className="h-[48px] px-6 rounded-xl bg-[#FFB300] text-[#004D40] font-extrabold text-[15px] hover:bg-yellow-400 transition-colors w-fit mt-2 disabled:opacity-60"
          >
            {submitting ? "Sending…" : "Send message"}
          </button>
        </div>

        {/* Right Side Cards */}
        <div className="flex flex-col gap-5">

          {/* Other ways to reach us */}
          <div className="bg-[#111A17] border border-white/5 rounded-[24px] p-6 md:p-8 flex flex-col gap-4">
            <h2 className="text-[20px] font-extrabold text-white mb-1">
              Other ways to reach us
            </h2>
            <div className="flex justify-between items-center text-[15px]">
              <span className="text-[#A9C4BE]">Call</span>
              <b className="text-white font-extrabold text-[14px]">{supportPhone || "—"}</b>
            </div>
            <div className="flex justify-between items-center text-[15px]">
              <span className="text-[#A9C4BE]">WhatsApp</span>
              <b className="text-white font-extrabold text-[14px]">{supportPhone || "—"}</b>
            </div>
            <div className="flex justify-between items-center text-[15px]">
              <span className="text-[#A9C4BE]">Email</span>
              <b className="text-white font-extrabold text-[14px] break-all">{supportEmail || "—"}</b>
            </div>
          </div>

          {/* Your messages */}
          <div className="bg-[#111A17] border border-white/5 rounded-[24px] p-6 md:p-8 flex flex-col gap-4">
            <h2 className="text-[20px] font-extrabold text-white mb-1">
              Your messages
            </h2>

            {loading ? (
              <p className="text-[13px] text-[#A9C4BE]">Loading…</p>
            ) : tickets.length === 0 ? (
              <p className="text-[13px] text-[#A9C4BE]">
                You haven't sent any messages yet.
              </p>
            ) : (
              <div className="flex flex-col gap-5">
                {tickets.map((t) => (
                  <div key={t.id} className="flex gap-3 items-start">
                    <div
                      className={`flex-none w-3 h-3.5 mt-1 ${
                        t.status === "resolved" ? "bg-[#00BFA5]" : "bg-[#FFB300]"
                      }`}
                      style={{ clipPath: "polygon(50% 0, 100% 25%, 100% 75%, 50% 100%, 0 75%, 0 25%)" }}
                    />
                    <div className="flex-1 min-w-0">
                      <b className="block font-bold text-white text-[15px]">
                        {t.subject}
                      </b>
                      <div className="flex items-center gap-2 mt-1 flex-wrap">
                        <span className="text-[13px] text-[#A9C4BE]">
                          {fmtDate(t.createdAt)}
                        </span>
                        <span
                          className={`text-[11px] font-extrabold px-2 py-0.5 rounded-full ${
                            t.status === "resolved"
                              ? "bg-[#00BFA5]/20 text-[#00BFA5]"
                              : "bg-[#FFB300]/20 text-[#FFB300]"
                          }`}
                        >
                          {t.status === "resolved" ? "Resolved" : "Open"}
                        </span>
                      </div>

                      {t.messages?.length > 0 && (
                        <div className="mt-3 flex flex-col gap-2">
                          {t.messages.map((m, i) => (
                            <div
                              key={i}
                              className={`text-[13px] leading-relaxed px-3 py-2 rounded-xl ${
                                m.role === "a"
                                  ? "bg-[#00BFA5]/10 border border-[#00BFA5]/25 text-white"
                                  : "bg-white/5 border border-white/10 text-[#D5E7E1]"
                              }`}
                            >
                              <span className="block text-[11px] font-bold uppercase tracking-wide text-[#7FF0DC] mb-1">
                                {m.role === "a" ? "BorrowBee" : "You"}
                              </span>
                              {m.text}
                              <span className="block text-[11px] text-[#A9C4BE] mt-1.5">
                                {m.at}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Common Questions FAQ */}
      <div className="bg-[#111A17] border border-white/5 rounded-[24px] p-6 md:p-8 flex flex-col mb-10">
        <h2 className="text-[20px] font-extrabold text-white mb-4">
          Common questions
        </h2>
        <div className="flex flex-col">
          {faqs.map((faq, index) => (
            <details
              key={index}
              className="group border-b border-white/10 last:border-0 py-4 cursor-pointer"
            >
              <summary className="font-bold text-white text-[16px] flex items-center justify-between list-none [&::-webkit-details-marker]:hidden">
                {faq.q}
                <span className="text-white/50 group-open:rotate-180 transition-transform duration-200">
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor">
                    <path d="M8 5v14l11-7z" />
                  </svg>
                </span>
              </summary>
              <p className="text-[#A9C4BE] text-[15px] mt-3 leading-relaxed pr-8">
                {faq.a}
              </p>
            </details>
          ))}
        </div>
      </div>
    </div>
  );
}