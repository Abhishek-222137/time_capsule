import React from "react";
import {
  Calendar,
  ChevronRight,
  HardDrive,
  Globe,
  Layers,
  AlertTriangle,
  Loader2,
  Trash2, // Delete icon import kiya
} from "lucide-react";

const SessionCard = ({ session, onClick, onDelete }) => {
  const isAnalyzing =
    session.status === "analyzing" || session.status === "scanning";

  const formatSize = (bytes) => {
    if (!bytes || bytes === "0") return "0 Bytes";
    const k = 1024;
    const sizes = ["Bytes", "KB", "MB", "GB", "TB"];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + " " + sizes[i];
  };

  // Delete handler with event bubbling prevention
  const handleDelete = (e) => {
    e.stopPropagation(); // Isse card ka onClick trigger nahi hoga
    if (
      window.confirm(
        `Are you sure you want to delete session "${session.scanName}"?`,
      )
    ) {
      onDelete(session.id);
    }
  };

  return (
    <div
      onClick={() => !isAnalyzing && onClick(session.id)}
      className={`bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden transition-all flex flex-col h-full relative
        ${
          isAnalyzing
            ? "cursor-not-allowed opacity-70 border-dashed border-slate-700"
            : "hover:border-indigo-500/50 cursor-pointer group"
        }`}
    >
      {/* Delete Button - Top Right Overlay */}

      {/* Card Header */}
      <div className="p-5 border-b border-slate-800 bg-slate-900/50 flex justify-between items-start">
        <div className="flex flex-col gap-1 pr-8">
          {" "}
          {/* Right padding di taaki button se na takraye */}
          <h3
            className={`font-bold text-lg truncate max-w-40 transition-colors ${isAnalyzing ? "text-slate-500" : "text-white group-hover:text-indigo-400"}`}
          >
            {session.scanName}
          </h3>
          <div className="flex items-center gap-2 text-slate-500 text-xs">
            <Calendar size={14} />
            {new Date(session.startTime).toLocaleDateString(undefined, {
              month: "short",
              day: "numeric",
              year: "numeric",
            })}
          </div>
        </div>

        {/* Dynamic Status Badge */}
        {/* Right Side Actions & Status */}
        <div className="flex items-center gap-2 shrink-0">
          {/* Delete Button - Side by Side */}
          {!isAnalyzing && (
            <button
              onClick={handleDelete}
              className="p-1.5 text-slate-500 hover:text-rose-500 hover:bg-rose-500/10 rounded-lg transition-all opacity-0 group-hover:opacity-100"
              title="Delete Session"
            >
              <Trash2 size={14} />
            </button>
          )}

          {/* Status Badge */}
          <span
            className={`text-[9px] font-black uppercase tracking-wider px-2 py-1 rounded border flex items-center gap-1.5
    ${
      isAnalyzing
        ? "bg-indigo-500/10 text-indigo-400 border-indigo-500/20 animate-pulse"
        : "bg-emerald-500/10 text-emerald-500 border-emerald-500/20"
    }`}
          >
            {isAnalyzing && <Loader2 size={10} className="animate-spin" />}
            {session.status}
          </span>
        </div>
      </div>

      {/* Card Body - Stats */}
      <div className="p-5 grow space-y-5">
        <div className="grid grid-cols-2 gap-3">
          <div className="bg-slate-950 p-3 rounded-xl border border-slate-800">
            <p className="text-slate-500 text-[10px] uppercase font-bold mb-1 tracking-tight">
              Total Files
            </p>
            {isAnalyzing ? (
              <div className="h-6 w-16 bg-slate-800 animate-pulse rounded mt-1"></div>
            ) : (
              <p className="text-white font-mono text-lg">
                {session.totalFiles?.toLocaleString() || 0}
              </p>
            )}
          </div>
          <div className="bg-slate-950 p-3 rounded-xl border border-slate-800">
            <p className="text-slate-500 text-[10px] uppercase font-bold mb-1 tracking-tight">
              Scanned Size
            </p>
            {isAnalyzing ? (
              <div className="h-6 w-20 bg-slate-800 animate-pulse rounded mt-1"></div>
            ) : (
              <p className="text-white font-mono text-lg">
                {formatSize(session.totalSize)}
              </p>
            )}
          </div>
        </div>
      </div>

      {/* Card Footer */}
      <div
        className={`px-5 py-4 border-t border-slate-800 flex justify-between items-center transition-colors
        ${isAnalyzing ? "bg-slate-950/20" : "bg-slate-950/50 group-hover:bg-indigo-600/5"}`}
      >
        <div className="flex flex-col gap-2 w-full pr-4">
          <div className="flex flex-wrap gap-2">
            {session.sources?.split(",").map((src, i) => (
              <div
                key={i}
                className="flex items-center gap-1.5 px-2 py-1 rounded-md bg-slate-800 border border-slate-700 text-[10px] font-bold text-slate-400 uppercase tracking-tight"
              >
                {src.trim() === "local" ? (
                  <HardDrive size={10} className="text-indigo-500" />
                ) : (
                  <Globe size={10} className="text-sky-500" />
                )}
                {src.trim()}
              </div>
            ))}
          </div>

          <div className="flex items-center gap-1.5 text-slate-500">
            <div className="px-1 bg-slate-800 rounded">
              <span className="text-[10px] font-bold text-slate-400">PATH</span>
            </div>
            <span className="text-[10px] font-medium break-all italic max-w-50 cursor-help line-clamp-1">
              {session.localRootPaths
                ? session.localRootPaths[0].replace(
                    "/scan_data/",
                    "C:\\Users\\abhis\\Desktop\\",
                  )
                : "Defining..."}
            </span>
          </div>
        </div>

        {!isAnalyzing && (
          <div className="text-indigo-400 group-hover:translate-x-1 transition-transform shrink-0">
            <ChevronRight size={20} />
          </div>
        )}
      </div>
    </div>
  );
};

export default SessionCard;
