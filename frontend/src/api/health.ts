export interface HealthResponse {
  status: 'ok';
  service: string;
  database: 'connected';
  databaseTime: string;
}

const apiBase = (import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:3000/api').replace(/\/$/, '');

export async function fetchHealth(signal?: AbortSignal): Promise<HealthResponse> {
  const response = await fetch(`${apiBase}/health?verbose=true`, { signal });
  if (!response.ok) throw new Error(`Health check failed (HTTP ${response.status}).`);
  const result: HealthResponse = await response.json();
  if (result.status !== 'ok' || result.database !== 'connected' ||
      typeof result.databaseTime !== 'string' || Number.isNaN(Date.parse(result.databaseTime))) {
    throw new Error('Unexpected API response.');
  }
  return result;
}
