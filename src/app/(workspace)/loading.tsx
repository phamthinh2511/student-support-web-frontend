export default function Loading() {
  return (
    <div role="status" aria-label="Đang tải…" className="flex flex-col gap-6 md:gap-8">
      <div className="h-10 w-64 max-w-full bg-muted" />
      <div className="grid grid-cols-1 gap-6 md:gap-8 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <div className="flex flex-col gap-6 md:gap-8">
          <div className="nb-border-lg h-48 bg-muted" />
          <div className="nb-border-lg h-80 bg-muted" />
        </div>
        <div className="flex flex-col gap-6 md:gap-8">
          <div className="nb-border-lg h-40 bg-muted" />
          <div className="nb-border-lg h-64 bg-muted" />
        </div>
      </div>
    </div>
  )
}
