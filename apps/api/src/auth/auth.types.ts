export interface AdminSession {
  adminId: string;
  createdAt: string;
  lastSeenAt: string;
  setupOnly: boolean;
  localPasswordOnly?: true;
}
export interface TotpChallenge {
  adminId: string;
  createdAt: string;
}
declare global {
  // Express exposes its Request declaration-merging hook as a global namespace.
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      adminSession?: AdminSession;
      adminSessionId?: string;
      id?: string;
    }
  }
}
