"use client"

import { useState } from "react"
import { Button } from "@/components/ui/Button"
import { Input } from "@/components/ui/Input"
import { useAuth } from "@/contexts/AuthContext"
import { createRecoveryCode } from "@/lib/api/auth"
import { ApiError } from "@/types/api"

export function RecoveryCodeCard() {
  const { user, setUser } = useAuth()
  const [password, setPassword] = useState("")
  const [code, setCode] = useState<string | null>(null)
  const [copyStatus, setCopyStatus] = useState("")
  const [error, setError] = useState<string | null>(null)
  const [isSaving, setIsSaving] = useState(false)

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault()
    if (!password || isSaving) return
    setIsSaving(true)
    setError(null)
    setCopyStatus("")
    try {
      const { recovery_code } = await createRecoveryCode(password)
      setCode(recovery_code)
      setPassword("")
      if (user) setUser({ ...user, has_recovery_code: true })
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not create a recovery code. Please try again.")
    } finally {
      setIsSaving(false)
    }
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(code ?? "")
      setCopyStatus("Copied.")
    } catch {
      setCopyStatus("Couldn't copy. Select the code and copy it yourself.")
    }
  }

  return (
    <form onSubmit={handleSubmit} className="bg-surface border border-border rounded-card p-6">
      <h2 className="font-sans text-[10px] font-medium uppercase tracking-[0.08em] text-text-secondary mb-4">RECOVERY CODE</h2>
      <p className="mb-2 font-sans text-[13px] text-text-secondary">
        A recovery code lets you set a new password if you are locked out. It works once. Email reset isn&apos;t available.
      </p>
      {user?.has_recovery_code !== undefined && (
        <p className="mb-4 font-sans text-[13px] text-text-primary">
          {user.has_recovery_code ? "You have a recovery code. A new one replaces it." : "You don't have a recovery code yet."}
        </p>
      )}
      {code && (
        <div className="mb-4 rounded-btn border border-navy p-4">
          <p className="mb-2 font-sans text-[13px] text-text-primary">
            Save this code now. We can&apos;t show it again. It replaces any previous code.
          </p>
          <div className="flex flex-wrap items-center gap-3">
            <code data-testid="recovery-code" className="font-mono text-[16px] break-all select-all">{code}</code>
            <Button type="button" variant="secondary" onClick={copy}>Copy</Button>
          </div>
          <p role="status" className="mt-2 font-sans text-[12px] text-text-secondary">{copyStatus}</p>
        </div>
      )}
      <div className="mb-4 max-w-[400px]">
        <Input
          id="settings-recovery-password"
          label="Current password for recovery code"
          type="password"
          autoComplete="current-password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          disabled={isSaving}
        />
      </div>
      {error && <p role="alert" className="mb-4 font-sans text-[13px] text-risk-high">{error}</p>}
      <div className="flex justify-end">
        <Button type="submit" variant="secondary" disabled={!password} isLoading={isSaving}>
          {user?.has_recovery_code ? "Replace recovery code" : "Create recovery code"}
        </Button>
      </div>
    </form>
  )
}
