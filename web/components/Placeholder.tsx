/** A tab that isn't built yet. */
export default function Placeholder({ title }: { title: string }) {
  return (
    <div className="flex h-full flex-col gap-2 px-10 py-12">
      <h1 className="text-3xl font-extrabold tracking-tight">{title}</h1>
      <p className="text-muted">Coming soon</p>
    </div>
  );
}
