import { createContext, type ReactNode, useContext, useEffect, useState } from "react";
import { data } from "./data";

type Session = { ready: boolean; signedIn: boolean; setSignedIn: (v: boolean) => void };
const Ctx = createContext<Session>({ ready: false, signedIn: false, setSignedIn: () => {} });

export function SessionProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [signedIn, setSignedIn] = useState(false);
  useEffect(() => {
    data.hasSession().then((v) => {
      setSignedIn(v);
      setReady(true);
    }).catch(() => setReady(true));
  }, []);
  return <Ctx.Provider value={{ ready, signedIn, setSignedIn }}>{children}</Ctx.Provider>;
}

export const useSession = () => useContext(Ctx);
