import type { ReactNode } from "react";
import type { UseQueryResult } from "@tanstack/react-query";
import { ErrorState, LoadingState } from "./ui";
import { CardsSkeleton, FormSkeleton, ListSkeleton, PageSkeleton } from "./Skeletons";

const skeletons = {
  cards: CardsSkeleton,
  list: ListSkeleton,
  page: PageSkeleton,
  form: FormSkeleton,
};

export function QueryPanel<T>({
  query,
  children,
  empty,
  loadingMessage,
  skeleton,
}: {
  query: UseQueryResult<T, Error>;
  children: (data: T) => ReactNode;
  empty?: ReactNode;
  loadingMessage?: string;
  /** Show a shape-matched placeholder instead of the spinner while loading. */
  skeleton?: keyof typeof skeletons;
}) {
  if (query.isPending) {
    if (!skeleton) return <LoadingState message={loadingMessage} />;
    const Skeleton = skeletons[skeleton];
    return (
      <div role="status" aria-busy="true">
        <span className="sr-only">{loadingMessage ?? "Loading…"}</span>
        <Skeleton />
      </div>
    );
  }
  if (query.isError) return <ErrorState error={query.error} onRetry={() => void query.refetch()} />;
  const data = query.data as T;
  if (empty && Array.isArray(data) && data.length === 0) return <>{empty}</>;
  return <>{children(data)}</>;
}
