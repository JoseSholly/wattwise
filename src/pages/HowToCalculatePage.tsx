import { AlertTriangle, ArrowLeft, ArrowRight, Plus, RotateCcw, Trash2 } from 'lucide-react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import { FadeUp, SplitWords } from '../components/landing/motion'
import { Panel } from '../components/Panel'
import { num } from '../lib/format'
import {
  buildSteps,
  isComputable,
  SAMPLE,
  type Mode,
  type SampleInput,
  type SampleItem,
  type Step,
} from '../lib/sizingSteps'

const MODES: { id: Mode; label: string; blurb: string }[] = [
  {
    id: 'v1',
    label: 'v1 · Standard sizing',
    blurb: 'One backup time shared by every appliance.',
  },
  {
    id: 'v2',
    label: 'v2 · Custom sizing',
    blurb: 'Each appliance has its own backup time.',
  },
]

const cloneSample = (): SampleInput => ({
  ...SAMPLE,
  items: SAMPLE.items.map((i) => ({ ...i })),
})

/** Number input that keeps blank as NaN so the user can clear and retype. */
function NumInput({
  value,
  onChange,
  label,
  step = 'any',
  className = '',
}: {
  value: number
  onChange: (v: number) => void
  label: string
  step?: string
  className?: string
}) {
  return (
    <input
      type="number"
      inputMode="decimal"
      min={0}
      step={step}
      aria-label={label}
      className={`control ${className}`}
      aria-invalid={!(value > 0)}
      value={Number.isFinite(value) ? value : ''}
      onChange={(e) => onChange(e.target.value === '' ? Number.NaN : Number(e.target.value))}
    />
  )
}

export function HowToCalculatePage() {
  const [mode, setMode] = useState<Mode>('v1')
  const [input, setInput] = useState<SampleInput>(cloneSample)
  const [current, setCurrent] = useState(0)
  const [showAll, setShowAll] = useState(false)
  const reduce = useReducedMotion()

  const ok = isComputable(mode, input)
  const result = useMemo(() => (ok ? buildSteps(mode, input) : null), [ok, mode, input])
  const steps = result?.steps ?? []
  const last = steps.length - 1

  const setItem = (id: number, patch: Partial<SampleItem>) =>
    setInput((s) => ({ ...s, items: s.items.map((i) => (i.id === id ? { ...i, ...patch } : i)) }))
  const addItem = () =>
    setInput((s) => ({
      ...s,
      items: [
        ...s.items,
        {
          id: Math.max(0, ...s.items.map((i) => i.id)) + 1,
          name: 'New appliance',
          power_rating: 100,
          quantity: 1,
          backup_time: 4,
        },
      ],
    }))
  const removeItem = (id: number) =>
    setInput((s) => ({ ...s, items: s.items.filter((i) => i.id !== id) }))
  const reset = () => {
    setInput(cloneSample())
    setCurrent(0)
  }

  const visible = showAll ? steps : steps.slice(0, current + 1)

  return (
    <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6 sm:py-20">
      <FadeUp>
        <p className="label-mono">How to calculate</p>
      </FadeUp>
      <SplitWords
        as="h1"
        text="Size a backup system by hand, one step at a time."
        className="display mt-4 max-w-3xl font-display text-4xl font-semibold leading-[1.05] tracking-[-0.03em] text-fg sm:text-5xl"
      />
      <FadeUp delay={0.1}>
        <p className="mt-6 max-w-2xl text-[15px] leading-relaxed text-muted sm:text-base">
          This is the exact maths WattWise’s API runs. It starts with a simple sample house. Pick a
          version, click <strong className="text-fg">Next step</strong>, and change any number to
          see every step update. The two versions differ only in step 2, daily energy.
        </p>
      </FadeUp>

      {/* Version toggle */}
      <div
        role="tablist"
        aria-label="Calculation version"
        className="mt-10 inline-flex flex-wrap gap-2 rounded-full border border-line bg-surface p-1"
      >
        {MODES.map((m) => (
          <button
            key={m.id}
            role="tab"
            type="button"
            aria-selected={mode === m.id}
            onClick={() => {
              setMode(m.id)
              setCurrent(0)
            }}
            className={`rounded-full px-4 py-2 text-sm font-medium transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent-ink ${
              mode === m.id ? 'bg-accent text-accent-fg' : 'text-muted hover:text-fg'
            }`}
          >
            {m.label}
          </button>
        ))}
      </div>
      <p className="mt-3 text-sm text-muted">{MODES.find((m) => m.id === mode)!.blurb}</p>

      <div className="mt-8 grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
        {/* Inputs */}
        <div className="flex min-w-0 flex-col gap-6 lg:sticky lg:top-20 lg:self-start">
          <Panel
            eyebrow="Sample inputs"
            title="Appliances"
            aside={
              <button type="button" onClick={reset} className="btn-ghost h-9 px-3">
                <RotateCcw size={14} aria-hidden /> Reset sample
              </button>
            }
          >
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left">
                    <th className="label-mono pb-2 pr-2 font-medium">Appliance</th>
                    <th className="label-mono pb-2 pr-2 font-medium">Watts</th>
                    <th className="label-mono pb-2 pr-2 font-medium">Qty</th>
                    {mode === 'v2' && <th className="label-mono pb-2 pr-2 font-medium">Hours</th>}
                    <th className="sr-only">Remove</th>
                  </tr>
                </thead>
                <tbody>
                  {input.items.map((item) => (
                    <tr key={item.id}>
                      <td className="py-1 pr-2">
                        <input
                          aria-label="Appliance name"
                          className="control min-w-[7rem] font-sans"
                          value={item.name}
                          onChange={(e) => setItem(item.id, { name: e.target.value })}
                        />
                      </td>
                      <td className="py-1 pr-2">
                        <NumInput
                          label={`${item.name} watts`}
                          value={item.power_rating}
                          onChange={(v) => setItem(item.id, { power_rating: v })}
                          className="w-20"
                        />
                      </td>
                      <td className="py-1 pr-2">
                        <NumInput
                          label={`${item.name} quantity`}
                          step="1"
                          value={item.quantity}
                          onChange={(v) => setItem(item.id, { quantity: v })}
                          className="w-16"
                        />
                      </td>
                      {mode === 'v2' && (
                        <td className="py-1 pr-2">
                          <NumInput
                            label={`${item.name} hours`}
                            value={item.backup_time}
                            onChange={(v) => setItem(item.id, { backup_time: v })}
                            className="w-16"
                          />
                        </td>
                      )}
                      <td className="py-1">
                        <button
                          type="button"
                          aria-label={`Remove ${item.name}`}
                          onClick={() => removeItem(item.id)}
                          className="btn-ghost h-9 w-9 px-0"
                        >
                          <Trash2 size={15} aria-hidden />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <button type="button" onClick={addItem} className="btn-secondary mt-3 h-9 px-3">
              <Plus size={14} aria-hidden /> Add appliance
            </button>
          </Panel>

          <Panel eyebrow="Sample inputs" title="System">
            <div className="grid grid-cols-2 gap-4">
              {mode === 'v1' && (
                <label className="col-span-2 flex flex-col gap-1.5 text-sm text-muted">
                  Backup time for all appliances (h)
                  <NumInput
                    label="Backup time"
                    value={input.backup_time}
                    onChange={(v) => setInput((s) => ({ ...s, backup_time: v }))}
                  />
                </label>
              )}
              <label className="flex flex-col gap-1.5 text-sm text-muted">
                System voltage (V)
                <NumInput
                  label="System voltage"
                  step="12"
                  value={input.battery_voltage}
                  onChange={(v) => setInput((s) => ({ ...s, battery_voltage: v }))}
                />
              </label>
              <label className="flex flex-col gap-1.5 text-sm text-muted">
                Battery size (Ah)
                <NumInput
                  label="Battery capacity"
                  value={input.battery_capacity}
                  onChange={(v) => setInput((s) => ({ ...s, battery_capacity: v }))}
                />
              </label>
              <label className="col-span-2 flex flex-col gap-1.5 text-sm text-muted">
                Solar panel (W)
                <NumInput
                  label="Panel wattage"
                  value={input.panel_wattage}
                  onChange={(v) => setInput((s) => ({ ...s, panel_wattage: v }))}
                />
              </label>
            </div>
          </Panel>
        </div>

        {/* Walkthrough */}
        <div className="min-w-0">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="label-mono">
              {ok ? `Step ${showAll ? steps.length : current + 1} of ${steps.length}` : 'Walkthrough'}
            </p>
            <label className="flex items-center gap-2 text-sm text-muted">
              <input
                type="checkbox"
                checked={showAll}
                onChange={(e) => setShowAll(e.target.checked)}
                className="h-4 w-4 accent-[rgb(var(--accent))]"
              />
              Show all steps
            </label>
          </div>

          {!ok ? (
            <div className="panel mt-4 p-5 text-sm text-muted">
              Enter at least one appliance with watts, quantity and hours, plus a voltage, battery
              size and panel wattage above zero.
            </div>
          ) : (
            <>
              <ol className="mt-4 flex flex-col gap-3">
                <AnimatePresence initial={false}>
                  {visible.map((step, i) => (
                    <motion.li
                      key={`${mode}-${step.id}`}
                      initial={reduce ? false : { opacity: 0, y: 12 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={reduce ? undefined : { opacity: 0, y: -6 }}
                      transition={{ duration: 0.3 }}
                    >
                      <StepCard
                        step={step}
                        index={i}
                        active={!showAll && i === current}
                        differs={step.id === 'energy'}
                      />
                    </motion.li>
                  ))}
                </AnimatePresence>
              </ol>

              {!showAll && (
                <div className="mt-5 flex flex-wrap gap-3">
                  <button
                    type="button"
                    className="btn-secondary"
                    disabled={current === 0}
                    onClick={() => setCurrent((c) => Math.max(0, c - 1))}
                  >
                    <ArrowLeft size={16} aria-hidden /> Previous
                  </button>
                  {current < last ? (
                    <button
                      type="button"
                      className="btn-accent"
                      onClick={() => setCurrent((c) => Math.min(last, c + 1))}
                    >
                      Next step <ArrowRight size={16} aria-hidden />
                    </button>
                  ) : (
                    <button type="button" className="btn-secondary" onClick={() => setCurrent(0)}>
                      <RotateCcw size={16} aria-hidden /> Start over
                    </button>
                  )}
                </div>
              )}

              {result && (showAll || current === last) && (
                <SummaryCard mode={mode} input={input} summary={result.summary} />
              )}
            </>
          )}
        </div>
      </div>
    </div>
  )
}

function StepCard({
  step,
  index,
  active,
  differs,
}: {
  step: Step
  index: number
  active: boolean
  differs: boolean
}) {
  return (
    <div
      className={`rounded-2xl border bg-surface p-5 transition-colors ${
        active ? 'border-accent shadow-[0_0_0_4px_rgb(var(--accent)/0.15)]' : 'border-line'
      }`}
    >
      <div className="flex items-start justify-between gap-4">
        <div className="flex items-center gap-3">
          <span className="num flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-surface2 text-xs font-semibold text-accent-ink">
            {index + 1}
          </span>
          <h3 className="text-[15px] font-semibold tracking-tight text-fg">{step.title}</h3>
          {differs && (
            <span className="rounded-full bg-accent/20 px-2 py-0.5 font-mono text-[10px] uppercase tracking-wider text-accent-ink">
              v1 ≠ v2
            </span>
          )}
        </div>
        <span className="num shrink-0 text-lg font-semibold text-fg">{step.result}</span>
      </div>
      <p className="mt-3 text-sm leading-relaxed text-muted">{step.explanation}</p>
      <div className="mt-3 rounded-lg bg-surface2/70 px-3 py-2.5 font-mono text-[13px] leading-relaxed">
        <div className="text-subtle">{step.formula}</div>
        {step.detail?.map((d) => (
          <div key={d} className="text-muted">
            {d}
          </div>
        ))}
        <div className="break-words text-fg">
          {step.substituted} = <span className="font-semibold text-accent-ink">{step.result}</span>
        </div>
      </div>
      {step.warning && (
        <p className="mt-3 flex items-start gap-2 text-sm text-danger">
          <AlertTriangle size={16} className="mt-0.5 shrink-0" aria-hidden />
          {step.warning}
        </p>
      )}
    </div>
  )
}

function SummaryCard({
  mode,
  input,
  summary,
}: {
  mode: Mode
  input: SampleInput
  summary: ReturnType<typeof buildSteps>['summary']
}) {
  const rows: [string, string][] = [
    ['Inverter', `${num(summary.inverterKva)} kVA`],
    [
      'Batteries',
      `${summary.numberOfBatteries} × ${num(input.battery_capacity)} Ah (${summary.batteriesInSeries} in series × ${summary.parallelStrings} strings)`,
    ],
    ['Solar panels', `${summary.numberOfPanels} × ${num(input.panel_wattage)} W`],
    ['Charge controller', `${num(summary.controllerCurrentA)} A`],
    ['Daily energy', `${num(summary.energyWh)} Wh`],
  ]
  return (
    <div className="mt-6 rounded-2xl border border-accent/60 bg-surface p-5">
      <p className="label-mono">Result · {mode === 'v1' ? 'Standard sizing' : 'Custom sizing'}</p>
      <dl className="mt-3">
        {rows.map(([k, v]) => (
          <div key={k} className="row-hairline">
            <dt className="text-sm text-muted">{k}</dt>
            <dd className="num text-right text-sm font-semibold text-fg">{v}</dd>
          </div>
        ))}
      </dl>
      <Link to={`/${mode}`} className="btn-primary mt-5">
        Run this in the calculator <ArrowRight size={16} aria-hidden />
      </Link>
    </div>
  )
}
