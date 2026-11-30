import type { ReactNode } from "react";
import type { UseQueryResult } from "@tanstack/react-query";
import { ErrorState, LoadingState } from "./ui";

export function QueryPanel<T>({
  query,
  children,
  empty,
  loadingMessage,
}: {
  query: UseQueryResult<T, Error>;
  children: (data: T) => ReactNode;
  empty?: ReactNode;
  loadingMessage?: string;
}) {
  if (query.isPending) return <LoadingState message={loadingMessage} />;
  if (query.isError) return <ErrorState error={query.error} onRetry={() => void query.refetch()} />;
  const data = query.data as T;
  if (empty && Array.isArray(data) && data.length === 0) return <>{empty}</>;
  return <>{children(data)}</>;
}
