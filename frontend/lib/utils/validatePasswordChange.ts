export function validatePasswordChange(currentPassword: string, newPassword: string, confirmation: string): string | null {
  if (!currentPassword) return "Enter your current password."
  if (newPassword.length < 8) return "Use at least 8 characters for your new password."
  if (newPassword !== confirmation) return "Passwords do not match."
  if (newPassword === currentPassword) return "Choose a password that differs from your current password."
  return null
}
