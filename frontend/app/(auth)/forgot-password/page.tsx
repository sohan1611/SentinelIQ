import Link from "next/link";
import { SupportLink } from "@/components/shared/SupportLink";

export default function ForgotPasswordPage() {
  return (
    <div className="w-full">
      <div className="flex flex-col items-center mb-8">
        <div className="font-sans text-[16px] font-semibold text-text-primary mb-1">SentinelIQ</div>
        <p className="font-sans text-[12px] text-text-muted">Corporate fraud intelligence.</p>
      </div>

      <div className="bg-surface border border-border rounded-card p-8">
        <h1 className="font-sans text-[18px] font-semibold text-text-primary mb-2">Reset your password</h1>
        <p className="font-sans text-[13px] text-text-secondary leading-relaxed">
          Password reset by email isn&apos;t available yet. If you can still sign in, you can change your password in Settings → Account. If you&apos;re locked out, contact us — <SupportLink /> — from the address you registered with (never include your password).
        </p>
      </div>

      <div className="text-center mt-5">
        <Link href="/login" className="font-sans text-[13px] text-navy hover:underline">
          Back to sign in →
        </Link>
      </div>
    </div>
  );
}
