import { useState, type ReactNode } from 'react';
import { Bar, BarChart, CartesianGrid, LabelList, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Table2, BarChart3 } from 'lucide-react';

// Validated categorical pair (CVD-safe); gold is below 3:1 so charts carry legend + labels + table view.
export const SERIES = { primary: '#16693F', secondary: '#B8901A' };
const GRID = '#E3E6E8';
const AXIS = '#5B636B';

export function ChartCard({ title, subtitle, children, table }: { title: string; subtitle?: string; children: ReactNode; table: { columns: string[]; rows: (string | number)[][] } }) {
  const [asTable, setAsTable] = useState(false);
  return (
    <section className="card p-5">
      <div className="mb-4 flex items-start justify-between gap-3">
        <div>
          <h2 className="font-sans text-base font-semibold text-charcoal-900">{title}</h2>
          {subtitle && <p className="text-xs text-charcoal-500">{subtitle}</p>}
        </div>
        <button className="btn-ghost btn-sm" onClick={() => setAsTable(!asTable)} aria-pressed={asTable} title={asTable ? 'Show chart' : 'Show as table'}>
          {asTable ? <BarChart3 className="size-4" /> : <Table2 className="size-4" />}
          <span className="sr-only sm:not-sr-only">{asTable ? 'Chart' : 'Table'}</span>
        </button>
      </div>
      {asTable ? (
        <div className="max-h-72 overflow-auto">
          <table className="w-full text-sm">
            <thead><tr className="border-b border-charcoal-200 text-left text-xs uppercase text-charcoal-500">{table.columns.map((c) => <th key={c} className="py-2 pr-3 font-medium">{c}</th>)}</tr></thead>
            <tbody>{table.rows.map((r, i) => <tr key={i} className="border-b border-charcoal-100">{r.map((v, j) => <td key={j} className={`py-1.5 pr-3 ${j > 0 ? 'tabular-nums' : ''}`}>{v}</td>)}</tr>)}</tbody>
          </table>
        </div>
      ) : (
        children
      )}
    </section>
  );
}

function TooltipBox({ active, payload, label, labelFmt }: any) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-lg border border-charcoal-200 bg-white px-3 py-2 text-xs shadow-lg">
      <p className="mb-1 font-semibold text-charcoal-900">{labelFmt ? labelFmt(label) : label}</p>
      {payload.map((p: any) => (
        <p key={p.dataKey} className="flex items-center gap-2 text-charcoal-700">
          <span className="size-2.5 rounded-full" style={{ background: p.color }} />
          {p.name}: <span className="font-semibold tabular-nums text-charcoal-900">{p.value}</span>
        </p>
      ))}
    </div>
  );
}

const monthLabel = (m: string) => new Date(m + '-01').toLocaleDateString('en-GB', { month: 'short', year: '2-digit' });

/** Two-series trend: cases submitted vs resolved per month. */
export function TrendChart({ data }: { data: { month: string; submitted: number; resolved: number }[] }) {
  const last = data.length - 1;
  const endLabel = (name: string, color: string) => (props: any) =>
    props.index === last ? (
      <text x={props.x + 8} y={props.y + 4} fontSize={11} fill={AXIS} fontWeight={600}>
        <tspan fill={color}>●</tspan> {name} {props.value}
      </text>
    ) : null;
  return (
    <ChartCard
      title="Case trend"
      subtitle="Cases submitted and resolved per month, last 12 months"
      table={{ columns: ['Month', 'Submitted', 'Resolved'], rows: data.map((d) => [monthLabel(d.month), d.submitted, d.resolved]) }}
    >
      <div className="mb-2 flex gap-4 text-xs text-charcoal-600" aria-hidden>
        <span className="flex items-center gap-1.5"><span className="h-0.5 w-4 rounded" style={{ background: SERIES.primary }} /> Submitted</span>
        <span className="flex items-center gap-1.5"><span className="h-0.5 w-4 rounded" style={{ background: SERIES.secondary }} /> Resolved</span>
      </div>
      <div className="h-64">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={data} margin={{ top: 8, right: 96, bottom: 0, left: -20 }}>
            <CartesianGrid stroke={GRID} vertical={false} />
            <XAxis dataKey="month" tickFormatter={monthLabel} tick={{ fontSize: 11, fill: AXIS }} axisLine={{ stroke: GRID }} tickLine={false} interval="preserveStartEnd" minTickGap={16} />
            <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: AXIS }} axisLine={false} tickLine={false} />
            <Tooltip content={<TooltipBox labelFmt={monthLabel} />} cursor={{ stroke: AXIS, strokeWidth: 1 }} />
            <Line type="linear" dataKey="submitted" name="Submitted" stroke={SERIES.primary} strokeWidth={2} dot={false} activeDot={{ r: 5, stroke: '#fff', strokeWidth: 2 }}>
              <LabelList dataKey="submitted" content={endLabel('Submitted', SERIES.primary)} />
            </Line>
            <Line type="linear" dataKey="resolved" name="Resolved" stroke={SERIES.secondary} strokeWidth={2} dot={false} activeDot={{ r: 5, stroke: '#fff', strokeWidth: 2 }}>
              <LabelList dataKey="resolved" content={(p: any) => endLabel('Resolved', SERIES.secondary)({ ...p, y: p.y + 14 })} />
            </Line>
          </LineChart>
        </ResponsiveContainer>
      </div>
    </ChartCard>
  );
}

/** Single-series horizontal bars (magnitude by category). */
export function HBarChart({ title, subtitle, data, valueName = 'Count' }: { title: string; subtitle?: string; data: { label: string; value: number }[]; valueName?: string }) {
  const sorted = [...data].sort((a, b) => b.value - a.value);
  const height = Math.max(120, sorted.length * 34 + 20);
  return (
    <ChartCard title={title} subtitle={subtitle} table={{ columns: ['Category', valueName], rows: sorted.map((d) => [d.label, d.value]) }}>
      {sorted.length === 0 ? (
        <p className="py-10 text-center text-sm text-charcoal-500">No data yet.</p>
      ) : (
        <div style={{ height }}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={sorted} layout="vertical" margin={{ top: 0, right: 32, bottom: 0, left: 0 }} barCategoryGap={8}>
              <CartesianGrid stroke={GRID} horizontal={false} />
              <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11, fill: AXIS }} axisLine={false} tickLine={false} />
              <YAxis type="category" dataKey="label" width={118} tick={{ fontSize: 12, fill: '#343A40' }} axisLine={{ stroke: GRID }} tickLine={false} />
              <Tooltip content={<TooltipBox />} cursor={{ fill: '#F5F6F7' }} />
              <Bar dataKey="value" name={valueName} fill={SERIES.primary} maxBarSize={24} radius={[0, 4, 4, 0]}>
                <LabelList dataKey="value" position="right" fontSize={11} fill={AXIS} />
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
    </ChartCard>
  );
}
