"use client"

import * as React from "react"

import {
  formatMoney,
  formatMoneySymbol,
  type MoneyFormatter,
} from "./catalog"

export type { MoneyFormatter } from "./catalog"
export type { SupportedCurrency } from "./currency-config"

interface CurrencyContextValue {
  /** Código ISO 4217 de la organización. */
  currency: string
  /** Muestra solo el símbolo (`$`) en lugar del código (`MXN`). */
  symbolOnly: boolean
}

/**
 * Moneda de la organización activa.
 *
 * Es un contexto de React (no estado global de módulo) para que la app sea
 * multiinquilino: cada render usa la moneda de su propia organización.
 */
const CurrencyContext = React.createContext<CurrencyContextValue | null>(null)

export function CurrencyProvider({
  currency,
  symbolOnly = false,
  children,
}: {
  currency: string
  /** Solo aplica a las rutas que muestran importes con `$`. */
  symbolOnly?: boolean
  children: React.ReactNode
}) {
  const value = React.useMemo(
    () => ({ currency, symbolOnly }),
    [currency, symbolOnly]
  )

  return (
    <CurrencyContext.Provider value={value}>
      {children}
    </CurrencyContext.Provider>
  )
}

/** Moneda configurada; `MXN` si el componente se renderiza sin provider. */
export function useCurrency(): string {
  return React.useContext(CurrencyContext)?.currency ?? "MXN"
}

/**
 * Etiqueta para prefijos de importes: `$` en Catálogo e Inventario, o el código
 * ISO (`MXN`) en el resto de la app.
 */
export function useCurrencyLabel(): string {
  const context = React.useContext(CurrencyContext)
  if (context?.symbolOnly) return "$"
  return context?.currency ?? "MXN"
}

/**
 * Formateador de importes ligado a la moneda de la organización.
 *
 * Devuelve una función estable mientras la moneda o el modo no cambien. Por
 * defecto usa `MXN 500.00` / `USD 500.00`; con `symbolOnly` usa `$500.00`.
 */
export function useMoney(): MoneyFormatter {
  const context = React.useContext(CurrencyContext)
  const currency = context?.currency ?? "MXN"
  const symbolOnly = context?.symbolOnly ?? false

  return React.useCallback(
    (value: string | number) =>
      symbolOnly
        ? formatMoneySymbol(value, currency)
        : formatMoney(value, currency),
    [currency, symbolOnly]
  )
}
