import { useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { api, ApiError } from "../lib/api";
import { Button } from "../components/Button";
import { Field } from "../components/Field";
import { useAuth } from "../auth/AuthContext";

export function VerifyTotpPage() {
  const navigate = useNavigate();
  const { refresh } = useAuth();
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (pending) return;

    const challengeToken = sessionStorage.getItem("bns_challenge");
    if (challengeToken === null) {
      navigate("/login", { replace: true });
      return;
    }

    setPending(true);
    setError("");
    try {
      await api("/admin/auth/verify-2fa", {
        method: "POST",
        body: JSON.stringify({ challengeToken, code }),
      });
      sessionStorage.removeItem("bns_challenge");
      await refresh();
      navigate("/", { replace: true });
    } catch (caught) {
      setError(
        caught instanceof ApiError ? caught.data.message : "Unable to verify the code.",
      );
    } finally {
      setPending(false);
    }
  }

  return (
    <main className="grid min-h-screen place-items-center bg-brand-cream p-4">
      <section className="w-full max-w-md rounded-lg border border-brand-sand bg-white p-8">
        <h1 className="font-display text-3xl font-semibold text-ink-800">
          Enter authentication code
        </h1>
        <form className="mt-6 space-y-5" onSubmit={submit}>
          <Field
            label="Six digit code"
            name="code"
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
            required
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
          />
          {error !== "" ? (
            <p role="alert" className="text-sm text-red-700">
              {error}
            </p>
          ) : null}
          <Button className="w-full" disabled={pending || code.length !== 6}>
            {pending ? "Verifying" : "Verify"}
          </Button>
        </form>
      </section>
    </main>
  );
}
