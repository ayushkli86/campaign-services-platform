import { useEffect, useState } from "react";
import { motion, useReducedMotion } from "motion/react";
import { attachmentPreviewUrl } from "../lib/api";
import type { Attachment } from "../lib/types";

/** Images are fetched through a signed, user-bound URL; nothing is publicly served. */
export function AttachmentPreview({ attachment }: { attachment: Attachment }) {
  const [url, setUrl] = useState<string | null>(null);
  const reduceMotion = useReducedMotion();
  const isImage = attachment.content_type.startsWith("image/") || /\.(png|jpe?g|webp|gif)$/i.test(attachment.original_name);

  useEffect(() => {
    if (!isImage) return;
    let active = true;
    let revoke = () => {};
    attachmentPreviewUrl(attachment.id)
      .then((result) => {
        if (active) {
          setUrl(result.url);
          revoke = result.revoke;
        } else {
          result.revoke();
        }
      })
      .catch(() => {});
    return () => {
      active = false;
      revoke();
    };
  }, [attachment.id, attachment.content_type, attachment.original_name, isImage]);

  if (!isImage) return <span className="text-xs text-muted">—</span>;
  if (!url) return <span className="text-xs text-muted">Loading…</span>;
  return <motion.img initial={reduceMotion ? false : { y: 4 }} animate={{ y: 0 }} transition={{ duration: reduceMotion ? 0 : 0.18 }} src={url} alt={attachment.original_name} className="h-12 w-12 rounded border border-line object-cover" />;
}
