import React, { useState, useEffect, useRef } from "react";
import { X, Loader2, CheckCircle2, AlertCircle, FileText, Minus } from "lucide-react";
import { useSocket } from "../../hooks/useSocket";
import { useNavigate } from "react-router-dom";

const ScanLogsModal = ({ isOpen, isMinimized,onMinimize,onClose, sessionId }) => {
  const { socket } = useSocket();
  const navigate = useNavigate();
  const [logs, setLogs] = useState([]);
  const [status, setStatus] = useState("processing"); // processing, completed, failed
  const scrollRef = useRef(null);

  useEffect(() => {
    if (!socket || !sessionId || !isOpen) return;

    const handlePhaseStarted = (data) => {
      setLogs((prev) => [
        ...prev,
        {
          type: "info",
          message: `Starting phase: ${data.phase.replace("_", " ")}...`,
          time: new Date(),
        },
      ]);
    };

    const handlePhaseCompleted = (data) => {
      setLogs((prev) => [
        ...prev,
        {
          type: "success",
          message: `Finished ${data.phase.replace("_", " ")} phase.`,
          time: new Date(),
        },
      ]);
    };

    const handleScanStarted = (data) => {
      setStatus("Started");
      setLogs((prev) => [
        ...prev,
        {
          type: "started",
          message: `Finished ${data.phase.replace("_", " ")} phase.`,
          time: new Date(),
        },
      ]);
    };

    const handleScanCompleted = () => {
      setStatus("completed");
      setLogs((prev) => [
        ...prev,
        {
          type: "done",
          message: "Full System Scan Completed Successfully!",
          time: new Date(),
        },
      ]);
      setTimeout(() => {
        onClose();
        window.location.assign("/");
      }, 2000);
    };

    const handleScanError = (data) => {
      setStatus("failed");
      setLogs((prev) => [
        ...prev,
        { type: "error", message: `Error: ${data.message}`, time: new Date() },
      ]);
    };

    socket.on("phase_started", handlePhaseStarted);
    socket.on("phase_completed", handlePhaseCompleted);
    socket.on("scan_started", handleScanStarted);
    socket.on("scan_completed", handleScanCompleted);
    socket.on("scan_error", handleScanError);

    return () => {
      socket.off("phase_started");
      socket.off("phase_completed");
      socket.off("scan_started");
      socket.off("scan_completed");
      socket.off("scan_error");
    };
  }, [socket, sessionId, isOpen, onClose]);

  // Auto scroll to bottom
  useEffect(() => {
    if (scrollRef.current)
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
  }, [logs]);

  if (!isOpen) return null;

  return (
    <div className={`fixed inset-0 z-60 flex items-center justify-center bg-black/80 backdrop-blur-md p-4 
      ${(!isOpen || isMinimized) ? 'hidden' : 'flex'}`}>
      <div className="bg-slate-950 border border-slate-800 w-full max-w-2xl rounded-2xl shadow-2xl flex flex-col max-h-[80vh]">
        <div className="p-4 border-b border-slate-800 flex justify-between items-center bg-slate-900/30">
          <div className="flex items-center gap-3">
            {status === "processing" ? (
              <Loader2 className="animate-spin text-indigo-500" />
            ) : (
              <CheckCircle2 className="text-emerald-500" />
            )}
            <h2 className="text-lg font-bold text-white">Live Scan Log</h2>
          </div>
          <button
            onClick={onMinimize}
            className="p-2 hover:bg-slate-800 rounded-lg text-slate-400 hover:text-white transition-all group"
            title="Minimize to Background"
          >
            <Minus
              size={20}
              className="group-hover:scale-125 transition-transform"
            />
          </button>
        </div>

        <div
          ref={scrollRef}
          className="p-4 overflow-y-auto flex-1 font-mono text-xs space-y-2 bg-black/40"
        >
          {logs.map((log, i) => (
            <div
              key={i}
              className={`flex gap-3 ${log.type === "error" ? "text-red-400" : log.type === "success" ? "text-emerald-400" : log.type === "file" ? "text-slate-500" : "text-indigo-300"}`}
            >
              <span className="text-slate-700">
                [{log.time.toLocaleTimeString()}]
              </span>
              <span>{log.message}</span>
            </div>
          ))}
        </div>

        <div className="p-4 border-t border-slate-800 bg-slate-900/20 flex items-center justify-center">
          <div className="flex justify-between items-center">
            {status === "completed" && (
              <button
                onClick={onClose}
                className="bg-emerald-600 hover:bg-emerald-500 text-white px-6 py-2 rounded-lg text-sm font-bold transition-all"
              >
                View Results
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default ScanLogsModal;
