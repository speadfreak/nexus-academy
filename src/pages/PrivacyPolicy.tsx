// Privacy Policy — public, no auth required.
//
// Cinematic, professional, honest. REBUILT in frontend-rebuild round 2:
// the page now rides the shared MERIDIAN site chrome (MarketingLayout —
// sticky nav, Meskel signature backdrop, full footer) with Fraunces
// display type, a teal-guarded hero accent, and Reveal scroll reveals.
//
// ⚠️ LEGAL TEXT FROZEN: the SECTIONS body copy below (including the
// children's-privacy clause with the 48-hour corrective-action promise,
// the no-IP-tracking / no-fingerprinting commitments, and the
// never-sell-data clause) is WORD-FOR-WORD identical to the previous
// page. Only the surrounding chrome (layout, wrappers, class names)
// changed.

import { ArrowLeft, Shield } from "lucide-react";
import { Link } from "react-router";
import { MarketingLayout } from "@/components/MarketingLayout";
import { Reveal } from "@/components/ds";

const SECTIONS = [
  {
    title: "What we collect",
    body: [
      "When you create an account, we store your email address (used for sign-in and communication), an optional display name, an optional username handle, and an optional avatar image you upload. If you sign in with Google, we receive the email and name from your Google profile — we do not access or store your Google contacts, files, or any other Google data.",
      "If you choose 'Continue as Guest', we create an anonymous session with no email or personal identifier. Guest sessions can browse the library but cannot open resources, generate quizzes, or use premium features. Your guest activity (page views, bookmarks) is stored temporarily but is not linked to a personal identity.",
      "We store your study activity — focus sessions, quiz answers, XP, streaks, notes, flashcards, and study plan progress — because these features require persistence to work. This data is linked to your account and is never shared with other students or third parties.",
    ],
  },
  {
    title: "What we do NOT collect",
    body: [
      "We do not track your IP address, device fingerprint, browser fingerprint, or location. We do not use cookies for advertising. We do not run analytics services that profile your behavior across other websites. We do not sell, rent, or trade your data to anyone — ever.",
      "We do not store your payment card details. TeleBirr and M-Pesa payments are processed entirely by the carrier's own secure checkout — we only receive a confirmation reference number. Your PIN, card number, and financial credentials never touch our servers.",
      "We do not record audio, video, or screen activity. Study room video calls run on LiveKit Cloud and are never recorded — ending a room terminates all connections immediately.",
    ],
  },
  {
    title: "How we use your data",
    body: [
      "Your study data is used to power the features you see: your dashboard shows your streak, your tutor remembers your stream, your quiz scores trend on your journey page, your flashcards resurface what you're shaky on. The AI tutor uses your subject and grade to ground its answers in the right curriculum — never to profile or advertise to you.",
      "Your email is used to send you a one-time verification code when you sign in, and optionally to send you weekly progress digests if you link your Telegram account. We do not send marketing emails, promotional offers, or third-party newsletters.",
      "Payment submissions (transaction references + screenshots) are reviewed by our admin team to confirm your premium access. The screenshot is stored in encrypted cloud storage and is only visible to admins — never to other students.",
    ],
  },
  {
    title: "Data retention",
    body: [
      "Your account and all associated study data persist as long as your account is active. If you stop using the platform, your data remains until you request deletion. You can request account deletion at any time by contacting us through the Settings → Contact the Team form — we will permanently erase your account, study history, notes, flashcards, and all personal data within 7 days.",
      "Anonymous (guest) sessions are automatically cleaned up after 30 days of inactivity. Guest data is not recoverable once cleaned up.",
      "Payment screenshots are retained for 90 days after the submission is resolved (approved or rejected), then permanently deleted from cloud storage.",
    ],
  },
  {
    title: "Your rights",
    body: [
      "You have the right to access, export, correct, or delete your personal data at any time. You can export your notes and flashcard decks from within the app. You can correct your display name and stream in Settings. You can request full data export or deletion by contacting us.",
      "You can unlink your Telegram account at any time from Settings → Link Telegram. Unlinking stops all weekly digests immediately and removes your Telegram chat ID from our database.",
      "You can sign out and delete your account without any penalty — your free tier features (library browsing, focus timer, streaks) remain available as a guest.",
    ],
  },
  {
    title: "Children's privacy",
    body: [
      "Learnyx Academy ET serves Ethiopian students in grades 9-12, many of whom are under 18. We take this responsibility seriously. We do not collect more data than is necessary to provide the educational service. We do not use the platform to advertise to minors. We do not share student data with schools, parents, or third parties without explicit consent.",
      "If you are a parent or guardian and believe your child's data has been collected improperly, contact us immediately and we will investigate and take corrective action within 48 hours.",
    ],
  },
  {
    title: "Security",
    body: [
      "All data is stored in encrypted cloud databases (Convex) and encrypted object storage (Cloudflare R2). API keys and secrets are stored server-side and are never exposed to the browser. Authentication uses email OTP (one-time passwords) or Google OAuth — no passwords are stored on our servers.",
      "Study room video connections are encrypted end-to-end via LiveKit Cloud's managed WebRTC infrastructure. We never have access to the video stream content.",
      "While we follow industry best practices, no system is 100% secure. If you discover a vulnerability, please report it responsibly through the Contact the Team form and we will investigate immediately.",
    ],
  },
  {
    title: "Changes to this policy",
    body: [
      "We may update this privacy policy as we add new features. Any material changes will be announced in the app and via our Telegram channel. The 'Last updated' date below reflects the most recent revision. Continued use of the platform after changes constitutes acceptance of the updated policy.",
    ],
  },
];

export default function PrivacyPolicy() {
  return (
    <MarketingLayout
      eyebrow="Privacy Policy"
      eyebrowIcon={Shield}
      eyebrowColor="sky"
      title={
        <>
          Your <span className="text-gradient">privacy</span> is not optional
        </>
      }
      subtitle="Learnyx Academy ET serves students — many of them under 18. We built this platform with privacy as a first principle, not an afterthought. This page explains exactly what we collect, what we don't, and the controls you have."
    >
      {/* Back link (chrome) */}
      <Link
        to="/"
        className="inline-flex w-fit items-center gap-1.5 text-sm text-muted-foreground transition-colors hover:text-foreground"
      >
        <ArrowLeft className="size-4" aria-hidden /> Back to home
      </Link>

      {/* Sections */}
      <div className="flex flex-col gap-6">
        {SECTIONS.map((section, idx) => (
          <Reveal key={section.title} delay={Math.min(idx * 40, 160)}>
            <section className="glass-panel rounded-2xl p-5 sm:p-7">
              <div className="flex items-center gap-2.5">
                <div className="flex size-8 items-center justify-center rounded-xl bg-teal-400/10 font-mono text-xs font-bold text-teal-300">
                  {String(idx + 1).padStart(2, "0")}
                </div>
                <h2 className="hero-display text-xl tracking-tight">{section.title}</h2>
              </div>
              <div className="mt-4 flex flex-col gap-3">
                {section.body.map((para, i) => (
                  <p key={i} className="text-sm leading-relaxed text-muted-foreground">
                    {para}
                  </p>
                ))}
              </div>
            </section>
          </Reveal>
        ))}
      </div>

      {/* Last updated */}
      <p className="mt-10 text-center text-xs text-muted-foreground/60">
        Last updated:{" "}
        {new Date().toLocaleDateString(undefined, { month: "long", year: "numeric" })}
        {" · "}
        Learnyx Academy ET 🇪🇹
      </p>
    </MarketingLayout>
  );
}
