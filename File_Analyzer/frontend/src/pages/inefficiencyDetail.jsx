import React, { useEffect, useState, useMemo } from "react";
import { useParams, useNavigate, useLocation } from "react-router-dom";
import {
  ArrowLeft,
  Database,
  CheckCircle2,
  RefreshCw,
  Archive,
  ChevronRight,
  SortDesc,
  SortAsc,
  Trash2,
} from "lucide-react";
import axios from "axios";
import DeleteStickyBar from "../components/deleteStickyBar";
import DeleteConfirmationModal from "../components/deleteModal";

const InefficiencyDetail = () => {
  const { sessionId } = useParams();
  const navigate = useNavigate();
  const location = useLocation();

  const [inefficiencies, setInefficiencies] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedFiles, setSelectedFiles] = useState([]);
  const [groupSortOrder, setGroupSortOrder] = useState("desc");

  const [showModal, setShowModal] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [targetTask, setTargetTask] = useState(null); // {id, type: 'delete' | 'archive'}
  const [archivePath, setArchivePath] = useState(""); // User se path lene ke liye

  useEffect(() => {
    if (location.state?.analysisData) {
      // FIX: Accessing the nested data array from your JSON structure
      const rawData = location.state.analysisData.data || [];
      setInefficiencies(rawData);
    }
    setLoading(false);
  }, [location.state]);

  const toggleFileSelection = (fileId) => {
    setSelectedFiles((prev) =>
      prev.includes(fileId)
        ? prev.filter((id) => id !== fileId)
        : [...prev, fileId],
    );
  };

  const handleUIUpdate = (idsToRemove) => {
    // UI se file hatane ka logic
    setInefficiencies((prev) => {
      return prev
        .map((group) => ({
          ...group,
          files: group.files.filter((f) => !idsToRemove.includes(f.id)),
          // Recalculate wastedSpace string after removal
          wastedSpace: group.files
            .filter((f) => !idsToRemove.includes(f.id))
            .reduce((acc, curr) => acc + Number(curr.size || 0), 0)
            .toString(),
        }))
        .filter((group) => group.files.length > 0);
    });
    setSelectedFiles([]);
  };

  // Logic to Sort existing Groups by Wasted Space
  const sortedGroups = useMemo(() => {
    return [...inefficiencies].sort((a, b) => {
      const valA = Number(a.wastedSpace || 0);
      const valB = Number(b.wastedSpace || 0);
      return groupSortOrder === "desc" ? valB - valA : valA - valB;
    });
  }, [inefficiencies, groupSortOrder]);

  // const executeArchive = async () => {
  //   const ids = targetTask === "bulk" ? selectedFiles : [targetTask.id];
  //   setIsProcessing(true);
  //   try {
  //     await axios.post(`http://localhost:3000/api/archival/delete`, {
  //       fileIds: ids,
  //       sessionId,
  //       mode: "archive",
  //     });
  //     handleUIUpdate(ids);
  //     setShowModal(false);
  //     setTargetTask(null);
  //   } catch (err) {
  //     alert("Archival failed: " + (err.response?.data?.message || err.message));
  //   } finally {
  //     setIsProcessing(false);
  //   }
  // };

  const executeTask = async () => {
    const ids = targetTask.target === "bulk" ? selectedFiles : [targetTask.id];
    const isArchiving = targetTask.mode === "archive";

    setIsProcessing(true);
    try {
      const endpoint = isArchiving
        ? "http://localhost:3000/api/archival/move"
        : "http://localhost:3000/api/files/bulk-delete";

      await axios.post(endpoint, {
        fileIds: ids,
        sessionId,
        mode: targetTask.mode,
        // Backend ab khud handle karega ultimate parent directory ka logic
      });

      handleUIUpdate(ids);
      setShowModal(false);
      setTargetTask(null);
    } catch (err) {
      alert(
        `${targetTask.mode} failed: ` +
          (err.response?.data?.message || err.message),
      );
    } finally {
      setIsProcessing(false);
    }
  };

  const formatSize = (bytes) => {
    const b = Number(bytes);
    if (!b || b === 0) return "0 Bytes";
    const k = 1024;
    const sizes = ["Bytes", "KB", "MB", "GB", "TB"];
    const i = Math.floor(Math.log(b) / Math.log(k));
    return parseFloat((b / Math.pow(k, i)).toFixed(2)) + " " + sizes[i];
  };

  if (loading)
    return (
      <div className="min-h-screen bg-slate-950 flex items-center justify-center">
        <RefreshCw className="animate-spin text-amber-500" size={32} />
      </div>
    );

  return (
    <div className="min-h-screen bg-slate-950 p-6 lg:p-10 text-slate-200 relative pb-32 font-sans">
      <div className="max-w-6xl mx-auto">
        {/* Navigation */}
        <button
          onClick={() => navigate(`/analysis/${sessionId}`)}
          className="flex items-center gap-2 text-slate-500 hover:text-white mb-8 group transition-all"
        >
          <ArrowLeft
            size={16}
            className="group-hover:-translate-x-1 transition-transform"
          />
          Back to Analysis
        </button>

        {/* Compact Header */}
        <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 mb-10">
          <div>
            <div className="flex items-center gap-2 mb-1.5">
              <span className="px-2 py-0.5 bg-amber-500/10 text-amber-500 text-[9px] font-bold tracking-wider uppercase border border-amber-500/20 rounded-md">
                Optimization
              </span>
            </div>
            <h1 className="text-2xl font-black text-white flex items-center gap-2.5">
              <Archive className="text-amber-500" size={24} /> Smart Archival
            </h1>
            <p className="text-slate-500 text-xs mt-1 max-w-md leading-relaxed">
              Move inactive or ghost files to reclaim active drive space.
            </p>
          </div>

          <div className="flex items-center gap-4">
            <button
              onClick={() =>
                setGroupSortOrder((prev) => (prev === "asc" ? "desc" : "asc"))
              }
              className="flex items-center gap-2 px-3 py-2 bg-slate-900 border border-slate-800 rounded-xl text-[10px] font-bold hover:bg-slate-800 transition-colors"
            >
              {groupSortOrder === "desc" ? (
                <SortDesc size={14} />
              ) : (
                <SortAsc size={14} />
              )}
              Sort Groups
            </button>

            <div className="bg-slate-900/40 border border-slate-800/60 rounded-2xl p-4 flex items-center gap-4 min-w-[200px]">
              <Database className="text-amber-500" size={20} />
              <div>
                <p className="text-[9px] font-bold text-slate-500 uppercase tracking-widest">
                  Total Waste
                </p>
                <p className="text-xl font-mono font-black text-white leading-none mt-1">
                  {formatSize(
                    inefficiencies.reduce(
                      (acc, curr) => acc + Number(curr.wastedSpace || 0),
                      0,
                    ),
                  )}
                </p>
              </div>
            </div>
          </div>
        </div>

        {sortedGroups.length === 0 ? (
          <div className="text-center py-24 bg-slate-900/10 border-2 border-dashed border-slate-800 rounded-[40px]">
            <CheckCircle2
              size={48}
              className="text-emerald-500/30 mx-auto mb-4"
            />
            <h3 className="text-xl font-bold text-white">Drive is Healthy</h3>
          </div>
        ) : (
          <div className="space-y-12">
            {sortedGroups.map((group) => (
              <div key={group.id} className="group">
                <div className="flex justify-between items-end mb-4 px-2">
                  <div>
                    <h3 className="text-lg font-bold text-white flex items-center gap-2">
                      {group.title}{" "}
                      <ChevronRight className="text-slate-700" size={16} />
                    </h3>
                    <p className="text-slate-500 text-[11px]">
                      {group.description}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-[9px] font-bold text-slate-600 uppercase">
                      Waste
                    </p>
                    <p className="text-lg font-mono font-bold text-amber-500">
                      {formatSize(group.wastedSpace)}
                    </p>
                  </div>
                </div>

                <div className="bg-slate-900/40 border border-slate-800 rounded-[24px] overflow-hidden shadow-xl">
                  <table className="w-full text-left">
                    <thead>
                      <tr className="bg-slate-950/50 text-slate-500 text-[9px] uppercase font-black border-b border-slate-800">
                        <th className="px-6 py-3">File Details</th>
                        <th className="px-6 py-3">Last Activity</th>
                        <th className="px-6 py-3 text-right">Size</th>
                        <th className="px-6 py-3 text-center">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/30">
                      {group.files.map((file) => (
                        <tr
                          key={file.id}
                          className={`hover:bg-amber-500/[0.02] transition-colors ${selectedFiles.includes(file.id) ? "bg-amber-500/[0.04]" : ""}`}
                        >
                          <td className="px-6 py-3">
                            <div className="flex items-center gap-3">
                              <input
                                type="checkbox"
                                checked={selectedFiles.includes(file.id)}
                                onChange={() => toggleFileSelection(file.id)}
                                className="w-4 h-4 rounded border-slate-700 bg-slate-800 text-amber-500 focus:ring-amber-500 cursor-pointer"
                              />
                              <div className="min-w-0">
                                <p className="text-slate-200 text-xs font-bold truncate">
                                  {file.fileName}
                                </p>
                                <p className="text-slate-600 text-[9px] truncate max-w-xs">
                                  {file.absolutePath}
                                </p>
                              </div>
                            </div>
                          </td>
                          <td className="px-6 py-3">
                            {/* FIX: Handled Invalid Date */}
                            <p className="text-[9px] text-slate-500 font-bold uppercase italic">
                              Accessed:{" "}
                              {file.accessedAt
                                ? new Date(file.accessedAt).toLocaleDateString()
                                : "Never"}
                            </p>
                          </td>
                          <td className="px-6 py-3 text-right font-mono text-xs text-slate-300">
                            {formatSize(file.size)}
                          </td>
                          <td className="px-6 py-4">
                            <div className="flex items-center justify-center gap-2">
                              <button
                                onClick={() => {
                                  setTargetTask({ ...file, mode: "archive" });
                                  setShowModal(true);
                                }}
                                className="p-2 text-slate-500 hover:text-indigo-400 hover:bg-indigo-400/10 rounded-lg transition-all"
                                title="Archive"
                              >
                                <Archive size={14} />
                              </button>
                              <button
                                onClick={() => {
                                  setTargetTask({ ...file, mode: "delete" });
                                  setShowModal(true);
                                }}
                                className="p-2 text-slate-500 hover:text-rose-500 hover:bg-rose-500/10 rounded-lg transition-all"
                                title="Delete"
                              >
                                <Trash2 size={14} />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <DeleteStickyBar
        selectedCount={selectedFiles.length}
        onClear={() => setSelectedFiles([])}
        onDelete={() => {
          setTargetTask({ target: "bulk", mode: "delete" });
          setShowModal(true);
        }}
        onArchive={() => {
          setTargetTask({ target: "bulk", mode: "archive" });
          setShowModal(true);
        }}
        showArchive={true}
      />

      {showModal && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm">
          <div className="bg-slate-900 border border-slate-800 w-full max-w-md rounded-3xl shadow-2xl overflow-hidden p-8">
            <div
              className={`w-10 h-10 rounded-2xl flex items-center justify-center mb-6 ${
                targetTask.mode === "archive"
                  ? "bg-indigo-500/20 text-indigo-400"
                  : "bg-rose-500/20 text-rose-500"
              }`}
            >
              {targetTask.mode === "archive" ? (
                <Archive size={28} />
              ) : (
                <Trash2 size={28} />
              )}
            </div>

            <h3 className="text-xl font-black text-white mb-2">
              {targetTask.mode === "archive"
                ? "Confirm Archival"
                : "Confirm Deletion"}
            </h3>

            <p className="text-slate-400 text-sm leading-relaxed mb-8">
              {targetTask.mode === "archive"
                ? `Selected ${targetTask.target === "bulk" ? selectedFiles.length : "item"} will be moved to the .archived_storage folder in your root directory.`
                : `Permanently deleting ${targetTask.target === "bulk" ? selectedFiles.length : "item"} from your system.`}
            </p>

            <div className="flex gap-3">
              <button
                onClick={() => {
                  setShowModal(false);
                  setTargetTask(null);
                }}
                className="flex-1 px-4 py-3.5 rounded-2xl bg-slate-800 text-slate-300 text-xs font-bold hover:bg-slate-700 transition-all active:scale-95"
              >
                Cancel
              </button>
              <button
                onClick={executeTask}
                disabled={isProcessing}
                className={`flex-1 px-4 py-3.5 rounded-2xl text-white text-xs font-bold transition-all flex items-center justify-center gap-2 active:scale-95
                  ${targetTask.mode === "archive" ? "bg-indigo-600 hover:bg-indigo-500 shadow-lg shadow-indigo-600/20" : "bg-rose-600 hover:bg-rose-500 shadow-lg shadow-rose-600/20"}`}
              >
                {isProcessing ? (
                  <RefreshCw className="animate-spin" size={16} />
                ) : (
                  "Confirm Action"
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default InefficiencyDetail;
