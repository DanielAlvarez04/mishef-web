import { redirect } from "next/navigation"

import { OnboardingFlow } from "@/components/onboarding/onboarding-flow"
import { apiFetch } from "@/lib/api"
import { getBranches } from "@/lib/branch-server"
import { isAdmin, requireUser } from "@/lib/session"

export default async function OnboardingPage() {
  const user = await requireUser()

  // Se puede repetir como asistente de configuración; solo los administradores
  // pueden hacerlo.
  if (!isAdmin(user)) {
    redirect("/dashboard")
  }

  const branches = await getBranches()
  const initialBranchName =
    branches.find((branch) => branch.isActive)?.name ?? ""
  const organizationResponse = await apiFetch("/organizations/current")
  const organization = organizationResponse.ok
    ? ((await organizationResponse.json()) as {
        businessType?: string | null
        serviceTypes?: string[]
        goals?: string[]
      })
    : null
  const zonesResponse = await apiFetch("/tables/zones").catch(() => null)
  const zones = zonesResponse?.ok
    ? ((await zonesResponse.json()) as Array<{
        id: string
        name: string
        tableCount: number
      }>)
    : []
  const initialZones = zones.map((zone) => ({
    id: zone.id,
    name: zone.name,
    tables: zone.tableCount,
  }))

  return (
    <OnboardingFlow
      initialBusinessName={user.organizationName ?? ""}
      initialBusinessType={organization?.businessType ?? ""}
      initialName={user.name ?? ""}
      initialUsername={user.username ?? ""}
      initialSlug={user.organizationSlug ?? ""}
      initialOnboarded={user.onboarded}
      initialBranchName={initialBranchName}
      initialCurrency={user.organizationCurrency}
      initialServiceTypes={organization?.serviceTypes ?? []}
      initialGoals={organization?.goals ?? []}
      initialZones={initialZones}
      currentUsername={user.username}
      tenantDomain={
        process.env.NEXT_PUBLIC_TENANT_DOMAIN ?? "mishef.co"
      }
    />
  )
}