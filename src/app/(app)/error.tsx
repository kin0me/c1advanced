'use client';
import { useEffect } from 'react';
export default function ErrorPage({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => { console.error(error); }, [error]);
  return <div role="alert" className="card mx-auto mt-10 max-w-lg space-y-3"><h1>This page did not load</h1><p>The answers you have already given are saved. Check your connection, then try again.</p><button type="button" className="btn btn-main" onClick={() => retry()}>Try again</button></div>;
}
