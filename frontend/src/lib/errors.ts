import { ApiError } from '../api/client';

export type CodeMessages = Partial<Record<string, string>>;

export function describeError(error: unknown, byCode: CodeMessages = {}): string {
  if (!(error instanceof ApiError)) {
    return 'An unexpected error occurred.';
  }
  if (error.code && byCode[error.code]) return byCode[error.code] as string;

  if (error.isNetwork) {
    return 'Could not reach the gateway on localhost:8085. Check that the backend is running.';
  }
  switch (error.status) {
    case 400:
      return 'Check the fields and try again.';
    case 404:
      return 'The resource or gateway route could not be found.';
    case 409:
      return `Conflict (${error.code ?? 'CONFLICT'}). Refresh before continuing.`;
    case 502:
    case 503:
    case 504:
      return `The gateway could not reach the service (HTTP ${error.status}). It may still be starting.`;
    default:
      if (error.status >= 500) return `Server error (HTTP ${error.status}). Try again later.`;
      return `HTTP error ${error.status}.`;
  }
}
