type Slice = { label: string; value: number; color: string };
type Point = { label: string; value: number };
type Series = { key: string; label: string; color: string; values: number[] };

function polar(cx: number, cy: number, radius: number, angle: number) {
  const radians = ((angle - 90) * Math.PI) / 180;
  return { x: cx + radius * Math.cos(radians), y: cy + radius * Math.sin(radians) };
}

function arc(cx: number, cy: number, radius: number, start: number, end: number) {
  const from = polar(cx, cy, radius, end);
  const to = polar(cx, cy, radius, start);
  const large = end - start <= 180 ? 0 : 1;
  return `M ${from.x} ${from.y} A ${radius} ${radius} 0 ${large} 0 ${to.x} ${to.y}`;
}

export function DonutChart({ slices, center, caption }: { slices: Slice[]; center: string; caption: string }) {
  const total = slices.reduce((sum, slice) => sum + slice.value, 0);
  const rings = slices
    .filter((slice) => slice.value > 0)
    .reduce<{ cursor: number; items: Array<Slice & { start: number; end: number }> }>(
      (acc, slice) => {
        const start = acc.cursor;
        const sweep = total ? (slice.value / total) * 360 : 0;
        acc.items.push({ ...slice, start, end: start + Math.max(sweep, 0.8) });
        acc.cursor += sweep;
        return acc;
      },
      { cursor: 0, items: [] },
    ).items;

  return (
    <div className="flex flex-col items-center gap-4 sm:flex-row sm:items-center">
      <svg viewBox="0 0 160 160" className="h-40 w-40 shrink-0" role="img" aria-label={caption}>
        <circle cx="80" cy="80" r="54" fill="none" stroke="#e8eef3" strokeWidth="16" />
        {rings.map((slice) =>
          slice.end - slice.start >= 359.9 ? (
            <circle key={slice.label} cx="80" cy="80" r="54" fill="none" stroke={slice.color} strokeWidth="16" />
          ) : (
            <path
              key={slice.label}
              d={arc(80, 80, 54, slice.start, slice.end)}
              fill="none"
              stroke={slice.color}
              strokeWidth="16"
              strokeLinecap="butt"
            />
          ),
        )}
        <text x="80" y="76" textAnchor="middle" className="fill-[#0b1f4d] text-[22px] font-semibold">
          {center}
        </text>
        <text x="80" y="96" textAnchor="middle" className="fill-[#5b6575] text-[10px]">
          {caption}
        </text>
      </svg>
      <ul className="w-full space-y-2 text-sm">
        {slices.map((slice) => (
          <li key={slice.label} className="flex items-center justify-between gap-3">
            <span className="flex items-center gap-2 text-muted">
              <span className="h-2.5 w-2.5 rounded-full" style={{ background: slice.color }} />
              {slice.label}
            </span>
            <span className="font-semibold text-navy">{slice.value}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function BarChart({ items, color = "#0c7c8c" }: { items: Point[]; color?: string }) {
  const max = Math.max(1, ...items.map((item) => item.value));
  return (
    <div className="flex h-48 items-end gap-3">
      {items.map((item) => (
        <div key={item.label} className="flex min-w-0 flex-1 flex-col items-center gap-2">
          <span className="text-xs font-semibold text-navy">{item.value}</span>
          <div className="flex h-32 w-full items-end rounded-2xl bg-[#f3f6f8] px-1.5 pb-1.5">
            <div
              className="w-full rounded-xl"
              style={{
                height: item.value ? `${Math.max(10, (item.value / max) * 100)}%` : "0%",
                background: color,
              }}
            />
          </div>
          <span className="w-full truncate text-center text-[11px] text-muted">{item.label}</span>
        </div>
      ))}
    </div>
  );
}

export function HBarChart({ items }: { items: { label: string; value: number; hint?: string; color?: string }[] }) {
  const max = Math.max(1, ...items.map((item) => item.value));
  return (
    <div className="space-y-3">
      {items.map((item) => (
        <div key={item.label}>
          <div className="mb-1 flex items-center justify-between gap-3 text-sm">
            <span className="truncate font-medium text-navy">{item.label}</span>
            <span className="shrink-0 text-muted">
              {item.value}
              {item.hint ? ` · ${item.hint}` : ""}
            </span>
          </div>
          <div className="h-2.5 overflow-hidden rounded-full bg-[#eef2f5]">
            <div
              className="h-full rounded-full"
              style={{ width: `${(item.value / max) * 100}%`, background: item.color || "#0c7c8c" }}
            />
          </div>
        </div>
      ))}
    </div>
  );
}

export function AreaChart({ labels, series }: { labels: string[]; series: Series[] }) {
  const width = 520;
  const height = 180;
  const padX = 18;
  const padY = 16;
  const max = Math.max(1, ...series.flatMap((item) => item.values));
  const step = labels.length > 1 ? (width - padX * 2) / (labels.length - 1) : 0;

  function points(values: number[]) {
    return values.map((value, index) => {
      const x = padX + index * step;
      const y = height - padY - (value / max) * (height - padY * 2);
      return `${x},${y}`;
    });
  }

  return (
    <div>
      <svg viewBox={`0 0 ${width} ${height}`} className="h-44 w-full" role="img" aria-label="Activité des 7 derniers jours">
        {[0.25, 0.5, 0.75, 1].map((tick) => {
          const y = height - padY - tick * (height - padY * 2);
          return <line key={tick} x1={padX} x2={width - padX} y1={y} y2={y} stroke="#e6ebef" />;
        })}
        {series.map((item) => {
          const line = points(item.values);
          const area = `${padX},${height - padY} ${line.join(" ")} ${padX + (labels.length - 1) * step},${height - padY}`;
          return (
            <g key={item.key}>
              <polygon points={area} fill={item.color} opacity="0.12" />
              <polyline points={line.join(" ")} fill="none" stroke={item.color} strokeWidth="3" strokeLinejoin="round" />
            </g>
          );
        })}
      </svg>
      <div className="mt-2 flex justify-between text-[11px] text-muted">
        {labels.map((label) => (
          <span key={label}>{label}</span>
        ))}
      </div>
      <div className="mt-3 flex flex-wrap gap-4 text-xs text-muted">
        {series.map((item) => (
          <span key={item.key} className="flex items-center gap-2">
            <span className="h-2 w-2 rounded-full" style={{ background: item.color }} />
            {item.label}
          </span>
        ))}
      </div>
    </div>
  );
}
