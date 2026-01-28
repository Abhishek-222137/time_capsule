import React, { useState, useMemo, useEffect } from "react";
import {
  Folder,
  ChevronLeft,
  Search,
  RefreshCw,
  HardDrive,
  FileText,
  Tag,
  FileType, // Naya icon import kiya
} from "lucide-react";

const FileExplorerGrid = ({
  tree,
  refetch,
  loading,
  pathSetter,
  currentPath,
  setCurrentPath,
}) => {
  const [searchTerm, setSearchTerm] = useState("");
  const [filterExt, setFilterExt] = useState("all");
  const [filterTag, setFilterTag] = useState("all");
  const [filterSize, setFilterSize] = useState("all");
  const [filterType, setFilterType] = useState("all"); // Naya state for File Type

  useEffect(() => {
    const activeFolderId =
      currentPath.length > 0 ? currentPath[currentPath.length - 1].id : null;
    pathSetter(activeFolderId);
  }, [currentPath, pathSetter]);

  const getAllChildNodes = (nodes) => {
    let results = [];
    if (!nodes) return results;
    nodes.forEach((node) => {
      results.push(node);
      if (node.children && node.children.length > 0) {
        results = results.concat(getAllChildNodes(node.children));
      }
    });
    return results;
  };

  const currentItemsRaw = useMemo(() => {
    let items = tree || [];
    currentPath.forEach((folder) => {
      const found = items.find((node) => node.id === folder.id);
      items = found ? found.children : [];
    });
    return items;
  }, [tree, currentPath]);

  // Dropdown Options Helpers (Common pool for all filters)
  const allNodesInPool = useMemo(() => getAllChildNodes(currentItemsRaw), [currentItemsRaw]);

  const extensions = useMemo(
    () => [...new Set(allNodesInPool.map((i) => i.extension).filter(Boolean))],
    [allNodesInPool]
  );

  const allTags = useMemo(
    () => [
      "all",
      ...new Set(allNodesInPool.flatMap((i) => (i.tags ? JSON.parse(i.tags) : []))),
    ],
    [allNodesInPool]
  );

  // Naya Helper: Unique File Types extract karne ke liye
  const allFileTypes = useMemo(
    () => [...new Set(allNodesInPool.map((i) => i.fileType).filter(Boolean))],
    [allNodesInPool]
  );

  const filteredItems = useMemo(() => {
    const isFilteringActive =
      searchTerm ||
      filterExt !== "all" ||
      filterTag !== "all" ||
      filterSize !== "all" ||
      filterType !== "all";

    const pool = isFilteringActive ? allNodesInPool : currentItemsRaw;

    return pool.filter((item) => {
      const matchesSearch = item.fileName
        .toLowerCase()
        .includes(searchTerm.toLowerCase());
      const matchesExt = filterExt === "all" || item.extension === filterExt;
      
      // Updated: File Type Filter Logic
      const matchesType = filterType === "all" || item.fileType === filterType;

      const itemTags = item.tags ? JSON.parse(item.tags) : [];
      const matchesTag = filterTag === "all" || itemTags.includes(filterTag);

      const sizeInMB = Number(item.size) / (1024 * 1024);
      let matchesSize = true;
      if (filterSize === "small") matchesSize = sizeInMB < 1;
      if (filterSize === "medium") matchesSize = sizeInMB >= 1 && sizeInMB < 100;
      if (filterSize === "large") matchesSize = sizeInMB >= 100;

      return (
        matchesSearch && matchesExt && matchesTag && matchesSize && matchesType
      );
    });
  }, [
    allNodesInPool,
    currentItemsRaw,
    searchTerm,
    filterExt,
    filterTag,
    filterSize,
    filterType,
  ]);

  const formatSize = (bytes) => {
    const s = Number(bytes);
    if (s >= 1073741824) return (s / 1073741824).toFixed(1) + " GB";
    if (s >= 1048576) return (s / 1048576).toFixed(1) + " MB";
    return (s / 1024).toFixed(1) + " KB";
  };

  return (
    <div className="w-full bg-slate-900/40 border border-slate-800 rounded-3xl overflow-hidden mt-10">
      <div className="p-4 border-b border-slate-800 space-y-4 bg-slate-900/60 overflow-x-auto">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <button
              onClick={() => setCurrentPath(currentPath.slice(0, -1))}
              disabled={currentPath.length === 0}
              className="p-2 hover:bg-slate-800 rounded-xl disabled:opacity-30 transition-all text-slate-400"
            >
              <ChevronLeft size={20} />
            </button>
            <div className="flex items-center gap-1 text-sm font-medium text-slate-300">
              <HardDrive size={14} className="text-indigo-500" />
              <span>Root</span>
              {currentPath.map((folder) => (
                <span key={folder.id} className="flex items-center">
                  <span className="mx-1 text-slate-600">/</span>
                  <span className="text-indigo-400">{folder.fileName}</span>
                </span>
              ))}
            </div>
          </div>
          <button
            onClick={refetch}
            className="p-2 hover:bg-slate-800 rounded-lg text-slate-500 hover:text-indigo-400"
          >
            <RefreshCw size={16} className={loading ? "animate-spin" : ""} />
          </button>
        </div>

        {/* Filters Grid */}
        <div className="flex flex-wrap gap-3">
          <div className="relative flex-1 min-w-[200px]">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-white" />
            <input
              placeholder="Deep search in this folder..."
              className="bg-slate-950 border border-slate-800 text-white rounded-lg pl-9 pr-3 py-2 text-xs outline-none w-full focus:ring-1 focus:ring-indigo-500"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
          </div>

          {/* NEW: Filter by File Type Select */}
          <select
            value={filterType}
            onChange={(e) => setFilterType(e.target.value)}
            className="bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-slate-400 outline-none focus:ring-1 focus:ring-indigo-500 cursor-pointer hover:border-slate-700 transition-colors"
          >
            <option value="all">Any Type</option>
            {allFileTypes.map((type) => (
              <option key={type} value={type}>
                {type.charAt(0).toUpperCase() + type.slice(1)}
              </option>
            ))}
          </select>

          <select
            value={filterTag}
            onChange={(e) => setFilterTag(e.target.value)}
            className="bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-slate-400 outline-none focus:ring-1 focus:ring-indigo-500 cursor-pointer hover:border-slate-700 transition-colors"
          >
            <option value="all">Any Tag</option>
            {allTags.filter((tag) => tag !== "all").map((tag) => (
              <option key={tag} value={tag}>
                {tag.charAt(0).toUpperCase() + tag.slice(1)}
              </option>
            ))}
          </select>

          <select
            onChange={(e) => setFilterExt(e.target.value)}
            className="bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-slate-400 outline-none focus:ring-1 focus:ring-indigo-500"
          >
            <option value="all">Any Extension</option>
            {extensions.map((ext) => (
              <option key={ext} value={ext}>{ext.toUpperCase()}</option>
            ))}
          </select>

          <select
            onChange={(e) => setFilterSize(e.target.value)}
            className="bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-slate-400 outline-none focus:ring-1 focus:ring-indigo-500"
          >
            <option value="all">Any Size</option>
            <option value="small">&lt; 1MB</option>
            <option value="medium">1MB - 100MB</option>
            <option value="large">&gt; 100MB</option>
          </select>
        </div>
      </div>

      {/* Grid Content */}
      <div className="p-4 sm:p-6 w-full h-full overflow-y-auto no-scrollbar min-h-[400px]">
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6 gap-4 items-start">
          {filteredItems.map((item) => {
            const itemTags = item.tags ? JSON.parse(item.tags) : [];
            const isFilteringActive = searchTerm || filterExt !== "all" || filterTag !== "all" || filterSize !== "all" || filterType !== "all";

            return (
              <div
                key={item.id}
                onClick={() => {
                  if (item.isFolder) {
                    setCurrentPath([...currentPath, item]);
                    setSearchTerm("");
                  }
                }}
                className="group flex flex-col items-center p-3 sm:p-4 rounded-2xl sm:rounded-3xl hover:bg-indigo-500/10 border border-slate-800/50 hover:border-indigo-500/40 cursor-pointer transition-all relative min-h-[100px] break-inside-avoid"
              >
                <span className="absolute top-2 right-2 text-[8px] px-1.5 py-0.5 rounded-full bg-slate-800 text-slate-400 group-hover:bg-indigo-500 group-hover:text-white transition-colors uppercase font-bold">
                  {item.fileType}
                </span>

                <div className="mb-3">
                  {item.isFolder ? (
                    <Folder size={35} className="text-indigo-500/80 fill-indigo-500/10 group-hover:scale-110 transition-transform" />
                  ) : (
                    <FileText size={35} className="text-slate-500 group-hover:scale-110 transition-transform" />
                  )}
                </div>

                <span className="text-xs text-slate-300 text-center font-medium truncate w-full px-1 sm:px-2" title={item.fileName}>
                  {item.fileName}
                </span>

                {isFilteringActive && (
                  <span className="text-[8px] sm:text-[9px] text-indigo-400/70 break-all text-center w-full px-1 sm:px-2 mt-1 italic" title={item.absolutePath}>
                    {item.absolutePath}
                  </span>
                )}

                <div className="flex flex-col items-center mt-auto gap-1 sm:gap-1.5 w-full">
                  <span className="text-[9px] sm:text-[10px] text-slate-500 font-mono">
                    {item.isFolder ? `${item.children?.length || 0} items` : formatSize(item.size)}
                  </span>

                  {itemTags.length > 0 && (
                    <div className="flex flex-wrap justify-center gap-0.5 sm:gap-1 mt-0.5 sm:mt-1">
                      {itemTags.slice(0, 2).map((tag, idx) => (
                        <span key={idx} className="flex items-center gap-0.5 text-[7px] sm:text-[8px] bg-indigo-500/20 text-indigo-400 px-1 sm:px-1.5 py-0.5 rounded-md border border-indigo-500/20 whitespace-nowrap">
                          <Tag size={8} /> {tag}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};

export default FileExplorerGrid;