import { apiRequest } from "./client"
import type { User, LoginRequest, RegisterRequest } from "@/types/user"

export function login(credentials: LoginRequest): Promise<void> {
  const form = new URLSearchParams()
  form.set("username", credentials.email)
  form.set("password", credentials.password)
  return apiRequest<void>("/auth/login", { method: "POST", body: form })
}

export function register(data: RegisterRequest): Promise<void> {
  return apiRequest<void>("/auth/register", { method: "POST", body: data })
}

export function logout(): Promise<void> {
  return apiRequest<void>("/auth/logout", { method: "POST" })
}

export function getMe(): Promise<User> {
  return apiRequest<User>("/auth/me")
}

export function updateProfile(fullName: string): Promise<User> {
  return apiRequest<User>("/auth/me", { method: "PATCH", body: { full_name: fullName } })
}

export function changePassword(currentPassword: string, newPassword: string): Promise<{ status: "ok" }> {
  return apiRequest<{ status: "ok" }>("/auth/change-password", {
    method: "POST",
    body: { current_password: currentPassword, new_password: newPassword },
  })
}

export function deleteAccount(password: string): Promise<{ status: "ok" }> {
  return apiRequest<{ status: "ok" }>("/auth/me", { method: "DELETE", body: { password } })
}

export function createRecoveryCode(currentPassword: string): Promise<{ recovery_code: string }> {
  return apiRequest<{ recovery_code: string }>("/auth/recovery-code", {
    method: "POST",
    body: { current_password: currentPassword },
  })
}

export function recoverAccount(email: string, recoveryCode: string, newPassword: string): Promise<{ status: "ok" }> {
  return apiRequest<{ status: "ok" }>("/auth/recover", {
    method: "POST",
    body: { email, recovery_code: recoveryCode, new_password: newPassword },
  })
}
