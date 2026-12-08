import { useState } from "react";
import { CheckCircle2, CircleDashed } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Animated loading/success button for lightweight status actions and UI demos. */
export default function StatusButton() {
  const [status, setStatus] = useState<"loading" | "Add to cart" | "Added to cart">();
  const isEnabled = !status || status === "Add to cart";

  const changeStatus = async () => {
    if (!isEnabled) return;

    setStatus("loading");
    await wait(1500);
    setStatus("Added to cart");
    await wait(1500);
    setStatus("Add to cart");
  };

  return (
    <button
      type="button"
      onClick={changeStatus}
      disabled={!isEnabled}
      className="group/status relative h-12 min-w-40 overflow-hidden rounded-full bg-teal-600 px-6 text-sm font-semibold text-white transition-colors duration-300 hover:bg-teal-700 disabled:cursor-wait"
    >
      <AnimatePresence mode="wait" initial={false}>
        <motion.span
          key={status ?? "idle"}
          initial={{ opacity: 0, y: -15 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 15 }}
          transition={{ duration: 0.075 }}
          className="flex items-center justify-center gap-2"
        >
          {status === "Added to cart" && (
            <motion.span
              className="h-fit w-fit"
              initial={{ scale: 0 }}
              animate={{ scale: 1 }}
              transition={{ delay: 0.075, type: "spring" }}
            >
              <CheckCircle2 className="size-4 fill-white stroke-teal-600 group-hover/status:stroke-teal-700" />
            </motion.span>
          )}
          {status === "loading" ? (
            <CircleDashed className="size-4 animate-spin" />
          ) : (
            (status ?? "Add to cart")
          )}
        </motion.span>
      </AnimatePresence>
    </button>
  );
}