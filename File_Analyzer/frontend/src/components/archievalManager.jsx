import React, { useState, useEffect } from "react";
import { Archive, ChevronDown, ChevronUp, Loader, Info } from "lucide-react";
import axios from "axios";

const ArchivalManager = ({
  sessionId,
  formatSize,
  isExpanded,
  onToggle,
  setArchivalData,
}) => {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  useEffect(() => {
    fetchArchivalCandidates();
  }, [sessionId]);

  const fetchArchivalCandidates = async () => {
    try {
      setLoading(true);
      setError(false);
      const res = await axios.get(`http://localhost:3000/api/archival/candidates/${sessionId}`);
      setData(res.data);
      if (typeof setArchivalData === "function") setArchivalData(res.data);
    } catch (err) {
      console.error("Failed to fetch archives:", err);
      setError(true);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      onClick={!loading && !error ? onToggle : undefined}
      className={`cursor-pointer p-6 rounded-3xl border h-full transition-all duration-300 ${
        isExpanded
          ? "bg-emerald-900/30 border-emerald-500 "
          : "bg-slate-900/40 border-slate-800 hover:border-slate-700"
      }`}
    >
      <div className="flex justify-between items-center mb-4">
        <div className="p-2 rounded-xl bg-emerald-500/20 text-emerald-400">
          <Archive size={18} />
        </div>
        {!loading && !error && (
          isExpanded ? <ChevronUp size={16} className="text-slate-300" /> : <ChevronDown size={16} className="text-slate-300" />
        )}
      </div>

      <h3 className="text-slate-400 font-bold text-xs uppercase tracking-wider">Archival</h3>

      {loading ? (
        <div className="mt-4 flex items-center gap-2 text-slate-500"><Loader size={16} className="animate-spin" /></div>
      ) : error ? (
        <div className="mt-4 text-rose-400 text-xs">Failed to load</div>
      ) : (
        <>
          <p className="text-2xl font-bold text-white mt-1">{data?.count || 0}</p>
          <p className="text-[10px] text-emerald-500 font-mono mt-2 bg-emerald-950/40 w-fit px-2 py-0.5 rounded-md uppercase">
            Save: {formatSize(data?.totalSizeToFree || 0)}
          </p>
        </>
      )}
    </div>
  );
};

export default ArchivalManager;