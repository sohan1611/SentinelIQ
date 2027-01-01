"use client";

import { useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { recoverAccount } from "@/lib/api/auth";
import { SUPPORT_EMAIL } from "@/lib/constants/support";
import { ApiError } from "@/types/api";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [done, setDone] = useState(false);

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (isSaving) return;
    const problem = !email.trim() || !code.trim() || !password
      ? "Fill in every field."
      : password.length < 8
        ? "New password must be at least 8 characters."
        : password !== confirmation
          ? "Passwords do not match."
          : null;
    setError(problem);
    if (problem) return;

    setIsSaving(true);
    try {
      await recoverAccount(email.trim(), code.trim(), password);
      setDone(true);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Something went wrong. Please try again.");
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <div className="w-full">
      <div className="flex flex-col items-center mb-8">
        <div className="font-sans text-[16px] font-semibold text-text-primary mb-1">SentinelIQ</div>
        <p className="font-sans text-[12px] text-text-muted">Corporate fraud intelligence.</p>
      </div>

      <div className="bg-surface border border-border rounded-card p-8">
        <h1 className="font-sans text-[18px] font-semibold text-text-primary mb-2">Reset your password</h1>
        {done ? (
          <div role="status" className="font-sans text-[13px] text-text-secondary leading-relaxed">
            <p className="mb-3">Your password has been changed. The recovery code is now used up. Create a new one in Settings → Account after you sign in.</p>
            <Link href="/login" className="text-navy underline">Sign in</Link>
          </div>
        ) : (
          <>
            <p className="font-sans text-[13px] text-text-secondary leading-relaxed mb-5">
              Enter your email and recovery code to choose a new password. Email reset isn&apos;t available.
            </p>
            <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-4">
              <Input id="recover-email" label="Email" type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} disabled={isSaving} />
              <Input id="recover-code" label="Recovery code" autoComplete="off" autoCapitalize="none" spellCheck={false} value={code} onChange={(e) => setCode(e.target.value)} disabled={isSaving} />
              <Input id="recover-password" label="New password" type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} disabled={isSaving} />
              <Input id="recover-confirm" label="Confirm new password" type="password" autoComplete="new-password" value={confirmation} onChange={(e) => setConfirmation(e.target.value)} disabled={isSaving} />
              {error && <p role="alert" className="font-sans text-[13px] text-risk-high">{error}</p>}
              <Button type="submit" variant="primary" isLoading={isSaving}>Set new password</Button>
            </form>
            <p className="mt-5 font-sans text-[13px] text-text-secondary leading-relaxed">
              {SUPPORT_EMAIL ? (
                <>No recovery code? <a href={`mailto:${SUPPORT_EMAIL}`} className="text-navy underline">Email support</a>. Never send your password.</>
              ) : (
                "No recovery code? Without one, a forgotten password can't be recovered."
              )}
            </p>
          </>
        )}
      </div>

      <div className="text-center mt-5">
        <Link href="/login" className="font-sans text-[13px] text-navy hover:underline">
          Back to sign in →
        </Link>
      </div>
    </div>
  );
}
