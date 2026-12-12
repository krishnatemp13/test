import type { AdminLoginResult } from "@shopbns/types";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AuthProvider } from "../auth/AuthContext";
import { ErpLayout } from "../layouts/ErpLayout";
import { api } from "../lib/api";
import { LoginPage } from "./LoginPage";

vi.mock("../lib/api", () => ({ api: vi.fn(), ApiError: class extends Error {} }));

const cases: { result: AdminLoginResult; heading: string }[] = [
  { result: { status: "ok" }, heading: "ERP workspace" },
  { result: { status: "totp_setup_required" }, heading: "Set up two-factor" },
  {
    result: { status: "totp_required", challengeToken: "test-challenge" },
    heading: "Verify two-factor",
  },
];

afterEach(() => {
  cleanup();
  sessionStorage.clear();
  vi.resetAllMocks();
});

describe("ERP sign-in routes", () => {
  it.each(cases)(
    "opens $heading for the API sign-in result",
    async ({ result, heading }) => {
      let fullSession = false;
      vi.mocked(api).mockImplementation(async (path) => {
        if (path === "/admin/auth/login") {
          fullSession = result.status === "ok";
          return result;
        }
        if (path === "/admin/auth/me" && fullSession) {
          return {
            id: "test-admin",
            email: "owner@local.invalid",
            name: "Test Owner",
            role: "OWNER",
            totpConfirmed: false,
          };
        }
        throw new Error("No full session");
      });
      render(
        <MemoryRouter initialEntries={["/login"]}>
          <AuthProvider>
            <Routes>
              <Route path="/login" element={<LoginPage />} />
              <Route path="/setup-2fa" element={<h1>Set up two-factor</h1>} />
              <Route path="/verify-2fa" element={<h1>Verify two-factor</h1>} />
              <Route element={<ErpLayout />}>
                <Route index element={<h1>ERP workspace</h1>} />
              </Route>
            </Routes>
          </AuthProvider>
        </MemoryRouter>,
      );
      fireEvent.change(screen.getByLabelText("Password"), {
        target: { value: "test-password" },
      });
      fireEvent.click(screen.getByRole("button", { name: "Sign in" }));
      expect(await screen.findByRole("heading", { name: heading })).toBeInTheDocument();
    },
  );
});
