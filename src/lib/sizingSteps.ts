/**
 * Step-by-step mirror of the API's sizing model (api/common/sizing.py), used only by the
 * "How to calculate" page to show the working. The real results always come from the API.
 */
import { BATTERY_SAFETY_LIMIT, INVERTER_EFFICIENCY } from './model'
import { num } from './format'

export const POWER_FACTOR = 0.8
export const BATTERY_UNIT_VOLTAGE = 12
export const PEAK_SUN_HOURS = 6
export const SOLAR_SYSTEM_EFFICIENCY = 0.8
export const CONTROLLER_SAFETY_FACTOR = 1.25
export const MAX_PARALLEL_STRINGS = 3
/** (max kVA, volts) tiers; anything larger is recommended 48 V. */
export const VOLTAGE_TIERS_KVA: [number, number][] = [
  [1.0, 12],
  [3.0, 24],
]

export type Mode = 'v1' | 'v2'

export type SampleItem = {
  id: number
  name: string
  power_rating: number
  quantity: number
  /** Per-item hours; used by v2 only. */
  backup_time: number
}

export type SampleInput = {
  items: SampleItem[]
  /** Shared hours; used by v1 only. */
  backup_time: number
  battery_voltage: number
  battery_capacity: number
  panel_wattage: number
}

export type Step = {
  id: string
  title: string
  explanation: string
  formula: string
  substituted: string
  result: string
  /** Optional extra lines of working (e.g. v2 per-appliance energy). */
  detail?: string[]
  warning?: string
}

export type Summary = {
  totalLoadW: number
  energyWh: number
  inverterKva: number
  recommendedVoltage: number
  batteryAh: number
  batteriesInSeries: number
  parallelStrings: number
  numberOfBatteries: number
  solarWp: number
  numberOfPanels: number
  arrayCurrentA: number
  controllerCurrentA: number
}

const round2 = (x: number) => Math.round((x + Number.EPSILON) * 100) / 100
/** Matches sizing.py safe_ceil: ceil(round(x, 9)) so float noise never adds a unit. */
const safeCeil = (x: number) => Math.ceil(Math.round(x * 1e9) / 1e9)

export function recommendedVoltage(kva: number): number {
  for (const [maxKva, volts] of VOLTAGE_TIERS_KVA) if (kva <= maxKva) return volts
  return 48
}

export const SAMPLE: SampleInput = {
  items: [
    { id: 1, name: 'LED bulb', power_rating: 10, quantity: 4, backup_time: 8 },
    { id: 2, name: 'Ceiling fan', power_rating: 75, quantity: 2, backup_time: 6 },
    { id: 3, name: 'Television', power_rating: 120, quantity: 1, backup_time: 3 },
    { id: 4, name: 'Refrigerator', power_rating: 150, quantity: 1, backup_time: 10 },
    { id: 5, name: 'Laptop', power_rating: 65, quantity: 1, backup_time: 4 },
  ],
  backup_time: 6,
  battery_voltage: 24,
  battery_capacity: 200,
  panel_wattage: 400,
}

const valid = (x: number) => Number.isFinite(x) && x > 0

export function isComputable(mode: Mode, input: SampleInput): boolean {
  const items = input.items.filter((i) => valid(i.power_rating) && valid(i.quantity))
  if (items.length === 0) return false
  if (mode === 'v1' && !valid(input.backup_time)) return false
  if (mode === 'v2' && !items.some((i) => valid(i.backup_time))) return false
  return [input.battery_voltage, input.battery_capacity, input.panel_wattage].every(valid)
}

export function buildSteps(mode: Mode, input: SampleInput): { steps: Step[]; summary: Summary } {
  const items = input.items.filter((i) => valid(i.power_rating) && valid(i.quantity))
  const V = input.battery_voltage
  const C = input.battery_capacity
  const W = input.panel_wattage

  // 1. Total load
  const P = round2(items.reduce((s, i) => s + i.power_rating * i.quantity, 0))
  const loadTerms = items.map((i) => `${num(i.power_rating)} × ${num(i.quantity)}`)

  // 2. Energy
  let E: number
  let energyStep: Step
  if (mode === 'v1') {
    const h = input.backup_time
    E = round2(P * h)
    energyStep = {
      id: 'energy',
      title: 'Daily energy',
      explanation:
        'Standard sizing uses one backup time for every appliance, so energy is simply the total load multiplied by that time.',
      formula: 'E = P × backup time',
      substituted: `E = ${num(P)} W × ${num(h)} h`,
      result: `${num(E)} Wh`,
    }
  } else {
    const parts = items.map((i) => ({
      name: i.name || 'Appliance',
      wh: round2(i.power_rating * i.quantity * (valid(i.backup_time) ? i.backup_time : 0)),
      text: `${num(i.power_rating)} × ${num(i.quantity)} × ${num(valid(i.backup_time) ? i.backup_time : 0)} h`,
    }))
    E = round2(parts.reduce((s, p) => s + p.wh, 0))
    energyStep = {
      id: 'energy',
      title: 'Daily energy',
      explanation:
        'Custom sizing gives each appliance its own backup time, so energy is worked out per appliance and then added up.',
      formula: 'E = Σ (watts × quantity × hours)',
      substituted: `E = ${parts.map((p) => num(p.wh)).join(' + ')}`,
      result: `${num(E)} Wh`,
      detail: parts.map((p) => `${p.name}: ${p.text} = ${num(p.wh)} Wh`),
    }
  }

  // 3. Inverter
  const kva = round2(P / POWER_FACTOR / 1000)
  // 4. Recommended voltage
  const recV = recommendedVoltage(kva)
  // 5. Battery bank
  const bankAh = round2(E / (V * INVERTER_EFFICIENCY * BATTERY_SAFETY_LIMIT))
  // 6. Batteries
  const series = safeCeil(V / BATTERY_UNIT_VOLTAGE)
  const strings = safeCeil(bankAh / C)
  const batteries = series * strings
  // 7–10. Solar and controller
  const wp = round2(E / (PEAK_SUN_HOURS * SOLAR_SYSTEM_EFFICIENCY))
  const panels = safeCeil(wp / W)
  const arrayA = round2((panels * W) / V)
  const ctrlA = round2((panels * W * CONTROLLER_SAFETY_FACTOR) / V)

  const steps: Step[] = [
    {
      id: 'load',
      title: 'Total load',
      explanation:
        'Add up the power of everything that could run at the same time: watts × quantity for each appliance.',
      formula: 'P = Σ (watts × quantity)',
      substituted: `P = ${loadTerms.join(' + ')}`,
      result: `${num(P)} W`,
    },
    energyStep,
    {
      id: 'inverter',
      title: 'Inverter size',
      explanation:
        'Inverters are rated in kVA. Divide the load by the power factor (0.8) and by 1,000 to convert W to kVA. Backup time does not affect this.',
      formula: 'kVA = P ÷ 0.8 ÷ 1000',
      substituted: `kVA = ${num(P)} ÷ 0.8 ÷ 1000`,
      result: `${num(kva)} kVA`,
    },
    {
      id: 'voltage',
      title: 'Recommended system voltage',
      explanation:
        'Bigger inverters need higher battery voltage to keep currents safe: up to 1 kVA → 12 V, up to 3 kVA → 24 V, above that → 48 V.',
      formula: '≤ 1 kVA → 12 V · ≤ 3 kVA → 24 V · else 48 V',
      substituted: `${num(kva)} kVA → ${recV} V (you chose ${num(V)} V)`,
      result: `${recV} V`,
      warning:
        V < recV
          ? `${num(V)} V is below the recommended ${recV} V for a ${num(kva)} kVA inverter.`
          : undefined,
    },
    {
      id: 'bank',
      title: 'Battery bank capacity',
      explanation:
        'The bank must deliver E through an 80%-efficient inverter while only using 50% of its capacity (depth of discharge).',
      formula: 'Ah = E ÷ (V × 0.8 × 0.5)',
      substituted: `Ah = ${num(E)} ÷ (${num(V)} × 0.8 × 0.5) = ${num(E)} ÷ ${num(V * 0.4)}`,
      result: `${num(bankAh)} Ah`,
    },
    {
      id: 'batteries',
      title: 'Number of batteries',
      explanation:
        'Each battery is 12 V, so connect enough in series to reach the system voltage. Then add parallel strings until the bank has enough Ah.',
      formula: 'series = ⌈V ÷ 12⌉ · strings = ⌈Ah ÷ C⌉ · total = series × strings',
      substituted: `series = ⌈${num(V)} ÷ 12⌉ = ${series} · strings = ⌈${num(bankAh)} ÷ ${num(C)}⌉ = ${strings} · ${series} × ${strings}`,
      result: `${batteries} × ${num(C)} Ah`,
      warning:
        strings > MAX_PARALLEL_STRINGS
          ? `${strings} parallel strings is more than ${MAX_PARALLEL_STRINGS}; consider larger batteries or a higher voltage.`
          : undefined,
    },
    {
      id: 'solar',
      title: 'Solar array size',
      explanation:
        'The panels must put back E in one day: 6 peak sun hours at 80% system efficiency.',
      formula: 'Wp = E ÷ (6 × 0.8)',
      substituted: `Wp = ${num(E)} ÷ 4.8`,
      result: `${num(wp)} Wp`,
    },
    {
      id: 'panels',
      title: 'Number of panels',
      explanation: 'Divide the array size by one panel’s wattage and round up.',
      formula: 'panels = ⌈Wp ÷ panel W⌉',
      substituted: `panels = ⌈${num(wp)} ÷ ${num(W)}⌉`,
      result: `${panels} × ${num(W)} W`,
    },
    {
      id: 'array',
      title: 'Array current',
      explanation: 'The current the installed panels push into the battery at system voltage.',
      formula: 'I = panels × W ÷ V',
      substituted: `I = ${panels} × ${num(W)} ÷ ${num(V)}`,
      result: `${num(arrayA)} A`,
    },
    {
      id: 'controller',
      title: 'Charge controller',
      explanation: 'Size the charge controller 25% above the array current for headroom.',
      formula: 'I = panels × W × 1.25 ÷ V',
      substituted: `I = ${panels} × ${num(W)} × 1.25 ÷ ${num(V)}`,
      result: `${num(ctrlA)} A`,
    },
  ]

  return {
    steps,
    summary: {
      totalLoadW: P,
      energyWh: E,
      inverterKva: kva,
      recommendedVoltage: recV,
      batteryAh: bankAh,
      batteriesInSeries: series,
      parallelStrings: strings,
      numberOfBatteries: batteries,
      solarWp: wp,
      numberOfPanels: panels,
      arrayCurrentA: arrayA,
      controllerCurrentA: ctrlA,
    },
  }
}
