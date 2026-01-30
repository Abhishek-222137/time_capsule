import React, { useState, useEffect } from "react";
import axios from "axios";
import { X, Play, HardDrive, Globe, FolderPlus, Loader2 } from "lucide-react";
import { useSocket } from "../../hooks/useSocket";

const ScanModal = ({ isOpen, onClose, onSuccess }) => {
  const { socket, joinSessionRoom } = useSocket();
  const [scanType, setScanType] = useState("local");
  const [accounts, setAccounts] = useState([]);
  const [loading, setLoading] = useState(false);
  const [folderSelecting, setFolderSelecting] = useState(false);
  const [formData, setFormData] = useState({
    name: "",
    path: "",
    accountId: "",
  });

  // Fetch G-Drive accounts when needed
  useEffect(() => {
    if (isOpen && scanType === "gdrive") {
      axios
        .get("/api/external-accounts")
        .then((res) => setAccounts(res.data))
        .catch((err) => console.error("Error fetching accounts:", err));
    }
  }, [isOpen, scanType]);

  const startScan = async () => {
    setLoading(true);
    try {
      const payload = {
        scanName: formData.name,
        sources: [scanType],
        localPaths: scanType === "local" ? [formData.path] : [],
        driveIds: scanType === "gdrive" ? [formData.accountId] : [],
      };

      // API Call
      const response = await axios.post(
        "http://localhost:3000/api/scan/start",
        payload,
      );
      const { sessionId, success } = response.data;
      console.log(response.data);

      // Socket Join & Listeners
      if (socket && success) {
        joinSessionRoom({ sessionId, type: "Scan" });
        onSuccess(sessionId);
      }

      setFormData({ name: "", path: "", accountId: "" });
      onClose();
    } catch (err) {
      console.error("Scan failed:", err.response?.data || err.message);
      alert("Failed to start scan.");
    } finally {
      // if (socket) {
      //   socket.emit("leave_session", {
      //     sessionId,
      //     type: "Full",
      //   });

      //   socket.off("file_added");
      //   socket.off("scan_update");
      // }
      setLoading(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4 " >
      <div className="bg-slate-900 border border-slate-700 w-full max-w-md rounded-2xl shadow-2xl overflow-hidden animate-in zoom-in-95 duration-200">
        {/* Header */}
        <div className="p-4 border-b border-slate-800 flex justify-between items-center bg-slate-900/50">
          <h2 className="text-xl font-bold text-white">Setup Analysis</h2>
          <button
            onClick={onClose}
            className="text-slate-400 hover:text-white transition-colors"
          >
            <X size={20} />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 space-y-6">
          {/* Scan Identity */}
          <div>
            <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wider mb-2">
              Scan Identity <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              placeholder="e.g., Weekly System Audit"
              className="w-full bg-slate-950 border border-slate-700 rounded-xl px-4 py-1 text-white focus:ring-2 focus:ring-indigo-500/50 outline-none transition-all"
              value={formData.name}
              required={true}
              onChange={(e) =>
                setFormData({ ...formData, name: e.target.value })
              }
            />
          </div>

          {/* Source Toggle */}
          <div>
            <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wider mb-2">
              Analysis Source <span className="text-red-500">*</span>
            </label>
            <div className="grid grid-cols-2 gap-2 bg-slate-950 p-1 rounded-xl border border-slate-800">
              <button
                onClick={() => setScanType("local")}
                className={`flex items-center justify-center gap-2 py-1 rounded-lg font-medium transition-all ${scanType === "local" ? "bg-slate-800 text-white" : "text-slate-500"}`}
              >
                <HardDrive size={16} /> Local
              </button>
              {/* <button
                onClick={() => setScanType("gdrive")}
                className={`flex items-center justify-center gap-2 py-2.5 rounded-lg font-medium transition-all ${scanType === "gdrive" ? "bg-slate-800 text-white" : "text-slate-500"}`}
              >
                <Globe size={16} /> G-Drive
              </button> */}
            </div>
          </div>

          {/* Dynamic Inputs */}
          <div className="min-h-25">
            {scanType === "local" ? (
              <div className="space-y-3 animate-in fade-in slide-in-from-top-2">
                <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wider">
                  Folder Path (Relative to Desktop){" "}
                  <span className="text-red-500">*</span>
                </label>

                {/* Manual Input with Docker Context */}
                <div className="flex items-center bg-slate-950 border border-slate-800 rounded-xl px-4 py-3 focus-within:border-indigo-500">
                  <span className="text-slate-600 font-mono text-xs mr-1">
                    C:\Users\abhis\Desktop\
                  </span>
                  <input
                    type="text"
                    required
                    placeholder="my-folder\project"
                    className="flex-1 bg-transparent text-white font-mono text-sm outline-none"
                    value={formData.path}
                    onChange={(e) =>
                      setFormData({ ...formData, path: e.target.value })
                    }
                  />
                </div>

                <div className="flex items-center gap-2 py-2">
                  <div className="h-px bg-slate-800 flex-1"></div>
                  <span className="text-[10px] text-slate-600 font-bold">
                    OR
                  </span>
                  <div className="h-px bg-slate-800 flex-1"></div>
                </div>

                {/* Hidden File Input for Folder Selection */}
                <input
                  type="file"
                  id="folder-select"
                  webkitdirectory="true"
                  className="hidden"
                  onChange={(e) => {
                    const files = e.target.files;
                    if (!files || files.length === 0) return;

                    // Confirmation modal ke bajaye seedha feedback do
                    setFolderSelecting(true);

                    // setTimeout isliye taaki UI render ho sake
                    setTimeout(() => {
                      const rootName =
                        files[0].webkitRelativePath.split("/")[0];
                      setFormData({ ...formData, path: rootName });

                      // Memory release
                      e.target.value = "";
                      setFolderSelecting(false);
                    }, 100);
                  }}
                />

                <label
                  htmlFor="folder-select"
                  className={`w-full flex items-center justify-center gap-2 py-3 border border-dashed rounded-xl text-xs transition-all bg-slate-950/50 cursor-pointer 
    ${folderSelecting ? "border-amber-500 text-amber-500 animate-pulse" : "border-slate-700 text-slate-400 hover:text-white hover:border-indigo-500"}`}
                >
                  {folderSelecting ? (
                    <>
                      <Loader2 className="animate-spin" size={16} /> Reading
                      Heavy Folder Metadata...
                    </>
                  ) : (
                    <>
                      <FolderPlus size={16} /> Select Folder via Explorer
                    </>
                  )}
                </label>

                {/* Ek choti tip user ke liye */}
                <p className="text-[10px] text-slate-500 mt-2 px-1">
                  <span className="text-amber-500/80 font-bold">Pro Tip:</span>{" "}
                  If folder have more than 10k files or it is too large (like node_modules), type the path
                  manually.
                </p>
              </div>
            ) : (
              <div className="animate-in fade-in slide-in-from-top-2">
                <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wider mb-2">
                  Google Account
                </label>
                <select
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-3 text-white outline-none focus:border-indigo-500"
                  value={formData.accountId}
                  onChange={(e) =>
                    setFormData({ ...formData, accountId: e.target.value })
                  }
                >
                  <option value="">Choose an account...</option>
                  {accounts.map((acc) => (
                    <option key={acc.id} value={acc.id}>
                      {acc.userEmail}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="p-4 bg-slate-900/50 border-t border-slate-800">
          <button
            onClick={startScan}
            disabled={
              loading ||
              !formData.name ||
              (scanType === "local" ? !formData.path : !formData.accountId)
            }
            className="w-full bg-indigo-600 hover:bg-indigo-500 text-white font-bold py-2 rounded-xl flex items-center justify-center gap-2 disabled:opacity-30 disabled:cursor-not-allowed transition-all shadow-lg shadow-indigo-600/20"
          >
            {loading ? (
              "Initializing..."
            ) : (
              <>
                <Play size={18} fill="currentColor" /> Initialize Scan
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};

export default ScanModal;
