import React, { useState } from "react";
import { FolderPlus, Activity, HardDrive,Maximize2  } from "lucide-react";
import { useSocket } from "../../hooks/useSocket";
import ScanModal from "./scanModal";
import { Link, useLocation } from "react-router-dom";
import ScanLogsModal from "./scanLogsModal";

const Navbar = () => {
  const location = useLocation();
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isLogsOpen, setIsLogsOpen] = useState(false);
  const [activeSessionId, setActiveSessionId] = useState(null);
  const [isMinimized, setIsMinimized] = useState(false);

  const handleScanStarted = (sessionId) => {
    setIsModalOpen(false);
    setActiveSessionId(sessionId);
    setIsLogsOpen(true);
    setIsMinimized(false);
  };
  const isHomePage = location.pathname === "/";

  return (
    <>
      <nav className="bg-slate-950 border-b border-slate-800 px-6 py-4 flex justify-between items-center sticky top-0 z-40">
        <Link to="/">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 bg-indigo-600 rounded flex items-center justify-center">
              <HardDrive size={20} className="text-white" />
            </div>
            <span className="text-white font-bold text-xl tracking-tight">
              FileSystem Analyzer
            </span>
          </div>
        </Link>

        <div className="flex items-center gap-3">
          {/* Active Scan Floating Indicator (Jab minimize ho) */}
          {isMinimized && isLogsOpen && (
            <button
              onClick={() => setIsMinimized(false)}
              className="flex items-center gap-2 bg-indigo-500/10 border border-indigo-500/30 px-4 py-2 rounded-full text-indigo-400 hover:bg-indigo-500/20 transition-all animate-pulse shadow-[0_0_15px_rgba(99,102,241,0.2)]"
            >
              <Activity size={16} />
              <span className="text-xs font-bold uppercase tracking-wider">
                Scan in Progress...
              </span>
              <Maximize2 size={14} className="ml-1" />
            </button>
          )}

          {isHomePage && (
            <button
              onClick={() => setIsModalOpen(true)}
              className="bg-indigo-600 text-white px-5 py-2 rounded-lg flex items-center gap-2 hover:bg-indigo-500 transition-colors font-medium shadow-lg shadow-indigo-500/20"
            >
              <FolderPlus size={18} /> New Scan
            </button>
          )}
        </div>
      </nav>

      {/* Modal Component Call */}
      <ScanModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        onSuccess={handleScanStarted}
      />
      <ScanLogsModal
        isOpen={isLogsOpen}
        isMinimized={isMinimized}
        onClose={() => {setIsLogsOpen(false);setIsMinimized(false);}}
        onMinimize={() => setIsMinimized(true)}
        sessionId={activeSessionId}
      />
    </>
  );
};

export default Navbar;
