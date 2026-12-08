"use client"

import * as React from "react"
import { es } from "date-fns/locale"
import type { DateRange } from "react-day-picker"
import { CalendarIcon, XIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Calendar } from "@/components/ui/calendar"
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover"
import {
  formatDateRangeLabel,
  formatLongDate,
  formatShortDate,
  toISODate,
  toLocalDate,
} from "@/lib/date"
import { cn } from "cn"

/** Un solo día, con input oculto para que `FormData` siga funcionando. */
export function DatePicker({
  id,
  name,
  defaultValue,
  placeholder = "Selecciona una fecha",
  required,
  disabled,
  className,
}: {
  id?: string
  name: string
  defaultValue?: string | null
  placeholder?: string
  required?: boolean
  disabled?: boolean
  className?: string
}) {
  const [date, setDate] = React.useState<Date | undefined>(() =>
    toLocalDate(defaultValue)
  )
  const [open, setOpen] = React.useState(false)
  const now = new Date()

  return (
    <>
      <input type="hidden" name={name} value={date ? toISODate(date) : ""} />
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger
          render={
            <Button
              type="button"
              variant="outline"
              id={id}
              disabled={disabled}
              aria-required={required || undefined}
              data-empty={!date}
              className={cn(
                "w-full justify-start px-2.5 font-normal data-[empty=true]:text-muted-foreground",
                className
              )}
            />
          }
        >
          <CalendarIcon data-icon="inline-start" />
          <span className="truncate">
            {date ? formatLongDate(date) : placeholder}
          </span>
        </PopoverTrigger>
        <PopoverContent className="w-auto p-0" align="start">
          <Calendar
            mode="single"
            locale={es}
            selected={date}
            defaultMonth={date}
            captionLayout="dropdown"
            startMonth={new Date(now.getFullYear() - 5, 0)}
            endMonth={new Date(now.getFullYear() + 1, 11)}
            autoFocus
            onSelect={(next) => {
              setDate(next)
              setOpen(false)
            }}
          />
        </PopoverContent>
      </Popover>
    </>
  )
}

export interface DateRangePreset {
  label: string
  /** Se calcula al hacer clic para no desfasar fechas entre servidor y cliente. */
  range: () => DateRange
}

/** Rango de fechas con presets, para filtros de periodo. */
export function DateRangePicker({
  id,
  value,
  onChange,
  presets,
  align = "end",
  ariaLabel,
  className,
}: {
  id?: string
  value?: DateRange
  onChange: (range: DateRange | undefined) => void
  presets?: DateRangePreset[]
  align?: "start" | "center" | "end"
  ariaLabel?: string
  className?: string
}) {
  const [open, setOpen] = React.useState(false)
  const [draft, setDraft] = React.useState<DateRange | undefined>(value)

  const label = value?.from
    ? value.to
      ? formatDateRangeLabel(value.from, value.to)
      : `Desde ${formatShortDate(value.from)}`
    : value?.to
      ? `Hasta ${formatShortDate(value.to)}`
      : "Elige un periodo"

  function handleOpenChange(next: boolean) {
    if (next) setDraft(value)
    setOpen(next)
  }

  function select(next: DateRange | undefined) {
    setDraft(next)
    if (next?.from && next?.to) {
      onChange(next)
      setOpen(false)
    }
  }

  return (
    <Popover open={open} onOpenChange={handleOpenChange}>
      <PopoverTrigger
        render={
          <Button
            type="button"
            variant="outline"
            id={id}
            aria-label={ariaLabel}
            data-empty={!value?.from && !value?.to}
            className={cn(
              "max-w-full justify-start px-2.5 font-normal data-[empty=true]:text-muted-foreground",
              className
            )}
          />
        }
      >
        <CalendarIcon data-icon="inline-start" />
        <span className="truncate">{label}</span>
      </PopoverTrigger>
      <PopoverContent className="w-auto p-0" align={align}>
        <div className="flex flex-col md:flex-row">
          {presets?.length ? (
            <div className="flex flex-col gap-1 border-b p-2 md:border-r md:border-b-0">
              {presets.map((preset) => (
                <Button
                  key={preset.label}
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="justify-start font-normal"
                  onClick={() => {
                    const next = preset.range()
                    setDraft(next)
                    onChange(next)
                    setOpen(false)
                  }}
                >
                  {preset.label}
                </Button>
              ))}
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={!value?.from && !value?.to}
                className="justify-start font-normal text-muted-foreground"
                onClick={() => {
                  setDraft(undefined)
                  onChange(undefined)
                  setOpen(false)
                }}
              >
                <XIcon data-icon="inline-start" />
                Quitar
              </Button>
            </div>
          ) : null}
          <Calendar
            mode="range"
            locale={es}
            selected={draft}
            defaultMonth={draft?.from ?? value?.from}
            numberOfMonths={2}
            autoFocus
            onSelect={select}
          />
        </div>
      </PopoverContent>
    </Popover>
  )
}
