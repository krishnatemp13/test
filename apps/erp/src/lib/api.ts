import { API_URL } from "../env";

export interface ApiFailure {
  code: string;
  message: string;
  field?: string;
  requestId?: string;
}

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly data: ApiFailure,
  ) {
    super(data.message);
  }
}

export async function api<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  if (init.body && !(init.body instanceof FormData) && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }
  const res = await fetch(`${API_URL}${path}`, {
    ...init,
    credentials: "include",
    headers,
  });

  const body = (await res.json().catch(() => null)) as unknown;

  if (!res.ok) {
    const fail = (body ?? {}) as ApiFailure;
    throw new ApiError(res.status, {
      code: fail.code ?? "REQUEST_FAILED",
      message: fail.message ?? "The request could not be completed.",
      requestId: fail.requestId,
    });
  }

  return body as T;
}
