import { redirect } from "next/navigation"

/** Ruta anterior; se conserva para redirigir enlaces ya compartidos. */
export default async function LegacyCustomerOrderPage({
  params,
}: {
  params: Promise<{ token: string }>
}) {
  const { token } = await params
  redirect(`/mi/order/${token}`)
}
