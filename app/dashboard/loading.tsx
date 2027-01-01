export default function DashboardLoading() {
  return (
    <div className="min-h-screen bg-[#080B14] text-[#F1F5F9] lg:flex">
      <aside className="hidden border-r border-[#263247]/80 bg-[#0A0F1B] p-5 lg:block lg:w-64 lg:shrink-0">
        <div className="skeleton-shimmer h-8 w-36 rounded-lg" />
        <div className="mt-7 space-y-2">
          {Array.from({ length: 7 }).map((_, i) => (
            <div key={i} className="skeleton-shimmer h-9 w-full rounded-lg" />
          ))}
        </div>
      </aside>

      <main className="min-w-0 flex-1 px-5 py-7 sm:px-8">
        <div className="mx-auto max-w-5xl space-y-6">
          <div className="flex items-center justify-between gap-4">
            <div className="space-y-2">
              <div className="skeleton-shimmer h-7 w-56 rounded-lg" />
              <div className="skeleton-shimmer h-4 w-72 rounded-md" />
            </div>
            <div className="skeleton-shimmer h-9 w-36 rounded-lg" />
          </div>

          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="surface-card space-y-3 p-5">
                <div className="skeleton-shimmer h-3.5 w-24 rounded" />
                <div className="skeleton-shimmer h-8 w-16 rounded" />
                <div className="skeleton-shimmer h-3 w-32 rounded" />
              </div>
            ))}
          </div>

          <div className="surface-card space-y-3 p-5">
            <div className="skeleton-shimmer h-5 w-48 rounded" />
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="skeleton-shimmer h-10 w-full rounded-lg" />
            ))}
          </div>
        </div>
      </main>
    </div>
  );
}
