import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';

export type Account = {
  id: string;
  name: string;
  username: string;
  email: string;
  photoURL: string | null;
};

export const MOCK_ACCOUNTS: Account[] = [
  {
    id: 'google-1',
    name: 'Vendy Pratama',
    username: 'vendy1666',
    email: 'vendy1666@gmail.com',
    photoURL: 'https://picsum.photos/seed/vensic-avatar-1/192',
  },
  {
    id: 'google-2',
    name: 'Sari Lestari',
    username: 'sarilestari',
    email: 'sarilestari@gmail.com',
    photoURL: 'https://picsum.photos/seed/vensic-avatar-2/192',
  },
  {
    id: 'google-3',
    name: 'Budi Santoso',
    username: 'budisantoso',
    email: 'budisantoso@gmail.com',
    photoURL: null,
  },
];

const KEY = 'vensic.activeAccount.v1';

type Ctx = {
  active: Account | null;
  accounts: Account[];
  setAccount: (id: string | null) => void;
  logout: () => void;
};

const AccountContext = createContext<Ctx | null>(null);

export function AccountProvider({ children }: { children: React.ReactNode }) {
  const [active, setActive] = useState<Account | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    AsyncStorage.getItem(KEY)
      .then((raw) => {
        if (raw) {
          const found = MOCK_ACCOUNTS.find((a) => a.id === raw);
          if (found) setActive(found);
        }
        setReady(true);
      })
      .catch(() => setReady(true));
  }, []);

  const setAccount = useCallback((id: string | null) => {
    const found = id ? MOCK_ACCOUNTS.find((a) => a.id === id) ?? null : null;
    setActive(found);
    if (found) AsyncStorage.setItem(KEY, found.id).catch(() => {});
    else AsyncStorage.removeItem(KEY).catch(() => {});
  }, []);

  const logout = useCallback(() => {
    setActive(null);
    AsyncStorage.removeItem(KEY).catch(() => {});
  }, []);

  if (!ready) return null;

  return (
    <AccountContext.Provider value={{ active, accounts: MOCK_ACCOUNTS, setAccount, logout }}>
      {children}
    </AccountContext.Provider>
  );
}

export function useAccount() {
  const ctx = useContext(AccountContext);
  if (!ctx) throw new Error('useAccount must be used within AccountProvider');
  return ctx;
}
