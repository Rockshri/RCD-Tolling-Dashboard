import { configureStore } from '@reduxjs/toolkit';
import { setupListeners } from '@reduxjs/toolkit/query';
import { useDispatch, useSelector, type TypedUseSelectorHook } from 'react-redux';
import { api } from './api';

export const store = configureStore({
  reducer: {
    [api.reducerPath]: api.reducer,
  },
  middleware: (getDefault) => getDefault().concat(api.middleware),
  // Redux DevTools only in development. In production the extension wouldn't
  // serialise cookies anyway, but this is belt-and-braces.
  devTools: import.meta.env.DEV,
});

// Enables RTK Query's refetchOnFocus / refetchOnReconnect behaviour when
// endpoints opt in. Safe to call once at module load.
setupListeners(store.dispatch);

export type RootState = ReturnType<typeof store.getState>;
export type AppDispatch = typeof store.dispatch;

// Typed hooks to use everywhere instead of plain `useSelector` / `useDispatch`.
export const useAppDispatch: () => AppDispatch = useDispatch;
export const useAppSelector: TypedUseSelectorHook<RootState> = useSelector;
