export function Spinner() {
  return (
    <span
      role="status"
      aria-label="載入中"
      className="inline-block size-4 animate-spin rounded-full border-2 border-rule border-t-accent"
    />
  )
}

export function PageSpinner() {
  return (
    <div className="flex min-h-[50vh] items-center justify-center">
      <Spinner />
    </div>
  )
}
