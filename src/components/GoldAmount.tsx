export default function GoldAmount({ amount, prefix = '' }: { amount: number; prefix?: string }) {
  return <span className="inline-flex items-center gap-1 align-middle" aria-label={`${prefix}${amount.toLocaleString()}골드`}>
    <img src={`${import.meta.env.BASE_URL}assets/particle/money.png`} alt="" className="inline-block h-4 w-4 object-contain" draggable={false} />
    <span aria-hidden="true">{prefix}{amount.toLocaleString()}</span>
  </span>
}
