import { useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import type { AdminLoginResult } from "@shopbns/types";
import { Field } from "../components/Field";
import { Button } from "../components/Button";
import { api, ApiError } from "../lib/api";
import { useAuth } from "../auth/AuthContext";

export function LoginPage() {
  const navigate = useNavigate();
  const { refresh } = useAuth();
  const [email, setEmail] = useState("owner@shopbns.local");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (pending) return;
    setPending(true);
    setError("");
    try {
      const result = await api<AdminLoginResult>("/admin/auth/login", {
        method: "POST",
        body: JSON.stringify({ email, password }),
      });
      if (result.status === "ok") {
        await refresh();
        navigate("/", { replace: true });
      } else if (result.status === "totp_setup_required") {
        await refresh();
        navigate("/setup-2fa");
      } else {
        sessionStorage.setItem("bns_challenge", result.challengeToken);
        navigate("/verify-2fa");
      }
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.data.message : "Unable to sign in.");
    } finally {
      setPending(false);
    }
  }

  return (
    <main className="grid min-h-screen place-items-center bg-brand-cream p-4">
      <section className="w-full max-w-md rounded-lg border border-brand-sand bg-white p-8 shadow-sm">
        <p className="text-xs font-semibold uppercase tracking-widest text-green-600">
          Bhatia Novelty Store
        </p>
        <h1 className="mt-2 font-display text-4xl font-semibold text-ink-800">
          ERP sign in
        </h1>
        <p className="mt-2 text-sm text-ink-500">
          Sign in with your administrator account to access the ERP.
        </p>
        <form className="mt-7 space-y-5" onSubmit={submit}>
          <Field
            label="Email"
            name="email"
            type="email"
            autoComplete="username"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
          <Field
            label="Password"
            name="password"
            type="password"
            autoComplete="current-password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
          {error !== "" ? (
            <p role="alert" className="rounded-sm bg-red-50 p-3 text-sm text-red-800">
              {error}
            </p>
          ) : null}
          <Button className="w-full" type="submit" disabled={pending}>
            {pending ? "Signing in" : "Sign in"}
          </Button>
        </form>
      </section>
    </main>
  );
}
