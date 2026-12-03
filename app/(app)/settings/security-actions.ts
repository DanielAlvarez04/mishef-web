"use server"

import { revalidatePath } from "next/cache"
import { cookies } from "next/headers"

import { mutateApi, type ActionResult } from "@/lib/server-api"
import { requireUser } from "@/lib/session"
import { VERIFY_SNOOZE_COOKIE, VERIFY_SNOOZE_DAYS } from "@/lib/verify-email"

const PATHS = ["/settings"]

/** Reenvía el correo de verificación (para el banner y Ajustes). */
export async function resendVerification(): Promise<ActionResult> {
  await requireUser()
  return mutateApi("/auth/resend-verification", "POST", undefined, PATHS)
}

/** Acción de formulario: ignora el resultado, el banner se refresca solo. */
export async function resendVerificationForm(): Promise<void> {
  await resendVerification()
}

/**
 * Oculta el aviso de verificación durante tres días.
 *
 * La cookie guarda el id del usuario para que el recordatorio no se oculte en
 * otra cuenta del mismo navegador. Al expirar, el aviso vuelve a aparecer.
 */
export async function snoozeVerificationForm(): Promise<void> {
  const user = await requireUser()

  if (user.emailVerified) return

  const jar = await cookies()

  jar.set(VERIFY_SNOOZE_COOKIE, user.id, {
    expires: new Date(
      Date.now() + VERIFY_SNOOZE_DAYS * 24 * 60 * 60 * 1000
    ),
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
  })

  revalidatePath("/", "layout")
}

/** Inicia la activación de 2FA; envía el código al correo. */
export async function startTwoFactor(): Promise<
  ActionResult<{ challengeId: string }>
> {
  await requireUser()
  return mutateApi("/auth/2fa/enable", "POST", undefined, PATHS)
}

/** Confirma el código y activa 2FA. */
export async function confirmTwoFactor(
  challengeId: string,
  code: string
): Promise<
  ActionResult<{ twoFactorEnabled: boolean; recoveryCodes?: string[] }>
> {
  await requireUser()
  return mutateApi("/auth/2fa/enable/confirm", "POST", { challengeId, code }, PATHS)
}

/** Desactiva 2FA pidiendo la contraseña actual. */
export async function disableTwoFactor(
  password: string
): Promise<ActionResult<{ twoFactorEnabled: boolean }>> {
  await requireUser()
  return mutateApi("/auth/2fa/disable", "POST", { password }, PATHS)
}

/** Revoca una sesión concreta de la cuenta. */
export async function revokeSession(sessionId: string): Promise<ActionResult> {
  await requireUser()
  return mutateApi(
    `/auth/sessions/${encodeURIComponent(sessionId)}`,
    "DELETE",
    undefined,
    PATHS
  )
}

/** Cambia la contraseña; la API revoca las sesiones y borra las cookies. */
export async function changePassword(
  currentPassword: string,
  newPassword: string
): Promise<ActionResult> {
  await requireUser()
  return mutateApi(
    "/auth/change-password",
    "POST",
    { currentPassword, newPassword },
    PATHS
  )
}
