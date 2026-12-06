import { Info } from 'lucide-react'
import { cn } from 'cn'

import { Card, CardContent } from '@/components/ui/card'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'

import { formatDate, formatSignedPercent } from '../format'
import type { Currency, Summary } from '../types'
import { Amount } from './amount'
import { Delta } from './delta'

type KpiTilesProps = {
  change: Summary['change']
  ath: Summary['ath']
  invested: Summary['invested']
  total: number
  currency: Currency
}

export function KpiTiles({ change, ath, invested, total, currency }: KpiTilesProps) {
  return (
    <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-5">
      <KpiTile label="24 godziny">
        <Delta change={change.h24} currency={currency} />
      </KpiTile>
      <KpiTile label="7 dni">
        <Delta change={change.d7} currency={currency} />
      </KpiTile>
      <KpiTile label="30 dni">
        <Delta change={change.d30} currency={currency} />
      </KpiTile>
      <KpiTile label="Maksimum (ATH)">
        <Ath ath={ath} total={total} currency={currency} />
      </KpiTile>
      {/*
        Nieparzysty piąty kafelek. Na dwóch kolumnach (telefon, tablet) zajmuje
        cały PIERWSZY rząd — wynik od wpłat jest wtedy na samej górze, a pod nim
        24 h / 7 d / 30 d / ATH. Na desktopie wraca na koniec rzędu, po ATH.
        W DOM-ie zostaje ostatni, więc czytnik ekranu czyta go po ATH.
      */}
      <KpiTile label="Od wpłat" className="order-first col-span-2 lg:order-none lg:col-span-1">
        <InvestedResult invested={invested} currency={currency} />
      </KpiTile>
    </div>
  )
}

type AthProps = {
  ath: Summary['ath']
  total: number
  currency: Currency
}

/**
 * Bez historii nie ma szczytu. Kafelek zostaje na siatce, a treść mówi
 * „brak danych” — tak samo jak `Delta` przy pustej zmianie.
 */
function Ath({ ath, total, currency }: AthProps) {
  if (!ath) {
    return <span className="text-muted-foreground">brak danych</span>
  }

  // Spadek od ATH jest zawsze <= 0, więc znak nadaje mu kierunek bez koloru.
  const drawdown = ath.value > 0 ? total / ath.value - 1 : 0

  return (
    <>
      <span className="text-base font-medium num">
        <Amount value={ath.value} currency={currency} />
      </span>
      <span className="block text-xs num text-muted-foreground">
        {formatDate(ath.at)} · {formatSignedPercent(drawdown)} od ATH
      </span>
    </>
  )
}

const OTHER_CURRENCY: Record<Currency, Currency> = { USD: 'PLN', PLN: 'USD' }

type InvestedResultProps = {
  invested: Summary['invested']
  currency: Currency
}

/**
 * Wynik względem wpłaconego kapitału. `pnl.abs` bierzemy z backendu, nie
 * liczymy z `total - value` — backend liczy go przed zaokrągleniem.
 * Bez wpłat kafelek zostaje na siatce z „brak danych”, żeby układ nie
 * przeskakiwał zależnie od danych.
 */
function InvestedResult({ invested, currency }: InvestedResultProps) {
  if (!invested) {
    return <span className="text-muted-foreground">brak danych</span>
  }

  return (
    <>
      <Delta change={invested.pnl} currency={currency} />
      <span className="mt-0.5 flex flex-wrap items-center gap-x-1 text-xs num text-muted-foreground">
        wpłacono <Amount value={invested.value} currency={currency} />
        <Tooltip>
          <TooltipTrigger
            className="rounded-sm hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
            aria-label="Jak liczony jest wpłacony kapitał"
          >
            <Info aria-hidden="true" className="size-3.5" />
          </TooltipTrigger>
          <TooltipContent className="max-w-64">
            Suma wpłat w PLN i USD. Wpłaty w {OTHER_CURRENCY[currency]} są przeliczone po bieżącym
            kursie, nie po kursie z dnia wpłaty.
          </TooltipContent>
        </Tooltip>
      </span>
    </>
  )
}

type KpiTileProps = {
  label: string
  className?: string
  children: React.ReactNode
}

function KpiTile({ label, className, children }: KpiTileProps) {
  return (
    <Card className={cn('gap-0 py-4', className)}>
      <CardContent className="px-4">
        <p className="text-xs text-muted-foreground">{label}</p>
        <div className="mt-1.5">{children}</div>
      </CardContent>
    </Card>
  )
}
