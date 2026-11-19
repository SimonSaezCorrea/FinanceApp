import { useEffect, useRef } from "react";

import { useAuth } from "../../auth/hooks/useAuth";
import { type ThemeMode, useTheme } from "@finance/ui/src/theme/useTheme";
import { useProfileMutations } from "../hooks/useProfile";

/**
 * Keeps the theme preference (FR-007a) in sync with the backend, without inverting the provider
 * order (`ThemeProvider` wraps `AuthProvider`, so `ThemeProvider` itself cannot read `useAuth`).
 * Mounted once inside the authenticated layout: on load, the backend's stored theme wins over
 * whatever was in localStorage; from then on, local theme changes (from either toggle) are pushed
 * to the backend in the background.
 *
 * One effect with a ref holding the last theme known to be on the account: with two separate
 * effects, the push ran in the same commit as the adoption, still saw the device's stale mode and
 * saved it over the account's — so the theme flipped between the two on every reload.
 */
export function ThemeSync() {
  const { user } = useAuth();
  const { mode, setMode } = useTheme();
  const { updatePreferences } = useProfileMutations();
  const synced = useRef<ThemeMode | null>(null);

  useEffect(() => {
    if (!user) return;
    if (synced.current === null) {
      synced.current = user.theme;
      if (mode !== user.theme) setMode(user.theme);
      return;
    }
    if (mode !== synced.current) {
      synced.current = mode;
      updatePreferences.mutate({ theme: mode });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, mode]);

  return null;
}
