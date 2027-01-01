import Link from "next/link";

export default function VerifyEmailPage() {
  return (
    <div className="w-full">
      <div className="text-center font-sans text-[16px] font-semibold text-text-primary mb-8">SentinelIQ</div>

      <div className="bg-surface border border-border rounded-card p-8 flex flex-col items-center text-center">
        <h1 className="font-sans text-[18px] font-semibold text-text-primary mb-6">
          Email verification isn&apos;t required — your account is ready to use.
        </h1>
        <Link href="/dashboard" className="inline-flex min-h-[44px] items-center justify-center rounded-btn bg-navy px-4 py-3 font-sans text-[14px] font-semibold text-white transition-colors hover:bg-[#142848] active:bg-[#0E1E38]">
          Go to Dashboard
        </Link>
      </div>

      <div className="text-center mt-5">
        <Link href="/login" className="font-sans text-[13px] text-navy hover:underline">Sign in</Link>
      </div>
    </div>
  );
}
