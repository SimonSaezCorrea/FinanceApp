import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import type { support } from "@finance/contracts";

import { useIdempotencyKey } from "../../../shared/hooks/useIdempotencyKey";
import { supportApi } from "../api/supportApi";

const KEY = ["support-messages"] as const;

export function useSupportMessages() {
  return useQuery({ queryKey: KEY, queryFn: () => supportApi.list() });
}

/** Sending (one key per attempt: a retry of the same send is never a second message) and
 * deleting. Both refresh "Mis mensajes". */
export function useSupportMutations() {
  const queryClient = useQueryClient();
  const idempotencyKey = useIdempotencyKey();
  const refresh = () => queryClient.invalidateQueries({ queryKey: KEY });

  const send = useMutation({
    mutationFn: (body: support.CreateSupportMessageRequest) =>
      supportApi.create(body, idempotencyKey.current()),
    onSuccess: () => {
      idempotencyKey.reset();
      return refresh();
    },
  });
  const remove = useMutation({
    mutationFn: (id: string) => supportApi.remove(id),
    onSuccess: refresh,
  });
  return { send, remove };
}
