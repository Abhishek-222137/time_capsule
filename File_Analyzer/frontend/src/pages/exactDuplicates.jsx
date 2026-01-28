import React, { useEffect, useState, useMemo } from "react";
import { useParams, useNavigate, useLocation } from "react-router-dom";
import {
  ArrowLeft,
  Trash2,
  Files,
  Database,
  CheckCircle2,
  AlertCircle,
  RefreshCw,
  SortDesc,
  SortAsc,
} from "lucide-react";
import axios from "axios";
import DeleteStickyBar from "../components/deleteStickyBar";
import DeleteConfirmationModal from "../components/deleteModal";

const ExactDuplicatesDetail = () => {
  const { sessionId } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const [duplicateData, setDuplicateData] = useState(null);
  const [loading, setLoading] = useState(true);

  const [selectedFiles, setSelectedFiles] = useState([]);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [targetToDelete, setTargetToDelete] = useState(null);

  // Naya state for overall group sorting
  const [groupSortOrder, setGroupSortOrder] = useState("desc");

  useEffect(() => {
    if (location.state?.analysisData) {
      setDuplicateData(location.state.analysisData);
      setLoading(false);
    }
  }, [location.state]);

  // Overall Group Level Sorting Logic
  const sortedGroups = useMemo(() => {
    const rawGroups = Array.isArray(duplicateData?.data)
      ? [...duplicateData.data]
      : [];

    return rawGroups.sort((a, b) => {
      const valA = Number(a.potentialSaving || 0);
      const valB = Number(b.potentialSaving || 0);

      return groupSortOrder === "desc" ? valB - valA : valA - valB;
    });
  }, [duplicateData, groupSortOrder]);

  const handleBack = () => {
    navigate(-1, {
      state: { prevPath: location.state?.savedBreadcrumbs || [] },
    });
  };

  const handleCheckboxChange = (fileId) => {
    setSelectedFiles((prev) =>
      prev.includes(fileId)
        ? prev.filter((id) => id !== fileId)
        : [...prev, fileId],
    );
  };

  const executeDelete = async (mode) => {
    const idsToDelete =
      targetToDelete === "bulk" ? selectedFiles : [targetToDelete.id];
    setIsDeleting(true);

    try {
      await axios.delete("http://localhost:3000/api/files/bulk-delete", {
        data: { fileIds: idsToDelete, sessionId, mode },
      });

      setDuplicateData((prevData) => {
        if (!prevData || !Array.isArray(prevData.data)) return prevData;

        const updatedGroups = prevData.data
          .map((group) => ({
            ...group,
            files: group.files.filter((file) => !idsToDelete.includes(file.id)),
            // Optional: Recalculate potentialSaving if needed here
          }))
          .filter((group) => group.files.length > 1);

        return {
          ...prevData,
          totalGroups: updatedGroups.length,
          data: updatedGroups,
        };
      });
      setSelectedFiles([]);
    } catch (err) {
      alert("Delete failed: " + err.message);
    } finally {
      setIsDeleting(false);
      setShowDeleteModal(false);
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
        <RefreshCw className="animate-spin text-indigo-500" />
      </div>
    );

  return (
    <div className="min-h-screen bg-slate-950 p-6 lg:p-10 text-slate-200 relative pb-24">
      <div className="max-w-6xl mx-auto">
        {/* Subtle Back Navigation */}
        <button
          onClick={handleBack}
          className="flex items-center gap-2 text-slate-500 hover:text-white transition-all mb-6 text-[11px] font-bold uppercase tracking-widest group"
        >
          <ArrowLeft
            size={14}
            className="group-hover:-translate-x-1 transition-transform"
          />
          Back to Overview
        </button>

        {/* Compact Header Section */}
        <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 mb-8">
          <div>
            <h1 className="text-xl font-black text-white flex items-center gap-2.5 tracking-tight">
              <Files className="text-indigo-500" size={22} /> Exact Duplicates
            </h1>
            <p className="text-slate-500 text-[11px] mt-1 max-w-md">
              Bit-for-bit identical files. Keeping only one copy is recommended.
            </p>
          </div>

          <div className="flex items-center gap-3">
            {/* Group Sorting Button */}
            <button
              onClick={() =>
                setGroupSortOrder((prev) => (prev === "desc" ? "asc" : "desc"))
              }
              className="flex items-center gap-2 px-3 py-1.5 bg-slate-900 border border-slate-800 rounded-lg text-[10px] font-bold hover:bg-slate-800 transition-colors"
            >
              {groupSortOrder === "desc" ? (
                <SortDesc size={14} />
              ) : (
                <SortAsc size={14} />
              )}
              Sort by Waste
            </button>

            {/* Stats Card - Slimmer */}
            <div className="bg-indigo-500/5 border border-indigo-500/20 rounded-xl p-3 flex items-center gap-3 min-w-[160px]">
              <Database size={18} className="text-indigo-400" />
              <div>
                <p className="text-[8px] font-black text-indigo-400/60 uppercase tracking-tighter leading-none">
                  Groups Found
                </p>
                <p className="text-lg font-mono font-black text-white mt-1 leading-none">
                  {duplicateData?.totalGroups || 0}
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Compact Groups Mapping */}
        <div className="space-y-8">
          {sortedGroups.map((group) => (
            <div key={group.groupId} className="group/card">
              {/* Minimalist Group Info */}
              <div className="flex justify-between items-end mb-2 px-1">
                <div className="flex items-center gap-3">
                  <h3 className="text-sm font-bold text-slate-200 tracking-tight">
                    {group.baseReference?.fileName || "Unknown File"}
                  </h3>
                  <span className="text-[9px] font-black text-indigo-400 uppercase tracking-wider bg-indigo-500/5 px-2 py-0.5 border border-indigo-500/10 rounded">
                    {group.contentType || "Binary"}
                  </span>
                </div>
                <div className="text-right">
                  <p className="text-[10px] font-mono font-bold text-rose-400">
                    {formatSize(group.potentialSaving)} Waste
                  </p>
                </div>
              </div>

              {/* High Density Table */}
              <div className="bg-slate-900/40 border border-slate-800/50 rounded-xl overflow-hidden shadow-lg backdrop-blur-sm">
                <table className="w-full text-left">
                  <thead>
                    <tr className="bg-slate-950/50 text-slate-600 text-[8px] uppercase font-black border-b border-slate-800/50">
                      <th className="px-5 py-2">Status</th>
                      <th className="px-5 py-2">Location / Path</th>
                      <th className="px-5 py-2 text-right">Size</th>
                      <th className="px-5 py-2 text-center">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/20">
                    {group.files.map((file) => {
                      const isOriginal = file.id === group.baseReference?.id;
                      return (
                        <tr
                          key={file.id}
                          className={`hover:bg-indigo-500/[0.015] transition-colors group/row ${
                            selectedFiles.includes(file.id)
                              ? "bg-indigo-500/[0.04]"
                              : ""
                          }`}
                        >
                          <td className="px-5 py-2.5">
                            <span
                              className={`text-[8px] font-black uppercase px-1.5 py-0.5 rounded border ${
                                isOriginal
                                  ? "text-emerald-400 border-emerald-400/20 bg-emerald-400/5"
                                  : "text-rose-400 border-rose-400/20 bg-rose-400/5"
                              }`}
                            >
                              {isOriginal ? "Reference" : "Duplicate"}
                            </span>
                          </td>
                          <td className="px-5 py-2.5">
                            <p className="text-[9px] font-mono text-slate-500 truncate max-w-sm group-hover/row:text-slate-400 transition-colors">
                              {file.absolutePath}
                            </p>
                          </td>
                          <td className="px-5 py-2.5 text-right font-mono text-[10px] font-bold text-slate-400">
                            {formatSize(file.size)}
                          </td>
                          <td className="px-5 py-2.5 text-center">
                            {!isOriginal && (
                              <div className="flex items-center justify-center gap-3">
                                <input
                                  type="checkbox"
                                  checked={selectedFiles.includes(file.id)}
                                  onChange={() => handleCheckboxChange(file.id)}
                                  className="w-3.5 h-3.5 rounded border-slate-700 bg-slate-800 text-indigo-500 focus:ring-indigo-500 cursor-pointer"
                                />
                                <button
                                  onClick={() => {
                                    setTargetToDelete(file);
                                    setShowDeleteModal(true);
                                  }}
                                  className="p-1.5 text-slate-600 hover:text-rose-500 transition-all"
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

export default ExactDuplicatesDetail;
