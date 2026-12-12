import { useEffect, useState, type FormEvent } from "react";
import { QRCodeSVG } from "qrcode.react";
import { useNavigate } from "react-router-dom";
import { api, ApiError } from "../lib/api";
import { Field } from "../components/Field";
import { Button } from "../components/Button";
import { useAuth } from "../auth/AuthContext";

interface Setup {
  secret: string;
  otpauthUrl: string;
}

export function SetupTotpPage() {
  const navigate = useNavigate();
  const { refresh } = useAuth();
  const [setup, setSetup] = useState<Setup | null>(null);
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  useEffect(() => {
    api<Setup>("/admin/auth/totp/setup", { method: "POST" })
      .then(setSetup)
      .catch(() => navigate("/login", { replace: true }));
  }, [navigate]);

  async function confirm(event: FormEvent) {
    event.preventDefault();
    if (pending) return;
    setPending(true);
    setError("");
    try {
      await api("/admin/auth/totp/confirm", {
        method: "POST",
        body: JSON.stringify({ code }),
      });
      await refresh();
      navigate("/", { replace: true });
    } catch (caught) {
      setError(
        caught instanceof ApiError ? caught.data.message : "Could not confirm the code.",
      );
    } finally {
      setPending(false);
    }
  }

  if (setup === null) {
    return <main className="p-8">Preparing two-factor setup</main>;
  }

  return (
    <main className="grid min-h-screen place-items-center bg-brand-cream p-4">
      <section className="w-full max-w-lg rounded-lg border border-brand-sand bg-white p-8">
        <h1 className="font-display text-3xl font-semibold text-ink-800">
          Set up two-factor authentication
        </h1>
        <ol className="mt-4 list-decimal space-y-2 pl-5 text-sm text-ink-700">
          <li>Open your authenticator app.</li>
          <li>Scan this QR code, or type the key below.</li>
          <li>Enter the current six digit code.</li>
        </ol>
        <div className="my-6 flex justify-center rounded-md bg-brand-cream p-5">
          <QRCodeSVG value={setup.otpauthUrl} size={190} />
        </div>
        <p className="break-all rounded-sm bg-ink-100 p-3 font-mono text-xs">
          {setup.secret}
        </p>
        <form className="mt-5 space-y-4" onSubmit={confirm}>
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
            {pending ? "Confirming" : "Confirm and continue"}
          </Button>
        </form>
      </section>
    </main>
  );
}
