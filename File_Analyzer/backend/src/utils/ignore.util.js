import path from "path";

const IGNORE_DIRS = new Set([
  "node_modules", ".git", ".svn", "dist", "build", ".cache", ".next",
  "__pycache__", "vendor", "target", ".vs", ".idea", ".vscode",
  ".archived_storage", ".trash", "temp", "tmp",".npm",".yarn",".hg",".db",".sys",".log"
]);

export const shouldIgnorePath = (p) => {
  const parts = p.split(path.sep);
  return parts.some(part => IGNORE_DIRS.has(part));
}; 