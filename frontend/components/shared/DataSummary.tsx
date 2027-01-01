// Describes services/audit_log.py and delete_account() in the backend. Keep them in step.
export function ActivitySummary() {
  return (
    <p>
      We store each account action with its time, your IP address and details such as the ticker. In the app only you can see it, in Settings → Activity, which shows the latest 100 entries. It is kept until you delete your account. Server logs are separate and also contain IP addresses.
    </p>
  )
}

export function DeletionSummary() {
  return (
    <div className="flex flex-col gap-2">
      <p>
        <strong>Deleted:</strong> your account, your organisation (if no one else is in it), watchlist, alerts, analysis-run history and activity log.
      </p>
      <p>
        <strong>Kept:</strong> shared company results and reports, which are not linked to you; the ID of your revoked sign-in token until it expires; and hosting and server logs, which can include IP addresses and any issue reports you sent.
      </p>
    </div>
  )
}
