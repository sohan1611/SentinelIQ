"use client";

import { Suspense, useEffect, useState } from "react"
import { usePathname, useRouter, useSearchParams } from "next/navigation"
import { AppShell } from "@/components/layout/AppShell"
import { PageTransition } from "@/components/layout/PageTransition"
import { CommandPalette } from "@/components/layout/CommandPalette"
import { ToastProvider } from "@/contexts/ToastContext"
import { useAuth } from "@/contexts/AuthContext"
import { ROUTES } from "@/lib/constants/routes"

function SignInRedirect() {
  const router = useRouter()
  const pathname = usePathname()
  const query = useSearchParams().toString()
  const next = query ? `${pathname}?${query}` : pathname

  useEffect(() => {
    router.replace(`${ROUTES.login}?next=${encodeURIComponent(next)}`)
  }, [next, router])

  return null
}

export default function AppLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const { user, isLoading } = useAuth()
  const [isPaletteOpen, setIsPaletteOpen] = useState(false)

  const pathname = usePathname()
  useEffect(() => setIsPaletteOpen(false), [pathname])

  useEffect(() => {
    const handle = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === "k") {
        e.preventDefault()
        setIsPaletteOpen((v) => !v)
      }
    }
    window.addEventListener("keydown", handle)
    return () => window.removeEventListener("keydown", handle)
  }, [])

  if (isLoading || !user) {
    return (
      <div className="min-h-screen bg-canvas">
        {!isLoading && (
          <Suspense fallback={null}>
            <SignInRedirect />
          </Suspense>
        )}
      </div>
    )
  }

  return (
    <ToastProvider>
      <AppShell>
        <PageTransition>{children}</PageTransition>
      </AppShell>
      <CommandPalette isOpen={isPaletteOpen} onClose={() => setIsPaletteOpen(false)} />
    </ToastProvider>
  )
}
