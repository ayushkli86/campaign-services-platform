import { QueryClient, useMutation, useQuery, useQueryClient, type QueryKey } from "@tanstack/react-query";
import { api, type QueryParams } from "./api";

export const LIVE_REFRESH_MS = 15_000;

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: { staleTime: 15_000, retry: 1, refetchOnWindowFocus: false },
    mutations: { retry: 0 },
  },
});

export function useApiQuery<T>(
  key: QueryKey,
  path: string | null,
  params?: QueryParams,
  enabled = true,
  live = false,
) {
  return useQuery<T, Error>({
    queryKey: [...key, path, params],
    queryFn: () => api.get<T>(path as string, params),
    enabled: Boolean(path) && enabled,
    refetchInterval: live ? LIVE_REFRESH_MS : false,
  });
}

type MutationOptions<TResult, TVariables> = {
  invalidate?: QueryKey[];
  onSuccess?: (result: TResult, variables: TVariables) => void;
  onError?: (error: Error, variables: TVariables) => void;
};

export function useApiMutation<TResult, TVariables>(
  mutationFn: (variables: TVariables) => Promise<TResult>,
  options: MutationOptions<TResult, TVariables> = {},
) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn,
    onSuccess: (result, variables) => {
      options.invalidate?.forEach((key) => void qc.invalidateQueries({ queryKey: key }));
      options.onSuccess?.(result, variables);
    },
    onError: (error, variables) => {
      options.onError?.(error, variables);
    },
  });
}
