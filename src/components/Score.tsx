export function Score({ value, large = false }: { value: number; large?: boolean }) {
  const tone = value >= 85 ? 'good' : value >= 65 ? 'fair' : 'poor'
  return (
    <span className={`score ${tone} ${large ? 'large' : ''}`} role="img" aria-label={`Score ${value} out of 100`}>
      <svg viewBox="0 0 44 44" aria-hidden="true">
        <circle cx="22" cy="22" r="18" />
        <circle className="value" cx="22" cy="22" r="18" pathLength={100} strokeDasharray={`${value} 100`} />
      </svg>
      <b aria-hidden="true">{value}</b>
    </span>
  )
}
