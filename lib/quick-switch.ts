/** Tipos del cambio rápido de usuario con PIN. */

export interface QuickSwitchMember {
  id: string
  name: string | null
  username: string | null
  roles: string[]
  hasPin: boolean
}

export interface QuickSwitchOptions {
  organizationName: string
  members: QuickSwitchMember[]
}
