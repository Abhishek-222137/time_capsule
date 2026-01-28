import React, { useEffect, useState, useMemo } from "react";
import { useParams, useNavigate, useLocation } from "react-router-dom";
import {
  ArrowLeft,
  AlertCircle,
  FileWarning,
  CheckCircle2,
  Trash2,
  RefreshCw,
  ChevronRight,
  SortDesc,
  SortAsc,
  Edit3,
  Check
} from "lucide-react";
import axios from "axios";
import DeleteConfirmationModal from "../components/deleteModal";
import DeleteStickyBar from "../components/deleteStickyBar";

const NamingAnomaliesDetail = () => {
  const { sessionId } = useParams();
  const navigate = useNavigate();
  const location = useLocation();

  const [anomalies, setAnomalies] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedFiles, setSelectedFiles] = useState([]);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [targetToDelete, setTargetToDelete] = useState(null);
  const [groupSortOrder, setGroupSortOrder] = useState("desc");

  const [showRenameModal, setShowRenameModal] = useState(false);
  const [isRenaming, setIsRenaming] = useState(false);
  const [targetToRename, setTargetToRename] = useState(null); // {id, fileName}
  const [newName, setNewName] = useState("");

  useEffect(() => {
    if (location.state?.analysisData) {
      setAnomalies(location.state.analysisData.data || []);
    }
    setLoading(false);
  }, [location.state]);

  const toggleFileSelection = (fileId) => {
    setSelectedFiles((prev) =>
      prev.includes(fileId) ? prev.filter((id) => id !== fileId) : [...prev, fileId]
    );
  };

  const handleUIUpdate = (idsToRemove) => {
    setAnomalies((prev) =>
      prev.map((group) => ({
        ...group,
        files: group.files.filter((f) => !idsToRemove.includes(f.id)),
      })).filter((group) => group.files.length > 0)
    );
    setSelectedFiles([]);
  };

  const processedGroups = useMemo(() => {
    const groupsWithStats = anomalies.map(group => {
      const totalSize = group.files.reduce((acc, file) => acc + Number(file.size || 0), 0);
      return { ...group, totalSize };
    });

    return groupsWithStats.sort((a, b) => {
      return groupSortOrder === "desc" 
        ? b.totalSize - a.totalSize 
        : a.totalSize - b.totalSize;
    });
  }, [anomalies, groupSortOrder]);

  const executeDelete = async (mode) => {
    const idsToDelete = targetToDelete === "bulk" ? selectedFiles : [targetToDelete.id];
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

  const handleRenameUIUpdate = (fileId, updatedName) => {
    setAnomalies((prev) =>
      prev.map((group) => ({
        ...group,
        files: group.files.map((f) => 
          f.id === fileId ? { ...f, fileName: updatedName } : f
        ),
      }))
    );
  };

  const executeRename = async () => {
    if (!newName.trim() || newName === targetToRename.fileName) return;
    
    setIsRenaming(true);
    try {
      // Backend API call (Aapne kaha backend ready nahi hai, par structure ready hai)
      await axios.post("http://localhost:3000/api/files/rename", {
        fileId: targetToRename.id,
        sessionId,
        newName: newName.trim()
      });

      handleRenameUIUpdate(targetToRename.id, newName.trim());
      setShowRenameModal(false);
      setTargetToRename(null);
    } catch (err) {
      alert("Rename failed: " + (err.response?.data?.message || err.message));
    } finally {
      setIsRenaming(false);
    }
  };

  const formatSize = (bytes) => {
    const b = Number(bytes);
    if (!b || b === 0) return "0 B";
    const k = 1024;
    const sizes = ["B", "KB", "MB", "GB", "TB"];
    const i = Math.floor(Math.log(b) / Math.log(k));
    return parseFloat((b / Math.pow(k, i)).toFixed(2)) + " " + sizes[i];
  };

  if (loading) return (
    <div className="min-h-screen bg-slate-950 flex items-center justify-center">
      <RefreshCw className="animate-spin text-amber-500" size={32} />
    </div>
  );

  return (
    <div className="min-h-screen bg-slate-950 p-6 lg:p-10 text-slate-200 relative pb-32 font-sans">
      <div className="max-w-6xl mx-auto">
        {/* Compact Nav */}
        <button
          onClick={() => navigate(`/analysis/${sessionId}`)}
          className="flex items-center gap-2 text-slate-500 hover:text-white transition-colors mb-8 text-xs font-bold uppercase tracking-widest group"
        >
          <ArrowLeft size={14} className="group-hover:-translate-x-1 transition-transform" />
          Back to Analysis
        </button>

        {/* Header - Professional Density */}
        <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 mb-10">
          <div>
            <h1 className="text-2xl font-black text-white flex items-center gap-3 tracking-tight">
              <FileWarning className="text-amber-500" size={24} /> Naming Anomalies
            </h1>
            <p className="text-slate-500 text-xs mt-1 leading-relaxed max-w-md">
              Review and fix inconsistent versioning patterns or files missing proper extensions.
            </p>
          </div>

          <div className="flex items-center gap-3">
             <button 
              onClick={() => setGroupSortOrder(prev => prev === 'asc' ? 'desc' : 'asc')}
              className="flex items-center gap-2 px-3 py-2 bg-slate-900 border border-slate-800 rounded-xl text-[10px] font-bold hover:bg-slate-800 transition-all active:scale-95"
            >
              {groupSortOrder === 'desc' ? <SortDesc size={14}/> : <SortAsc size={14}/>}
              Sort by Group Waste Size
            </button>

            <div className="bg-slate-900/40 border border-slate-800/60 rounded-xl p-3 flex items-center gap-3 min-w-[160px]">
              <div className="bg-amber-500/10 p-2 rounded-lg text-amber-500">
                <AlertCircle size={18} />
              </div>
              <div>
                <p className="text-[8px] font-black text-slate-500 uppercase tracking-tighter">Active Issues</p>
                <p className="text-lg font-mono font-black text-white leading-none mt-1">{processedGroups.length}</p>
              </div>
            </div>
          </div>
        </div>

        {processedGroups.length === 0 ? (
          <div className="text-center py-20 bg-slate-900/10 border border-dashed border-slate-800 rounded-3xl">
            <CheckCircle2 size={40} className="text-emerald-500/30 mx-auto mb-3" />
            <h3 className="text-lg font-bold text-white">Structure Optimized</h3>
            <p className="text-slate-600 text-xs mt-1">No naming anomalies detected.</p>
          </div>
        ) : (
          <div className="space-y-12">
            {processedGroups.map((group) => (
              <div key={group.id} className="group">
                {/* Group Meta */}
                <div className="flex justify-between items-end mb-3 px-1">
                  <div>
                    <div className="flex items-center gap-2.5">
                      <h3 className="text-base font-black text-slate-100 tracking-tight">{group.title}</h3>
                      <span className={`px-1.5 py-0.5 rounded-md text-[7px] font-black uppercase border ${
                        group.severity === 'high' ? 'border-rose-500/40 text-rose-500 bg-rose-500/5' : 'border-amber-500/40 text-amber-500 bg-amber-500/5'
                      }`}>
                        {group.severity}
                      </span>
                    </div>
                    <p className="text-slate-500 text-[10px] mt-0.5">
                      Suggested Pattern: <code className="text-slate-400 bg-slate-800/50 px-1 rounded">{group.suggestedPattern}</code>
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-[8px] font-bold text-slate-600 uppercase">Wastage Weight</p>
                    <p className="text-base font-mono font-bold text-amber-500 leading-none mt-0.5">{formatSize(group.totalSize)}</p>
                  </div>
                </div>

                {/* Compact Table */}
                <div className="bg-slate-900/40 border border-slate-800/50 rounded-2xl overflow-hidden shadow-2xl backdrop-blur-sm">
                  <table className="w-full text-left">
                    <thead>
                      <tr className="bg-slate-950/40 text-slate-500 text-[8px] uppercase font-black border-b border-slate-800/50">
                        <th className="px-5 py-3">File Information</th>
                        <th className="px-5 py-3">Path</th>
                        <th className="px-5 py-3 text-right">Size</th>
                        <th className="px-5 py-3 text-center">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/20">
                      {group.files.map((file) => (
                        <tr key={file.id} className={`hover:bg-amber-500/[0.015] transition-colors group/row ${selectedFiles.includes(file.id) ? "bg-amber-500/[0.04]" : ""}`}>
                          <td className="px-5 py-2.5">
                            <div className="flex items-center gap-3">
                              <input
                                type="checkbox"
                                checked={selectedFiles.includes(file.id)}
                                onChange={() => toggleFileSelection(file.id)}
                                className="w-3.5 h-3.5 rounded border-slate-700 bg-slate-800 text-amber-500 focus:ring-amber-500 cursor-pointer"
                              />
                              <span className="text-slate-200 text-xs font-semibold truncate max-w-[200px]">{file.fileName}</span>
                            </div>
                          </td>
                          <td className="px-5 py-2.5">
                            <p className="text-slate-600 text-[9px] font-mono truncate max-w-sm group-hover/row:text-slate-400 transition-colors">
                              {file.absolutePath}
                            </p>
                          </td>
                          <td className="px-5 py-2.5 text-right text-[10px] font-mono font-bold text-slate-400">
                            {formatSize(file.size)}
                          </td>
                          <td className="px-5 py-2.5 text-center">
                            <div className="flex items-center justify-center gap-1">
                              {/* RENAME BUTTON */}
                              <button
                                onClick={() => { 
                                  setTargetToRename(file); 
                                  setNewName(file.fileName);
                                  setShowRenameModal(true); 
                                }}
                                className="p-1.5 text-slate-600 hover:text-indigo-400 hover:bg-indigo-400/10 rounded-lg transition-all"
                                title="Rename File"
                              >
                                <Edit3 size={14} />
                              </button>
                              
                              {/* DELETE BUTTON */}
                              <button
                                onClick={() => { setTargetToDelete(file); setShowDeleteModal(true); }}
                                className="p-1.5 text-slate-600 hover:text-rose-500 hover:bg-rose-500/10 rounded-lg transition-all"
                                title="Delete File"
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

      {/* RENAME MODAL - Inline Implementation */}
      {showRenameModal && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm">
          <div className="bg-slate-900 border border-slate-800 w-full max-w-md rounded-3xl shadow-2xl overflow-hidden p-6">
            <h3 className="text-xl font-black text-white mb-2">Rename File</h3>
            <p className="text-slate-400 text-xs mb-6">Enter a new name for the inconsistent file.</p>
            
            <div className="space-y-4">
              <div className="bg-slate-950/50 p-3 rounded-2xl border border-slate-800">
                <p className="text-[8px] font-black text-slate-500 uppercase mb-1">Current Name</p>
                <p className="text-xs text-slate-300 truncate">{targetToRename?.fileName}</p>
              </div>

              <div className="relative">
                <input
                  autoFocus
                  type="text"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="Enter new name..."
                  className="w-full bg-slate-950 border border-slate-800 rounded-2xl px-4 py-3 text-sm text-white focus:outline-none focus:ring-2 focus:ring-indigo-500/50 transition-all"
                />
              </div>

              <div className="flex gap-3 mt-8">
                <button
                  onClick={() => setShowRenameModal(false)}
                  className="flex-1 px-4 py-3 rounded-2xl bg-slate-800 text-slate-300 text-xs font-bold hover:bg-slate-700 transition-all"
                >
                  Cancel
                </button>
                <button
                  disabled={isRenaming || !newName.trim() || newName === targetToRename?.fileName}
                  onClick={executeRename}
                  className="flex-1 px-4 py-3 rounded-2xl bg-indigo-600 text-white text-xs font-bold hover:bg-indigo-500 disabled:opacity-50 disabled:cursor-not-allowed transition-all flex items-center justify-center gap-2"
                >
                  {isRenaming ? <RefreshCw size={14} className="animate-spin" /> : <Check size={14} />}
                  Confirm Rename
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Sticky Bar - No changes, fits well */}
      {selectedFiles.length > 0 && (
        <DeleteStickyBar
          selectedCount={selectedFiles.length}
          onClear={() => setSelectedFiles([])}
          onDelete={() => { setTargetToDelete("bulk"); setShowDeleteModal(true); }}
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

export default NamingAnomaliesDetail;