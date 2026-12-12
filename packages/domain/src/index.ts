import { QueryClient } from "@tanstack/react-query";

/**
 * Client-side transport shared by web-shell and every MFE.
 * The BFF shape is the only contract; no component builds its own fetch.
 */

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, message: string, code = "api_error") {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
  }
}

export async function apiGet<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(path, {
    ...init,
    headers: { accept: "application/json", ...init?.headers },
    credentials: "same-origin",
  });

  if (!response.ok) {
    let code = "api_error";
    let message = `Request failed (${response.status})`;
    try {
      const body = (await response.json()) as { error?: { code?: string; message?: string } };
      code = body.error?.code ?? code;
      message = body.error?.message ?? message;
    } catch {
      // Non-JSON error body: keep the HTTP status in the message.
    }
    throw new ApiError(response.status, message, code);
  }

  return (await response.json()) as T;
}

export function createQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 30_000,
        retry: 1,
        refetchOnWindowFocus: false,
      },
      mutations: {
        retry: 0,
      },
    },
  });
}

export const queryKeys = {
  wallet: (accountId: string) => ["wallet", accountId] as const,
  earnPreview: (propertyId: string, category: string, cents: number) =>
    ["earn-preview", propertyId, category, cents] as const,
  shows: (propertyId: string) => ["shows", propertyId] as const,
  limits: (accountId: string) => ["limits", accountId] as const,
} as const;

export {
  getNativeBridge,
  isStepUpAvailable,
  stepUp,
  type NativeBridge,
  type StepUpResult,
} from "./step-up.js";
