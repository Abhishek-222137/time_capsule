import React, { useEffect, useState } from "react";
import { useParams, useNavigate, useLocation } from "react-router-dom";
import {
  Copy,
  Image as ImageIcon,
  AlertCircle,
  Trash2,
  ChevronRight,
  Info,
  ArrowLeft,
} from "lucide-react";
import axios from "axios";
import AnalyticsDashboard from "../components/analyticsDashboard";
import OptimizationUI from "../components/optimizationUI";
import { useSocket } from "../../hooks/useSocket";
import { useSessionTree } from "../../hooks/sessionTreeSync";
import FileExplorerGrid from "../components/fileExplorerGrid";

const AnalysisOverview = () => {
  const { socket, joinSessionRoom } = useSocket();
  const [currentPath, setCurrentPath] = useState([]);
  const { sessionId } = useParams();
  const navigate = useNavigate();
  const [mainAnalysisData,setMainAnalysisData]=useState(null);
  const [session, setSession] = useState(null);
  const [loading, setLoading] = useState(true);
  const location = useLocation();
  const scrollContainerRef = React.useRef(null);

  useEffect(() => {
    if (location.state?.prevPath) {
      setCurrentPath(location.state.prevPath);
    }
    
    // Restore scroll position from sessionStorage (when coming back from detail pages)
    const savedScrollPos = sessionStorage.getItem(`scroll_${sessionId}`);
    if (savedScrollPos && scrollContainerRef.current) {
      // Restore immediately on next render
      setTimeout(() => {
        if (scrollContainerRef.current) {
          scrollContainerRef.current.scrollTop = parseInt(savedScrollPos);
          sessionStorage.removeItem(`scroll_${sessionId}`);
        }
      }, 50);
    }
  }, [location, sessionId]);

  const [path, setPath] = useState("");

  const { tree, refetch } = useSessionTree(sessionId, setLoading);

  const handleAnalysisNavigation = async (card) => {
    setLoading(true);
    // Save scroll position to sessionStorage before navigating away
    if (scrollContainerRef.current) {
      sessionStorage.setItem(`scroll_${sessionId}`, scrollContainerRef.current.scrollTop.toString());
    }
    try {
      const parentId = path || session?.localRootPaths[0];
      console.log(path);
      let response;
      if (path === null) {
        console.log("calling for home analysisi page");
        
        response = await axios.get(
          `http://localhost:3000/api/scaninfo/complete/analysis/${card.id}/${sessionId}`,
        );
      }
      else if (path) {
        response = await axios.get(
          `http://localhost:3000/api/scaninfo/analysis/${card.id}`,
          {
            params: {
              sessionId: sessionId,
              parentId: parentId,
            },
          },
        );
      }

      navigate(card.path, {
        state: {
          analysisData: response.data,
          currentFolder: parentId,
          savedBreadcrumbs: currentPath,
        },
      });
      console.log(response.data);
    } catch (err) {
      console.error("Contextual analysis failed", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (socket) {
      joinSessionRoom({ sessionId, type: "Incremental" });
    }
    const fetchSessionDetails = async () => {
      try {
        console.log("inside fetching session detail");

        const res = await axios.get(
          `http://localhost:3000/api/scan/session/${sessionId}`,
        );
        setSession(res.data.data);
        console.log(res.data.data);
      } catch (err) {
        console.error("Error fetching session info", err.message);
      } finally {
        setLoading(false);
      }
    };
    if (sessionId) {
      fetchSessionDetails();
    }
    return () => {};
  }, [sessionId, socket]);

  const analysisCards = [
    {
      id: "exact",
      title: "Exact Duplicates",
      desc: "Identical files based on SHA256 hashing. Safe to delete.",
      icon: <Copy size={24} className="text-indigo-500" />,
      color: "indigo",
      path: `/analysis/${sessionId}/duplicates`,
    },
    {
      id: "near",
      title: "Near Duplicates",
      desc: "Visually similar documents,images and media. Might be resized or compressed.",
      icon: <ImageIcon size={24} className="text-sky-500" />,
      color: "sky",
      path: `/analysis/${sessionId}/near-duplicates`,
    },
    {
      id: "anomalies",
      title: "Naming Anomalies",
      desc: "Files with missing extensions, weird versioning (v1, final).",
      icon: <AlertCircle size={24} className="text-amber-500" />,
      color: "amber",
      path: `/analysis/${sessionId}/anomalies`,
    },
    {
      id: "inefficiencies",
      title: "Storage Inefficiencies",
      desc: "System noise, large unused files, and misplaced media.",
      icon: <Trash2 size={24} className="text-rose-500" />,
      color: "rose",
      path: `/analysis/${sessionId}/inefficiencies`,
    },
  ];

  if (loading)
    return (
      <div className="p-10 text-white animate-pulse">
        Loading analysis overview...
      </div>
    );

  return (
    <div className="min-h-screen bg-slate-950 p-6 lg:p-10">
      <div className="max-w-6xl mx-auto">
        {/* Header Section */}
        <button
          onClick={() => navigate("/")}
          className="flex items-center gap-2 text-slate-500 hover:text-white transition-colors mb-6 group"
        >
          <ArrowLeft
            size={18}
            className="group-hover:-translate-x-1 transition-transform"
          />{" "}
          Back to History
        </button>

        <div className="bg-slate-900/40 border border-slate-800 rounded-3xl p-8 mb-10 flex flex-col md:flex-row justify-between items-start md:items-center gap-6">
          <div>
            <h1 className="text-2xl font-bold text-white mb-2">
              {session?.scanName}
            </h1>
            <p className="text-xl font-bold text-white mb-2">
              Path-
              {JSON.parse(session?.localRootPaths || "[]")[0]?.replace(
                "/scan_data/",
                "C:\\Users\\abhis\\Desktop\\",
              )}
            </p>
            <p className="text-slate-400 font-mono text-xs flex items-center gap-2">
              <Info size={14} /> ID: {sessionId}
            </p>
          </div>
          <div className="flex gap-4">
            <div className="bg-slate-950 px-5 py-3 rounded-2xl border border-slate-800 text-center">
              <p className="text-slate-500 text-[10px] uppercase font-black mb-1">
                Total Files & Folders
              </p>
              <p className="text-white text-xl font-bold tracking-tight">
                {session?.totalItems}
              </p>
            </div>
            <div className="bg-slate-950 px-5 py-3 rounded-2xl border border-slate-800 text-center">
              <p className="text-slate-500 text-[10px] uppercase font-black mb-1">
                Total Size
              </p>
              <p className="text-white text-xl font-bold tracking-tight">
                {session?.totalSize
                  ? (Number(session.totalSize) / (1024 * 1024)).toFixed(2)
                  : 0}{" "}
                MB
              </p>
            </div>
          </div>
        </div>

        {/* Analytics Section (The new component) */}
        <h2 className="text-slate-500 text-xs font-bold uppercase tracking-[0.2em] mb-6 text-center">
          Data Insights
        </h2>
        <AnalyticsDashboard sessionId={sessionId} />

        {/* Optimization Section */}
        <OptimizationUI sessionId={sessionId} setMainAnalysisData={setMainAnalysisData} />

        {/* File explorer */}
        <div className="flex flex-col lg:flex-row gap-6 mt-8 h-auto lg:h-[calc(100vh-200px)] min-h-[600px] w-full max-w-full overflow-hidden">
          {/* LEFT SIDE: File Explorer */}
          <div className="w-full lg:w-[70%] flex flex-col h-[450px] lg:h-full bg-slate-900/50 border border-slate-800 rounded-3xl p-4 lg:p-6 overflow-hidden">
            <h2 className="text-slate-500 text-[10px] lg:text-xs font-bold uppercase tracking-[0.2em] mb-4 shrink-0">
              File System Explorer
            </h2>

            {/* Actual Scrollable Area */}
            <div ref={scrollContainerRef} className="flex-1 overflow-y-auto scrollbar-hide scroll-smooth">
              <FileExplorerGrid
                tree={tree}
                refetch={refetch}
                loading={loading}
                pathSetter={setPath}
                currentPath={currentPath}
                setCurrentPath={setCurrentPath}
              />
            </div>
          </div>

          {/* RIGHT SIDE: Analysis Modules */}
          <div className="w-full lg:w-[30%] flex flex-col h-[400px] lg:h-full overflow-hidden">
            <h2 className="text-slate-500 text-[10px] lg:text-xs font-bold uppercase tracking-[0.2em] mb-4 shrink-0">
              Analysis Modules
            </h2>

            {/* Scrollable list for modules */}
            <div className="flex-1 overflow-y-auto scrollbar-hide space-y-3 pb-10">
              {analysisCards.map((card) => (
                <div
                  key={card.id}
                  onClick={() => handleAnalysisNavigation(card)}
                  className="bg-slate-900 border border-slate-800 p-4 rounded-2xl hover:border-indigo-500/50 transition-all cursor-pointer group relative overflow-hidden shrink-0 active:scale-95"
                >
                  {/* Subtle Glow */}
                  <div
                    className={`absolute -right-8 -top-8 w-20 h-20 bg-${card.color}-500/10 blur-2xl rounded-full`}
                  ></div>

                  <div className="flex items-center gap-4 relative z-10">
                    <div className="p-2.5 bg-slate-950 rounded-xl border border-slate-800 text-indigo-500">
                      {React.cloneElement(card.icon, { size: 18 })}
                    </div>
                    <div className="flex-1 min-w-0">
                      <h3 className="text-xs font-bold text-white truncate">
                        {card.title}
                      </h3>
                      <p className="text-slate-400 text-[10px] truncate">
                        {card.desc}
                      </p>
                    </div>
                    <ChevronRight size={14} className="text-slate-600" />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default AnalysisOverview;
