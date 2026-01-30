import React, { useState, useEffect } from "react";
import {
  Zap,
  Trash2,
  Loader,
  Copy,
  ImageIcon,
  AlertCircle,
  ChevronDown,
  ChevronUp,
  ShieldCheck,
  Flame,
  Info,
  Archive,
  Loader2,
} from "lucide-react";
import axios from "axios";
import ArchivalManager from "./archievalManager";

const OptimizationUI = ({ sessionId, setMainAnalysisData }) => {
  const [previewData, setPreviewData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [executing, setExecuting] = useState(false);
  const [showConfirmModal, setShowConfirmModal] = useState(false);
  const [expandedCategory, setExpandedCategory] = useState(null); // Kis card ki details dikhani hain
  const [archivalData, setArchivalData] = useState(null);

  useEffect(() => {
    fetchOptimizationPreview();
  }, [sessionId]);

  const fetchOptimizationPreview = async () => {
    try {
      setLoading(true);
      const response = await axios.get(
        `http://localhost:3000/api/optimization/preview/${sessionId}`,
      );
      setPreviewData(response.data);
      setMainAnalysisData(response.data);
    } catch (err) {
      console.error("Failed to fetch optimization preview:", err);
    } finally {
      setLoading(false);
    }
  };
  const handleArchiveAll = async () => {
    if (!archivalData?.data?.length || executing) return;
    try {
      setExecuting("archive"); // 🔥 Set specific mode
      const fileIds = archivalData.data.map((f) => f.id);
      await axios.post(`http://localhost:3000/api/archival/move`, {
        sessionId,
        fileIds,
      });
      alert("Success: Files moved to archived storage");
      setExpandedCategory(null);
      await fetchOptimizationPreview();
    } catch (err) {
      alert("Archival failed: " + err.message);
    } finally {
      setExecuting(null); // 🔥 Reset
    }
  };

  const executeCleanup = async (mode) => {
    if (!previewData?.fileIdsToDelete?.length) return;

    try {
      setExecuting(mode);
      const response = await axios.post(
        `http://localhost:3000/api/optimization/execute`,
        {
          sessionId,
          fileIds: previewData.fileIdsToDelete,
          mode: mode,
        },
      );

      alert(`Success! ${response.data.deleted} files handled in ${mode} mode.`);
      setShowConfirmModal(false);
      await fetchOptimizationPreview();
    } catch (err) {
      alert("Cleanup failed: " + err.message);
    } finally {
      setExecuting(null);
    }
  };

  const formatSize = (bytes) => {
    const mb = Number(bytes) / (1024 * 1024);
    return mb > 1024 ? (mb / 1024).toFixed(2) + " GB" : mb.toFixed(2) + " MB";
  };

  const renderDetailList = () => {
    if (!expandedCategory || expandedCategory === "Archival") return null;

    const slug = getSlug(expandedCategory);
    const data = previewData.categories?.[slug] || [];

    return (
      <div className="mb-6 bg-slate-950/50 border border-slate-800 rounded-2xl p-4 animate-in slide-in-from-top-4">
        <h4 className="text-white font-bold text-sm mb-3 flex items-center gap-2">
          <Info size={12} className="text-indigo-400" /> Details:{" "}
          {expandedCategory}
        </h4>

        <div className="max-h-48 overflow-y-auto scrollbar-hide pr-2 space-y-1.5">
          {data.length === 0 && (
            <div className="text-slate-500">No items found</div>
          )}

          {data.map((item, i) => {
            // Exact & Near duplicates share a similar shape
            if (slug === "exactDuplicates" || slug === "nearDuplicates") {
              const dupCount =
                (item.duplicates && item.duplicates.length) ||
                (item.nearDuplicates && item.nearDuplicates.length) ||
                0;
              const basePath =
                item.baseFile?.path ||
                item.baseFile?.absolutePath ||
                item.baseFile?.fileName ||
                "";
              return (
                <div
                  key={i}
                  className="flex items-center justify-between bg-slate-900/60 p-3 rounded-lg border border-slate-800 text-xs"
                >
                  <div className="flex flex-col min-w-0 flex-1 mr-2">
                    <span className="text-xs font-semibold text-slate-200 truncate">
                      {item.baseName}
                    </span>
                    <span className="text-[8px] text-slate-500 truncate">
                      {basePath}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 flex-shrink-0">
                    <span className="text-[8px] bg-indigo-500/10 text-indigo-400 border border-indigo-500/20 px-2 py-0.5 rounded-full font-bold whitespace-nowrap">
                      {dupCount} Dups
                    </span>
                    <span className="text-[8px] text-slate-400 font-mono">
                      {formatSize(item.totalSizeToFree)}
                    </span>
                  </div>
                </div>
              );
            }

            // Naming anomalies
            if (slug === "namingAnomalies") {
              const basePath =
                item.baseFile?.absolutePath ||
                item.baseFile?.path ||
                item.baseFile?.fileName ||
                "";
              const anomalousCount =
                (item.anomalousFiles && item.anomalousFiles.length) || 0;
              return (
                <div
                  key={i}
                  className="flex items-center justify-between bg-slate-900/60 p-3 rounded-lg border border-slate-800 text-xs"
                >
                  <div className="flex flex-col min-w-0 flex-1 mr-2">
                    <span className="text-xs font-semibold text-slate-200 truncate">
                      {item.baseName}
                    </span>
                    <span className="text-[8px] text-slate-500 truncate">
                      {basePath}
                    </span>
                    <p className="text-[8px] text-slate-500 mt-0.5">
                      {item.anomalyType} • {item.severity}
                    </p>
                  </div>
                  <div className="flex flex-col items-end flex-shrink-0">
                    <span className="text-[8px] bg-amber-500/10 text-amber-400 border border-amber-500/20 px-2 py-0.5 rounded-full font-bold whitespace-nowrap">
                      {anomalousCount} Files
                    </span>
                    <span className="text-[8px] text-slate-400 font-mono mt-0.5">
                      {formatSize(item.totalSizeToFree || 0)}
                    </span>
                  </div>
                </div>
              );
            }

            // Inefficiencies
            if (slug === "inefficiencies") {
              const filesCount = (item.files && item.files.length) || 0;
              return (
                <div
                  key={i}
                  className="flex items-center justify-between bg-slate-900/60 p-3 rounded-lg border border-slate-800 text-xs"
                >
                  <div className="flex flex-col min-w-0 flex-1 mr-2">
                    <span className="text-xs font-semibold text-slate-200 truncate">
                      {item.patternType}
                    </span>
                    <span className="text-[8px] text-slate-500 truncate">
                      {item.reason}
                    </span>
                  </div>
                  <div className="flex flex-col items-end flex-shrink-0">
                    <span className="text-[8px] bg-yellow-500/10 text-yellow-400 border border-yellow-500/20 px-2 py-0.5 rounded-full font-bold whitespace-nowrap">
                      {filesCount} Files
                    </span>
                    <span className="text-[8px] text-slate-400 font-mono mt-0.5">
                      {formatSize(
                        item.totalSizeToFree ||
                          item.files?.reduce(
                            (s, f) => s + Number(f.size || 0),
                            0,
                          ) ||
                          0,
                      )}
                    </span>
                  </div>
                </div>
              );
            }

            return null;
          })}
        </div>
      </div>
    );
  };

  if (loading)
    return (
      <div className="my-6 p-6 bg-slate-900/40 border border-slate-800 rounded-2xl flex flex-col items-center gap-3">
        <Loader size={24} className="animate-spin text-indigo-500" />
        <p className="text-slate-400 text-sm animate-pulse">
          Deep scanning for Waste Space...
        </p>
      </div>
    );

  if (!previewData || previewData.summary.totalRedundantFiles === 0)
    return null;

  return (
    <div className="mt-8 bg-slate-900/20 border border-slate-800 rounded-2xl p-5">
      {/* Header */}
      <div className="flex justify-between items-start mb-6 gap-4">
        <div>
          <h2 className="text-white text-xl font-bold flex items-center gap-2">
            <Zap className="text-yellow-400 fill-yellow-400/20" size={20} />{" "}
            Smart Cleanup
          </h2>
          <p className="text-slate-500 text-xs mt-1">
            Click cards to see what's being removed.
          </p>
        </div>
        <div className="bg-indigo-500/10 border border-indigo-500/20 px-4 py-2 rounded-xl text-right whitespace-nowrap">
          <p className="text-slate-500 text-[8px] uppercase font-black">
            Potential Savings
          </p>
          <p className="text-indigo-400 text-lg font-bold">
            {formatSize(previewData.summary.totalSizeToFree)}
          </p>
          <p className="text-indigo-400 text-xs font-bold">
            With {previewData.summary.totalRedundantFiles} Files
          </p>
        </div>
      </div>
      <div className="flex flex-col xl:flex-row gap-4 mb-6">
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-4 gap-3 flex-1">
          {previewData?.summary?.categories.map((cat) => {
            const meta = getCategoryMeta(cat.name);
            const isExpanded = expandedCategory === cat.name;
            return (
              <div
                key={cat.name}
                onClick={() =>
                  setExpandedCategory(isExpanded ? null : cat.name)
                }
                className={`cursor-pointer p-3 rounded-2xl border transition-all ${isExpanded ? "bg-slate-800/40 border-indigo-500" : "bg-slate-900/40 border-slate-800 hover:border-slate-700"}`}
              >
                <div className="flex justify-between items-center mb-2">
                  <div
                    className={`p-1.5 rounded-lg bg-${meta.color}-500/20 text-${meta.color}-400`}
                  >
                    {React.cloneElement(meta.icon, { size: 14 })}
                  </div>
                  {isExpanded ? (
                    <ChevronUp size={14} className="text-white" />
                  ) : (
                    <ChevronDown size={14} className="text-white" />
                  )}
                </div>
                <h3 className="text-slate-300 font-bold text-xs">{cat.name}</h3>
                <p className="text-sm font-bold text-white">
                  {cat.count} files{" "}
                </p>
                <p className="text-sm font-bold text-white">
                  In {previewData?.categories?.[getSlug(cat.name)]?.length || 0}{" "}
                  Clusters{" "}
                </p>
                <p className="text-[8px] text-slate-500 font-mono mt-0.5">
                  {formatSize(cat.size)}
                </p>
              </div>
            );
          })}
        </div>

        {/* Archival Card Side by Side */}
        <div className="w-full xl:w-[280px]">
          <ArchivalManager
            sessionId={sessionId}
            formatSize={formatSize}
            isExpanded={expandedCategory === "Archival"}
            onToggle={() =>
              setExpandedCategory(
                expandedCategory === "Archival" ? null : "Archival",
              )
            }
            setArchivalData={setArchivalData}
          />
        </div>
      </div>

      {/* 2. Detail Preview List (Clicking card shows this) */}
      {renderDetailList()}

      {/* ARCHIVAL LIST VIEW */}
      {expandedCategory === "Archival" && archivalData && (
        <div className="mb-6 bg-slate-950/50 border border-emerald-500/30 rounded-2xl p-4 animate-in slide-in-from-top-4">
          <div className="flex justify-between items-center mb-4 gap-3">
            <h4 className="text-white font-bold text-sm flex items-center gap-2">
              <Archive size={12} className="text-emerald-400" /> Archival
              Candidates
            </h4>
            <button
              onClick={handleArchiveAll}
              disabled={executing}
              className="px-3 py-1.5 bg-emerald-500 hover:bg-emerald-600 text-white rounded-lg text-[11px] font-bold transition-all flex items-center gap-1.5 flex-shrink-0"
            >
              {executing ? (
                <Loader size={12} className="animate-spin" />
              ) : (
                "ARCHIVE " + formatSize(archivalData.totalSizeToFree)
              )}
            </button>
          </div>
          <div className="max-h-40 overflow-y-auto custom-scrollbar space-y-1.5">
            {archivalData.data.map((file, i) => (
              <div
                key={i}
                className="flex items-center justify-between bg-slate-900/60 p-2.5 rounded-lg border border-slate-800 hover:border-emerald-500/30 transition-all text-xs"
              >
                <div className="flex flex-col min-w-0 flex-1 mr-2">
                  <span className="text-xs font-semibold text-slate-200 truncate">
                    {file.fileName}
                  </span>
                  <p className="text-[8px] text-emerald-500/60 font-bold uppercase">
                    {file.reason}
                  </p>
                </div>
                <span className="text-[8px] text-slate-300 font-mono flex-shrink-0">
                  {formatSize(file.size)}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 3. Main Action Button */}
      <button
        onClick={() => setShowConfirmModal(true)}
        className="w-full hover:bg-rose-400/80 bg-indigo-500/50 text-white font-bold py-3 rounded-xl transition-all flex items-center justify-center gap-2 shadow-lg text-sm"
      >
        <Trash2 size={18} />
        CLEAN ALL ({formatSize(previewData.summary.totalSizeToFree)})
      </button>

      {/* 4. Dual Option Confirmation Modal */}
      {showConfirmModal && (
        <div className="fixed inset-0 bg-black/90 backdrop-blur-md flex items-center justify-center z-[100] p-4">
          <div className="bg-slate-900 border border-slate-800 p-8 rounded-3xl max-w-sm w-full shadow-2xl animate-in zoom-in-95 duration-200">
            <h3 className="text-xl font-bold text-white text-center mb-2">
              Cleanup Strategy
            </h3>
            <p className="text-slate-500 text-xs text-center mb-8">
              Choose how you want to handle these files.
            </p>

            <div className="grid grid-cols-1 gap-4 mb-8">
              {/* Trash Option */}
              <button
                onClick={() => executeCleanup("trash")}
                disabled={!!executing}
                className={`flex items-center gap-4 p-4 rounded-2xl border transition-all ${executing === "trash" ? "bg-sky-500/10 border-sky-500" : "bg-slate-800/40 border-slate-700 hover:border-sky-500/50"}`}
              >
                <div className="p-3 bg-sky-500/10 rounded-xl">
                  {executing === "trash" ? (
                    <Loader2 size={24} className="text-sky-400 animate-spin" />
                  ) : (
                    <ShieldCheck size={24} className="text-sky-400" />
                  )}
                </div>
                <div className="text-left">
                  <p className="text-white font-bold text-sm">Move to Trash</p>
                  <p className="text-[10px] text-slate-500 uppercase">
                    Recoverable later
                  </p>
                </div>
              </button>

              {/* Permanent Option */}
              <button
                onClick={() => executeCleanup("permanent")}
                disabled={!!executing}
                className={`flex items-center gap-4 p-4 rounded-2xl border transition-all ${executing === "permanent" ? "bg-rose-500/10 border-rose-500" : "bg-slate-800/40 border-slate-700 hover:border-rose-500/50"}`}
              >
                <div className="p-3 bg-rose-500/10 rounded-xl">
                  {executing === "permanent" ? (
                    <Loader2 size={24} className="text-rose-500 animate-spin" />
                  ) : (
                    <Flame size={24} className="text-rose-500" />
                  )}
                </div>
                <div className="text-left">
                  <p className="text-white font-bold text-sm">Delete Forever</p>
                  <p className="text-[10px] text-rose-500/60 uppercase">
                    Instant space release
                  </p>
                </div>
              </button>
            </div>

            <button
              onClick={() => !executing && setShowConfirmModal(false)}
              className="w-full text-slate-500 hover:text-white text-xs font-bold py-2 disabled:opacity-0 transition-all"
              disabled={!!executing}
            >
              CANCEL
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
const getSlug = (name) => {
  const map = {
    "Exact Duplicates": "exactDuplicates",
    "Near Duplicates": "nearDuplicates",
    "Naming Anomalies": "namingAnomalies",
    Inefficiencies: "inefficiencies",
  };
  return map[name];
};

const getCategoryMeta = (name) => {
  const meta = {
    "Exact Duplicates": { icon: <Copy size={18} />, color: "rose" },
    "Near Duplicates": { icon: <ImageIcon size={18} />, color: "sky" },
    "Naming Anomalies": { icon: <AlertCircle size={18} />, color: "amber" },
    Inefficiencies: { icon: <Zap size={18} />, color: "yellow" },
  };
  return meta[name] || { icon: <Info size={18} />, color: "indigo" };
};

export default OptimizationUI;
