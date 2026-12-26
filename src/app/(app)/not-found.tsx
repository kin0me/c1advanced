import Link from 'next/link';
export default function NotFound() {
  return <div className="card mx-auto mt-10 max-w-lg space-y-3"><h1>Nothing here</h1><p>This page does not exist, or what it showed has been deleted.</p><Link className="btn btn-main" href="/">Back to Home</Link></div>;
}
