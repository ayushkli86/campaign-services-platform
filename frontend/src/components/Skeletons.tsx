/** Shape-matched loading placeholders for public pages. */
import { motion, useReducedMotion } from "motion/react";

function Bar({ className = "" }: { className?: string }) {
  return <div className={`cs-skeleton rounded-md ${className}`} />;
}

function CardSkeleton() {
  return (
    <div className="overflow-hidden rounded-[20px] border border-line bg-white">
      <div className="cs-skeleton aspect-[16/9] rounded-none" />
      <div className="space-y-3 p-6">
        <div className="flex items-center gap-3">
          <div className="cs-skeleton h-12 w-12 shrink-0 rounded-2xl" />
          <Bar className="h-4 w-2/3" />
        </div>
        <Bar className="h-3 w-full" />
        <Bar className="h-3 w-5/6" />
        <Bar className="mt-4 h-3 w-1/3" />
      </div>
    </div>
  );
}

export function CardsSkeleton({ count = 3 }: { count?: number }) {
  const reduceMotion = useReducedMotion();
  return (
    <motion.div initial={reduceMotion ? false : { opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: reduceMotion ? 0 : 0.2 }} className="grid items-stretch gap-5 sm:grid-cols-2 lg:grid-cols-3 lg:gap-6" aria-hidden="true">
      {Array.from({ length: count }, (_, index) => <motion.div key={index} initial={reduceMotion ? false : { opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: reduceMotion ? 0 : 0.2, delay: reduceMotion ? 0 : index * 0.05 }}><CardSkeleton /></motion.div>)}
    </motion.div>
  );
}

export function ListSkeleton({ count = 3 }: { count?: number }) {
  const reduceMotion = useReducedMotion();
  return (
    <motion.div initial={reduceMotion ? false : { opacity: 0 }} animate={{ opacity: 1 }} className="mx-auto max-w-3xl space-y-6" aria-hidden="true">
      {Array.from({ length: count }, (_, index) => (
        <div key={index} className="space-y-3 rounded-[20px] border border-line bg-white p-6 sm:p-8">
          <Bar className="h-3 w-28" />
          <Bar className="h-6 w-3/4" />
          <Bar className="h-3 w-full" />
          <Bar className="h-3 w-5/6" />
        </div>
      ))}
    </motion.div>
  );
}

export function PageSkeleton() {
  const reduceMotion = useReducedMotion();
  return (
    <motion.div initial={reduceMotion ? false : { opacity: 0 }} animate={{ opacity: 1 }} aria-hidden="true">
      <div className="bg-[#0d2924]">
        <div className="cs-container space-y-5 py-20 sm:py-24">
          <div className="cs-skeleton-dark h-3 w-32 rounded-md" />
          <div className="cs-skeleton-dark h-14 w-full max-w-xl rounded-xl sm:h-20" />
          <div className="cs-skeleton-dark h-4 w-full max-w-md rounded-md" />
          <div className="cs-skeleton-dark h-12 w-44 rounded-xl" />
        </div>
      </div>
      <div className="cs-container py-20">
        <CardsSkeleton />
      </div>
    </motion.div>
  );
}

export function FormSkeleton() {
  const reduceMotion = useReducedMotion();
  return (
    <motion.div initial={reduceMotion ? false : { opacity: 0 }} animate={{ opacity: 1 }} className="space-y-4" aria-hidden="true">
      <Bar className="h-4 w-1/3" />
      <Bar className="h-11 w-full" />
      <Bar className="h-11 w-full" />
    </motion.div>
  );
}
