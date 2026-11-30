/** Client-side checks mirror the backend limits; the server remains authoritative. */
export const MAX_UPLOAD_BYTES = 100 * 1024 * 1024;

const ALLOWED_EXTENSIONS = [
  ".png", ".jpg", ".jpeg", ".webp", ".gif",
  ".mp4", ".mov", ".webm", ".mkv",
  ".pdf", ".doc", ".docx", ".xls", ".xlsx", ".csv", ".txt", ".zip", ".psd", ".ai",
];

export type FileSelection = { valid: File[]; error: string | null };

export function validateFiles(files: File[]): FileSelection {
  const problems: string[] = [];
  const valid = files.filter((file) => {
    const allowed = ALLOWED_EXTENSIONS.some((extension) => file.name.toLowerCase().endsWith(extension));
    if (!allowed) {
      problems.push(`${file.name}: file type is not allowed`);
      return false;
    }
    if (file.size === 0) {
      problems.push(`${file.name}: file is empty`);
      return false;
    }
    if (file.size > MAX_UPLOAD_BYTES) {
      problems.push(`${file.name}: exceeds the 100 MB limit`);
      return false;
    }
    return true;
  });
  return { valid, error: problems.length ? problems.join(". ") : null };
}
