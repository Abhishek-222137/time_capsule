import React, { useEffect, useState } from "react";
import { io } from "socket.io-client";
import { SocketContext } from "./SocketContext.js";

export const SocketProvider = ({ children }) => {
  const [socket, setSocket] = useState(null);
  const [activeSession,setActiveSession]=useState(null)

  // UI ke liye states
  const [status, setStatus] = useState("Idle"); // Scanning, Analyzing, Completed
  const [progressData, setProgressData] = useState(null);
  const [logs, setLogs] = useState([]); // Saare events ki list dikhane ke liye

  useEffect(() => {
    const newSocket = io("http://localhost:3000");

    newSocket.on("phase_started", (data) => {
      setStatus(`Phase: ${data.phase}...`);
      setLogs((prev) => [`Started ${data.phase}`, ...prev]);
    });
    newSocket.on("phase_completed", (data) => {
      setStatus(`Phase: ${data.phase}...`);
      setLogs((prev) => [`Started ${data.phase}`, ...prev]);
    });

    newSocket.on("scan_update", (data) => {
      setProgressData(data); // { filesScanned: 100, currentDir: '...' }
    });

    newSocket.on("scan_completed", () => {
      setStatus("Completed ✅");
      setLogs((prev) => ["All done!", ...prev]);
    });

    setSocket(newSocket);
    return () => newSocket.close();
  }, []);
  const joinSessionRoom = (data) => {
    const {sessionId,type}=data;
    if (socket) {
      if (activeSession) {
        socket.emit("leave_session", { sessionId: activeSession }); 
      }
      socket.emit("join_session", { sessionId,type }); 
      setActiveSession(sessionId);
    }
  };

  return (
    <SocketContext.Provider
      value={{ socket, joinSessionRoom, status, progressData, logs }}
    >
      {children}
    </SocketContext.Provider>
  );
};
