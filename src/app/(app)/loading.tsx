export default function Loading() {
  return <div role="status" className="space-y-5"><span className="sr-only">Loading</span><div className="skeleton h-9 w-52" /><div className="skeleton h-28" /><div className="grid gap-5 md:grid-cols-2"><div className="skeleton h-52" /><div className="skeleton h-52" /></div></div>;
}
