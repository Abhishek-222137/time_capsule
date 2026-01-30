import React, { useEffect, useState, useMemo } from "react";
import { useParams, useNavigate, useLocation } from "react-router-dom";
import {
  ArrowLeft,
  Trash2,
  Image as ImageIcon,
  Sparkles,
  CheckCircle2,
  AlertTriangle,
  Database,
  RefreshCw,
  SortDesc,
  SortAsc,
} from "lucide-react";
import axios from "axios";
import DeleteStickyBar from "../components/deleteStickyBar";
import DeleteConfirmationModal from "../components/deleteModal";

const NearDuplicatesDetail = () => {
  const { sessionId } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const [groups, setGroups] = useState([]);
  const [loading, setLoading] = useState(true);

  // --- Selection & Delete States ---
  const [selectedFiles, setSelectedFiles] = useState([]);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [targetToDelete, setTargetToDelete] = useState(null);

  // Naya state for overall group level sorting
  const [groupSortOrder, setGroupSortOrder] = useState("desc");

  useEffect(() => {
    if (location.state?.analysisData) {
      setGroups(location.state.analysisData.data || []);
      setLoading(false);
    } else {
      setLoading(false);
    }
  }, [location.state]);

  // Logic to sort groups based on wasted space (potentialSaving)
  const sortedGroups = useMemo(() => {
    const rawGroups = [...groups];
    return rawGroups.sort((a, b) => {
      const valA = Number(a.potentialSaving || 0);
      const valB = Number(b.potentialSaving || 0);
      return groupSortOrder === "desc" ? valB - valA : valA - valB;
    });
  }, [groups, groupSortOrder]);

  const toggleFileSelection = (fileId) => {
    setSelectedFiles((prev) =>
      prev.includes(fileId)
        ? prev.filter((id) => id !== fileId)
        : [...prev, fileId],
    );
  };

  const handleUIUpdate = (idsToRemove) => {
    setGroups((prevGroups) => {
      return prevGroups
        .map((group) => ({
          ...group,
          files: group.files.filter((f) => !idsToRemove.includes(f.id)),
        }))
        .filter((group) => group.files.length > 1);
    });
    setSelectedFiles([]);
  };

  const executeDelete = async (mode) => {
    const idsToDelete =
      targetToDelete === "bulk" ? selectedFiles : [targetToDelete.id];
    setIsDeleting(true);
    try {
      await axios.delete("http://localhost:3000/api/files/bulk-delete", {
        data: { fileIds: idsToDelete, sessionId, mode },
      });
      handleUIUpdate(idsToDelete);
      setShowDeleteModal(false);
      setTargetToDelete(null);
    } catch (err) {
      alert("Delete failed: " + err.message);
    } finally {
      setIsDeleting(false);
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
        <RefreshCw className="animate-spin text-sky-500" size={32} />
      </div>
    );

  // ... baaki logic same rahega

  // ... baaki logic same rahega

  return (
    <div className="min-h-screen bg-slate-950 p-4 lg:p-8 text-slate-200 relative pb-32 font-sans">
      <div className="max-w-6xl mx-auto">
        {/* Navigation - More Subtle */}
        <button
          onClick={() => navigate(`/analysis/${sessionId}`)}
          className="flex items-center gap-2 text-slate-500 hover:text-white transition-all mb-6 text-[11px] font-bold uppercase tracking-widest group"
        >
          <ArrowLeft
            size={14}
            className="group-hover:-translate-x-1 transition-transform"
          />
          Back to Analysis
        </button>

        {/* Header Section - Compact */}
        <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 mb-8">
          <div>
            <h1 className="text-xl font-black text-white flex items-center gap-2.5 tracking-tight">
              <Sparkles className="text-sky-400" size={20} /> Near Duplicates
            </h1>
            <p className="text-slate-500 text-[11px] mt-1 max-w-md">
              Compare and reclaim space from visually similar variants.
            </p>
          </div>

          <div className="flex items-center gap-3">
            <button
              onClick={() =>
                setGroupSortOrder((prev) => (prev === "asc" ? "desc" : "asc"))
              }
              className="flex items-center gap-2 px-3 py-1.5 bg-slate-900 border border-slate-800 rounded-lg text-[10px] font-bold hover:bg-slate-800 transition-colors"
            >
              {groupSortOrder === "desc" ? (
                <SortDesc size={14} />
              ) : (
                <SortAsc size={14} />
              )}
              Sort Groups
            </button>

            <div className="bg-slate-900/40 border border-slate-800/60 rounded-xl p-3 flex items-center gap-3 min-w-[160px]">
              <Database className="text-sky-400" size={18} />
              <div>
                <p className="text-[8px] font-bold text-slate-600 uppercase tracking-widest leading-none">
                  Potential Saving
                </p>
                <p className="text-lg font-mono font-black text-white mt-1 leading-none">
                  {formatSize(
                    groups.reduce(
                      (acc, curr) => acc + Number(curr.potentialSaving || 0),
                      0,
                    ),
                  )}
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Groups Section */}
        <div className="space-y-8">
          {sortedGroups.map((group, idx) => (
            <div key={group.groupId || idx} className="group/card">
              {/* Minimalist Group Header */}
              <div className="flex justify-between items-end mb-2 px-1">
                <div className="flex items-center gap-3">
                  <h3 className="text-sm font-bold text-slate-200">
                    {group.baseReference?.fileName || "Cluster"}
                  </h3>
                  <span className="text-[9px] font-black text-sky-500/80 bg-sky-500/5 px-2 py-0.5 border border-sky-500/10 rounded">
                    {group.matchPercentage} MATCH
                  </span>
                </div>
                <p className="text-[10px] font-mono font-bold text-sky-400">
                  {formatSize(group.potentialSaving)} Waste
                </p>
              </div>

              {/* Compact Table */}
              <div className="bg-slate-900/40 border border-slate-800/50 rounded-xl overflow-hidden shadow-lg backdrop-blur-sm">
                <table className="w-full text-left">
                  <thead>
                    <tr className="bg-slate-950/50 text-slate-600 text-[8px] uppercase font-black border-b border-slate-800/50">
                      <th className="px-5 py-2">Role</th>
                      <th className="px-5 py-2">Details</th>
                      <th className="px-5 py-2">Location</th>
                      <th className="px-5 py-2 text-right">Size</th>
                      <th className="px-5 py-2 text-center">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/20">
                    {group.files.map((file) => {
                      const isLeader = file.id === group.baseReference?.id;
                      return (
                        <tr
                          key={file.id}
                          className={`hover:bg-sky-500/[0.01] transition-colors ${selectedFiles.includes(file.id) ? "bg-sky-500/[0.03]" : ""}`}
                        >
                          <td className="px-5 py-2">
                            <span
                              className={`text-[8px] font-black uppercase px-1.5 py-0.5 rounded border ${isLeader ? "text-sky-400 border-sky-400/20 bg-sky-400/5" : "text-amber-500 border-amber-500/20 bg-amber-500/5"}`}
                            >
                              {isLeader ? "Leader" : "Variant"}
                            </span>
                          </td>
                          <td className="px-5 py-2">
                            <p className="text-slate-200 text-xs font-semibold truncate max-w-[180px]">
                              {file.fileName}
                            </p>
                            <p className="text-[9px] text-slate-600 uppercase mt-0.5">
                              {file.sourceType}
                            </p>
                          </td>
                          <td className="px-5 py-2 text-[9px] font-mono text-slate-500 truncate max-w-[200px]">
                            {file.absolutePath}
                          </td>
                          <td className="px-5 py-2 text-right font-mono text-[10px] font-bold text-slate-400">
                            {formatSize(file.size)}
                          </td>
                          <td className="px-5 py-2 text-center">
                            {!isLeader && (
                              <div className="flex items-center justify-center gap-3">
                                <input
                                  type="checkbox"
                                  checked={selectedFiles.includes(file.id)}
                                  onChange={() => toggleFileSelection(file.id)}
                                  className="w-3.5 h-3.5 rounded border-slate-700 bg-slate-800 text-sky-500 focus:ring-sky-500"
                                />
                                <button
                                  onClick={() => {
                                    setTargetToDelete(file);
                                    setShowDeleteModal(true);
                                  }}
                                  className="text-slate-600 hover:text-rose-500 transition-colors"
                                >
                                  <Trash2 size={14} />
                                </button>
                              </div>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          ))}
        </div>
      </div>
      {/* ... Modal and Sticky bar Logic */}
      {selectedFiles.length > 0 && (
        <DeleteStickyBar
          selectedCount={selectedFiles.length}
          onClear={() => setSelectedFiles([])}
          onDelete={() => {
            setTargetToDelete("bulk");
            setShowDeleteModal(true);
          }}
        />
      )}

      {showDeleteModal && (
        <DeleteConfirmationModal
          isOpen={showDeleteModal}
          onClose={() => setShowDeleteModal(false)}
          onConfirm={executeDelete}
          isDeleting={isDeleting}
          count={targetToDelete === "bulk" ? selectedFiles.length : 1}
        />
      )}
    </div>
  );
};

export default NearDuplicatesDetail;
