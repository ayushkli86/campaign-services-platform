import Skeleton, { SkeletonTheme } from "react-loading-skeleton";
import "react-loading-skeleton/dist/skeleton.css";

export { SkeletonTheme };

/**
 * NVIDIA-inspired client workspace loading state.
 * Uses the client's own dark/green brand treatment without NVIDIA logos/assets.
 */
export function ClientPageSkeleton() {
  return (
    <div
      className="client-loading-screen relative min-h-screen overflow-hidden bg-[#080d09] px-4 py-7 text-white sm:px-7 lg:px-10"
      role="status"
      aria-busy="true"
      aria-label="Loading client workspace"
    >
      <style>{`
        @keyframes client-load-sweep {
          0% { transform: translateX(-120%); opacity: 0; }
          15% { opacity: .8; }
          85% { opacity: .8; }
          100% { transform: translateX(220%); opacity: 0; }
        }
        @keyframes client-load-pulse {
          0%, 100% { opacity: .45; }
          50% { opacity: 1; }
        }
        .client-load-shimmer {
          position: relative;
          overflow: hidden;
          isolation: isolate;
        }
        .client-load-shimmer::after {
          content: "";
          position: absolute;
          inset: 0 auto 0 0;
          width: 42%;
          background: linear-gradient(90deg, transparent, rgba(118,185,0,.12), rgba(190,255,90,.2), transparent);
          transform: translateX(-120%);
          animation: client-load-sweep 2.2s ease-in-out infinite;
          pointer-events: none;
        }
        .client-load-grid {
          background-image: linear-gradient(rgba(118,185,0,.035) 1px, transparent 1px), linear-gradient(90deg, rgba(118,185,0,.035) 1px, transparent 1px);
          background-size: 42px 42px;
          mask-image: linear-gradient(to bottom, black, transparent 78%);
        }
        @media (prefers-reduced-motion: reduce) {
          .client-load-shimmer::after { animation: none; }
          .client-load-pulse { animation: none !important; }
        }
      `}</style>

      <div className="pointer-events-none absolute inset-0 client-load-grid" />
      <div className="pointer-events-none absolute -right-28 -top-40 h-[28rem] w-[28rem] rounded-full bg-[#76b900]/[0.08] blur-[100px]" />
      <div className="pointer-events-none absolute -bottom-48 -left-24 h-[26rem] w-[26rem] rounded-full bg-[#76b900]/[0.05] blur-[110px]" />

      <div className="relative mx-auto max-w-[1440px]">
        <div className="mb-9 flex items-center justify-between border-b border-white/[0.08] pb-5">
          <div className="flex items-center gap-3">
            <div className="grid h-10 w-10 place-items-center rounded-xl border border-[#76b900]/35 bg-[#76b900]/10">
              <span className="text-lg font-black tracking-tight text-[#9be52b]">C</span>
            </div>
            <div>
              <div className="text-sm font-semibold tracking-wide text-white">CLIENT WORKSPACE</div>
              <div className="mt-1 text-[10px] font-medium uppercase tracking-[0.22em] text-[#76b900]/80">Communication Portal</div>
            </div>
          </div>
          <div className="flex items-center gap-2 rounded-full border border-[#76b900]/20 bg-[#76b900]/[0.07] px-3 py-1.5">
            <span className="client-load-pulse h-1.5 w-1.5 rounded-full bg-[#76b900]" style={{ animation: "client-load-pulse 1.4s ease-in-out infinite" }} />
            <span className="text-[10px] font-semibold uppercase tracking-[0.18em] text-[#a6d96a]">Preparing workspace</span>
          </div>
        </div>

        <div className="mb-8 flex flex-col justify-between gap-5 md:flex-row md:items-end">
          <div className="space-y-3">
            <div className="text-[10px] font-semibold uppercase tracking-[0.24em] text-[#76b900]">Overview / Dashboard</div>
            <Skeleton width={260} height={34} borderRadius={7} />
            <Skeleton width={340} height={12} borderRadius={5} />
          </div>
          <Skeleton width={148} height={40} borderRadius={9} />
        </div>

        <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {Array.from({ length: 4 }, (_, index) => (
            <div key={index} className="client-load-shimmer rounded-2xl border border-white/[0.09] bg-[#111913]/90 p-5 shadow-[0_12px_45px_rgba(0,0,0,.18)]">
              <div className="mb-5 flex items-center justify-between">
                <Skeleton width={38} height={38} borderRadius={11} />
                <Skeleton width={48} height={17} borderRadius={999} />
              </div>
              <Skeleton width="54%" height={10} />
              <div className="mt-2"><Skeleton width="34%" height={28} /></div>
              <div className="mt-4 h-px bg-gradient-to-r from-[#76b900]/30 via-white/[0.06] to-transparent" />
            </div>
          ))}
        </div>

        <div className="grid gap-5 xl:grid-cols-[1.55fr_1fr]">
          <section className="client-load-shimmer rounded-2xl border border-white/[0.09] bg-[#111913]/90 p-5 sm:p-6">
            <div className="mb-6 flex items-center justify-between gap-4">
              <div className="space-y-2">
                <Skeleton width={150} height={16} />
                <Skeleton width={205} height={9} />
              </div>
              <Skeleton width={82} height={30} borderRadius={8} />
            </div>
            <div className="space-y-5">
              {Array.from({ length: 5 }, (_, index) => (
                <div key={index} className="flex items-center gap-3 border-t border-white/[0.06] pt-4">
                  <Skeleton width={38} height={38} borderRadius={11} />
                  <div className="min-w-0 flex-1 space-y-2">
                    <Skeleton width="38%" height={11} />
                    <Skeleton width="68%" height={9} />
                  </div>
                  <Skeleton width={66} height={21} borderRadius={999} />
                </div>
              ))}
            </div>
          </section>

          <section className="client-load-shimmer rounded-2xl border border-white/[0.09] bg-[#111913]/90 p-5 sm:p-6">
            <div className="mb-6 space-y-2">
              <Skeleton width={132} height={16} />
              <Skeleton width={190} height={9} />
            </div>
            <div className="space-y-4">
              {Array.from({ length: 4 }, (_, index) => (
                <div key={index} className="flex items-center gap-3 rounded-xl border border-white/[0.055] bg-white/[0.025] p-3">
                  <Skeleton width={32} height={32} borderRadius={9} />
                  <div className="flex-1 space-y-2">
                    <Skeleton width="52%" height={10} />
                    <Skeleton width="76%" height={8} />
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>

        <div className="mt-8 flex items-center justify-center gap-2 text-[10px] font-medium uppercase tracking-[0.2em] text-white/30">
          <span className="h-1 w-1 rounded-full bg-[#76b900]" />
          Secure client environment
        </div>
      </div>
      <span className="sr-only">Loading client workspace…</span>
    </div>
  );
}
