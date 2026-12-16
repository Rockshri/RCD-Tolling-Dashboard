import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { onUnauthorised, type Me } from './api';
import {
  api,
  useGetMeQuery,
  useLoginMutation,
  useLogoutMutation,
} from '../store/api';
import { useAppDispatch } from '../store';

// Public context shape unchanged — all existing `useAuth()` call sites keep
// working. Internals now route through RTK Query, which gives us a shared
// /auth/me cache and automatic refetch after login/logout/password-change.

type AuthCtx = {
  me: Me | null;
  loading: boolean;
  login: (username: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  refresh: () => Promise<void>;
};

const Ctx = createContext<AuthCtx | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const dispatch = useAppDispatch();
  // The /auth/me probe runs on mount and anytime the Me tag is invalidated
  // (after login, logout, change-password). On 401 the baseQuery fires
  // notifyUnauthorised(); the useEffect below listens and clears `me`.
  const meQ = useGetMeQuery();
  const [loginMut] = useLoginMutation();
  const [logoutMut] = useLogoutMutation();

  // Local override: when a 401 fires mid-session we want `me` to flip to
  // null even though RTK Query's cache may still hold the last successful
  // response. Successful login/refresh resets this back to false.
  const [loggedOut, setLoggedOut] = useState(false);

  const me = loggedOut ? null : (meQ.data?.user ?? null);
  // `loading` only during the very first fetch. A subsequent `refetch`
  // uses isFetching, which does NOT flip this.
  const loading = meQ.isLoading;

  useEffect(() => {
    const off = onUnauthorised(() => setLoggedOut(true));
    return () => { off(); };
  }, []);

  // Clear the "logged out" flag the moment /auth/me succeeds again (e.g.
  // after a programmatic login). Also clears when the user genuinely was
  // not logged out — a race-safe idempotent reset.
  useEffect(() => {
    if (meQ.data?.user) setLoggedOut(false);
  }, [meQ.data?.user]);

  async function login(username: string, password: string) {
    const data = await loginMut({ username, password }).unwrap();
    setLoggedOut(false);
    // The login mutation invalidates Me; the query refetches on its own,
    // but set an optimistic cached value so the next render has `me` right
    // away without waiting for the round trip.
    dispatch(api.util.upsertQueryData('getMe', undefined, { user: data.user }));
  }

  async function logout() {
    try {
      await logoutMut().unwrap();
    } finally {
      // Always clear local caches so a half-finished logout can't leak
      // plaza data to a subsequent unauthenticated view.
      setLoggedOut(true);
      dispatch(api.util.resetApiState());
    }
  }

  async function refresh() {
    await meQ.refetch();
  }

  return (
    <Ctx.Provider value={{ me, loading, login, logout, refresh }}>{children}</Ctx.Provider>
  );
}

export function useAuth(): AuthCtx {
  const v = useContext(Ctx);
  if (!v) throw new Error('AuthProvider missing');
  return v;
}
