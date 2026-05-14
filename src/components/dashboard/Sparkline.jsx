export default function Sparkline({ data = [], color = '#3b82f6', height = 32 }) {
  const values = data.length === 7 ? data : Array(7).fill(0);
  const max = Math.max(...values);
  const min = Math.min(...values);
  const range = max - min || 1;

  const w = 100;
  const h = height;
  const pad = 2;

  const points = values.map((v, i) => {
    const x = pad + (i / (values.length - 1)) * (w - pad * 2);
    const y = h - pad - ((v - min) / range) * (h - pad * 2);
    return [x, y];
  });

  const polyline = points.map((p) => p.join(',')).join(' ');
  const area = `M${points[0][0]},${h - pad} ` +
    points.map((p) => `L${p[0]},${p[1]}`).join(' ') +
    ` L${points[points.length - 1][0]},${h - pad} Z`;

  const isFlat = max === 0;

  return (
    <svg
      viewBox={`0 0 ${w} ${h}`}
      preserveAspectRatio="none"
      className="w-full"
      style={{ height }}
      aria-hidden="true"
    >
      {!isFlat && (
        <path d={area} fill={color} fillOpacity={0.12} />
      )}
      <polyline
        points={polyline}
        fill="none"
        stroke={isFlat ? '#d1d5db' : color}
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
