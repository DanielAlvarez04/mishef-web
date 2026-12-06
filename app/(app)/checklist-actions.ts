"use server"

import type { OnboardingChecklistStatus } from "@/lib/onboarding-checklist"
import { readApi, type ActionResult } from "@/lib/server-api"

/** Progreso del checklist de primeros pasos, calculado por la API. */
export async function getChecklistStatus(): Promise<
  ActionResult<OnboardingChecklistStatus>
> {
  return readApi<OnboardingChecklistStatus>("/onboarding/checklist")
}
