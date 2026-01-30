import React, { useEffect, useState } from "react";
import axios from "axios";
import { useNavigate } from "react-router-dom";
import { Database, Search, RefreshCw } from "lucide-react";
import SessionCard from "../components/sessionCards";

const SessionHistory = () => {
  const [sessions, setSessions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState("");
  const navigate = useNavigate();

  const fetchSessions = async () => {
    setLoading(true);
    try {
      const response = await axios.get(
        "http://localhost:3000/api/getAllSessions",
      );
      const sessionsData = response.data.data;
      // Current Session IDs nikal lo
      const currentSessionIds = sessionsData.map((s) => s.id);

      //LocalStorage Cleanup Logic
      Object.keys(localStorage).forEach((key) => {
        // Agar key "tree_" se start ho rahi hai
        if (key.startsWith("tree_")) {
          const sessionIdFromKey = key.replace("tree_", "");

          // Agar ye ID backend wale data mein nahi hai, toh delete maar do
          if (!currentSessionIds.includes(sessionIdFromKey)) {
            console.log(
              `[Cleanup] Removing orphaned tree data for session: ${sessionIdFromKey}`,
            );
            localStorage.removeItem(key);
          }
        }
      });
      setSessions(sessionsData);
      const sessionsToTrack = sessionsData.map((session) => ({
        sessionId: session.id,
        updatedAt: session.updatedAt,
        localRootPaths: session.localRootPaths,
      }));
      localStorage.removeItem("allSessions");
      localStorage.setItem("allSessions", JSON.stringify(sessionsToTrack));

      console.log("[Storage] Session tracking initialized for polling.");
    } catch (error) {
      console.error("Error fetching sessions:", error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchSessions();
  }, []);

  const handleDeleteSession = async (sessionId) => {
    try {
      // Backend call to delete
      const response = await axios.delete(`http://localhost:3000/api/archival/session/${sessionId}`);
      
      if (response.data.success) {
        // 1. Update UI state (Instant removal)
        setSessions((prev) => prev.filter((s) => s.id !== sessionId));
        
        // 2. Clean up LocalStorage for this specific session
        localStorage.removeItem(`tree_${sessionId}`);
        
        console.log(`[Storage] Session ${sessionId} and its tree cleaned up.`);
      }
    } catch (error) {
      alert("Failed to delete session: " + (error.response?.data?.message || error.message));
    }
  };
  

  const filteredSessions = sessions.filter((s) =>
    s.scanName.toLowerCase().includes(searchTerm.toLowerCase()),
  );

  return (
    <div className="min-h-screen bg-slate-950 text-slate-200 p-6 lg:p-10">
      <div className="max-w-7xl mx-auto">
        {/* Header Section */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-10">
          <div>
            <h1 className="text-3xl font-bold text-white tracking-tight">
              History
            </h1>
            <p className="text-slate-400 mt-1 text-sm">
              Review your previous system analysis reports.
            </p>
          </div>

          <div className="flex items-center gap-3">
            <div className="relative">
              <Search
                className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500"
                size={18}
              />
              <input
                type="text"
                placeholder="Search scans..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="bg-slate-900 border border-slate-800 rounded-xl pl-10 pr-4 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/50 w-full md:w-64 transition-all"
              />
            </div>
            <button
              onClick={fetchSessions}
              className="p-2.5 bg-slate-900 border border-slate-800 rounded-xl hover:bg-slate-800 text-slate-400 hover:text-white transition-all"
            >
              <RefreshCw size={18} className={loading ? "animate-spin" : ""} />
            </button>
          </div>
        </div>

        {/* Content Section */}
        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {[1, 2, 3].map((i) => (
              <div
                key={i}
                className="h-64 bg-slate-900/50 animate-pulse rounded-2xl border border-slate-800"
              ></div>
            ))}
          </div>
        ) : filteredSessions.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {filteredSessions.map((session) => (
              <SessionCard
                key={session.id}
                session={session}
                onDelete={handleDeleteSession}
                onClick={(id) =>
                  navigate(`/analysis/${id}`, {
                    state: { sessionData: session },
                  })
                }
              />
            ))}
          </div>
        ) : (
          <div className="flex flex-col items-center justify-center py-20 bg-slate-900/30 border-2 border-dashed border-slate-800 rounded-3xl">
            <Database size={48} className="text-slate-700 mb-4" />
            <h3 className="text-xl font-semibold text-slate-300">
              No reports found
            </h3>
            <p className="text-slate-500 mt-2">
              Try a different search or start a new analysis.
            </p>
          </div>
        )}
      </div>
    </div>
  );
};

export default SessionHistory;
