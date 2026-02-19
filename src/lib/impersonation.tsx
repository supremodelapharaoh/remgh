import { createContext, useContext, useState, useCallback, ReactNode } from "react";

interface ImpersonationState {
  active: boolean;
  targetUserId: string | null;
  targetEmail: string | null;
  expiresAt: string | null;
  adminSessionBackup: string | null;
}

interface ImpersonationContextType extends ImpersonationState {
  startImpersonation: (data: { userId: string; email: string; expiresAt: string; adminSession: string }) => void;
  endImpersonation: () => void;
}

const ImpersonationContext = createContext<ImpersonationContextType>({
  active: false,
  targetUserId: null,
  targetEmail: null,
  expiresAt: null,
  adminSessionBackup: null,
  startImpersonation: () => {},
  endImpersonation: () => {},
});

const IMPERSONATION_KEY = "impersonation_state";

function loadState(): ImpersonationState {
  try {
    const raw = localStorage.getItem(IMPERSONATION_KEY);
    if (!raw) return { active: false, targetUserId: null, targetEmail: null, expiresAt: null, adminSessionBackup: null };
    const parsed = JSON.parse(raw);
    // Check expiry
    if (parsed.expiresAt && new Date(parsed.expiresAt) < new Date()) {
      localStorage.removeItem(IMPERSONATION_KEY);
      return { active: false, targetUserId: null, targetEmail: null, expiresAt: null, adminSessionBackup: null };
    }
    return parsed;
  } catch {
    return { active: false, targetUserId: null, targetEmail: null, expiresAt: null, adminSessionBackup: null };
  }
}

export function ImpersonationProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<ImpersonationState>(loadState);

  const startImpersonation = useCallback((data: { userId: string; email: string; expiresAt: string; adminSession: string }) => {
    const newState: ImpersonationState = {
      active: true,
      targetUserId: data.userId,
      targetEmail: data.email,
      expiresAt: data.expiresAt,
      adminSessionBackup: data.adminSession,
    };
    localStorage.setItem(IMPERSONATION_KEY, JSON.stringify(newState));
    setState(newState);
  }, []);

  const endImpersonation = useCallback(() => {
    localStorage.removeItem(IMPERSONATION_KEY);
    setState({ active: false, targetUserId: null, targetEmail: null, expiresAt: null, adminSessionBackup: null });
  }, []);

  return (
    <ImpersonationContext.Provider value={{ ...state, startImpersonation, endImpersonation }}>
      {children}
    </ImpersonationContext.Provider>
  );
}

export const useImpersonation = () => useContext(ImpersonationContext);
