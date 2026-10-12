export default function Loading() {
  return (
    <div role="status" aria-label="Đang tải…" className="flex flex-col gap-6">
      <div className="h-36 rounded-2xl bg-surface-low" />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }, (_, i) => (
          <div key={i} className="h-44 rounded-xl border border-line bg-card" />
        ))}
      </div>
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_340px]">
        <div className="h-96 rounded-xl border border-line bg-card" />
        <div className="h-96 rounded-xl border border-line bg-card" />
      </div>
    </div>
  )
}
