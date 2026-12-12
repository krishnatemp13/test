import type {
  CustomerPage,
  CustomerProfileResponse,
  CustomerSearchBody,
  CustomerSummaryResponse,
} from "@shopbns/types";
import type { QueryClient } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { api, ApiError } from "../../lib/api";

export const customerQueries = ["customer-master"] as const;
export const applicationQueries = ["wholesale-admin", "applications"] as const;
export const profileKey = (id: string) => [...customerQueries, "profile", id] as const;
export const noteKey = (id: string) => [...customerQueries, "notes", id] as const;
export const applicationKey = (id: string) =>
  [...applicationQueries, "detail", id] as const;
export const customerPath = (id: string) => `/admin/customers/${encodeURIComponent(id)}`;
export const applicationPath = (id: string) =>
  `/admin/wholesale/applications/${encodeURIComponent(id)}`;
export const customerLink = (id: string) =>
  `/customers?customer=${encodeURIComponent(id)}`;
export const applicationLink = (id: string) =>
  `/wholesale?application=${encodeURIComponent(id)}`;

// Keep contact details and internal notes out of the shared cache after leaving the page.
export const privateQuery = { gcTime: 0, staleTime: 0, retry: false } as const;

export function post<T>(url: string, input: object, signal?: AbortSignal) {
  return api<T>(url, { method: "POST", body: JSON.stringify(input), signal });
}

export function listCustomers(
  input: Omit<CustomerSearchBody, "q"> & { q?: string },
  signal: AbortSignal,
) {
  if (input.q)
    return post<CustomerPage<CustomerSummaryResponse>>(
      "/admin/customers/search",
      input,
      signal,
    );
  const query = new URLSearchParams({ page: String(input.page ?? 1) });
  if (input.status) query.set("status", input.status);
  if (input.wholesaleStatus) query.set("wholesaleStatus", input.wholesaleStatus);
  return api<CustomerPage<CustomerSummaryResponse>>(`/admin/customers?${query}`, {
    signal,
  });
}

export function refreshCustomerState(queryClient: QueryClient) {
  void queryClient.invalidateQueries({ queryKey: customerQueries });
  void queryClient.invalidateQueries({ queryKey: applicationQueries });
}

export async function updateProfile(
  queryClient: QueryClient,
  id: string,
  profile: CustomerProfileResponse,
) {
  // Do not let an already-started read replace the newer mutation response.
  await queryClient.cancelQueries({ queryKey: profileKey(id), exact: true });
  if (queryClient.getQueryState(profileKey(id)))
    queryClient.setQueryData(profileKey(id), profile);
  refreshCustomerState(queryClient);
}

export function requestMessage(error: unknown) {
  return error instanceof ApiError
    ? error.message
    : "The request failed. Check the connection and try again.";
}

export function isConflict(error: unknown) {
  return error instanceof ApiError && error.status === 409;
}

export function useSingleSubmit() {
  const locked = useRef(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function run(work: () => Promise<void>) {
    if (locked.current) return;
    locked.current = true;
    setPending(true);
    setError(null);
    try {
      await work();
    } catch (error) {
      setError(requestMessage(error));
    } finally {
      locked.current = false;
      setPending(false);
    }
  }

  return { pending, error, setError, run };
}
