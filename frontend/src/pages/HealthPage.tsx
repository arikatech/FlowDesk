import { useEffect, useState } from 'react';
import { fetchHealth, type HealthResponse } from '../api/health';

type HealthState = { kind: 'loading' } | { kind: 'success'; data: HealthResponse } | { kind: 'error'; message: string };

export default function HealthPage() {
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState<HealthState>({ kind: 'loading' });

  useEffect(() => {
    const controller = new AbortController();
    fetchHealth(controller.signal)
      .then(data => { if (!controller.signal.aborted) setState({ kind: 'success', data }); })
      .catch(error => {
        if (!controller.signal.aborted) setState({ kind: 'error', message: error instanceof Error ? error.message : 'Connection failed.' });
      });
    return () => controller.abort();
  }, [attempt]);

  function retry() {
    setState({ kind: 'loading' });
    setAttempt(value => value + 1);
  }

  return (
    <main className="mx-auto max-w-3xl px-6 py-16">
      <header className="mb-10 flex items-center gap-3">
        <span className="grid size-10 place-items-center rounded-xl bg-brand-600 font-bold text-white">F</span>
        <span className="text-xl font-semibold">FlowDesk</span>
      </header>
      <p className="mb-2 text-sm font-medium text-brand-700">Development · Stage 1</p>
      <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">Project foundation</h1>
      <p className="mt-3 text-slate-600">Verify the connection between the web app, API and database.</p>
      <section className="mt-8 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm" aria-live="polite">
        <h2 className="mb-4 text-lg font-semibold">System health</h2>
        <div className="space-y-3 text-sm">
          <p>Frontend: <strong className="text-emerald-700">Running</strong></p>
          {state.kind === 'loading' && <p role="status">Checking API and database…</p>}
          {state.kind === 'success' && <>
            <p>Backend: <strong className="text-emerald-700">Connected</strong></p>
            <p>PostgreSQL: <strong className="text-emerald-700">Connected</strong></p>
            <p className="text-slate-500">Database time: {state.data.databaseTime}</p>
            <p role="status" className="font-medium text-emerald-700">All systems operational</p>
          </>}
          {state.kind === 'error' && <p role="alert" className="text-red-700">{state.message} Check the API and PostgreSQL services.</p>}
        </div>
        <button type="button" onClick={retry} disabled={state.kind === 'loading'} className="mt-6 rounded-lg bg-brand-600 px-4 py-2 text-sm font-medium text-white hover:bg-brand-700 disabled:opacity-50">Run health check</button>
      </section>
      <p className="mt-6 text-xs text-slate-500">This is a development diagnostic page, not the final product dashboard.</p>
    </main>
  );
}
