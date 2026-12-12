import { z } from "zod";

export const AdminLoginBody = z
  .object({
    email: z.string().trim().email().max(254),
    password: z.string().min(1).max(256),
  })
  .strict();
export type AdminLoginBody = z.infer<typeof AdminLoginBody>;

export type AdminLoginResult =
  | { status: "ok" }
  | { status: "totp_setup_required" }
  | { status: "totp_required"; challengeToken: string };

export const AdminVerify2faBody = z
  .object({
    challengeToken: z.string().min(32).max(512),
    code: z.string().regex(/^\d{6}$/),
  })
  .strict();
export type AdminVerify2faBody = z.infer<typeof AdminVerify2faBody>;

export const AdminConfirm2faBody = z
  .object({
    code: z.string().regex(/^\d{6}$/),
  })
  .strict();
export type AdminConfirm2faBody = z.infer<typeof AdminConfirm2faBody>;
