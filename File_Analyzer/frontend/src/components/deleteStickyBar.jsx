import React from 'react';
import { Trash2, X, Archive } from 'lucide-react';

const DeleteStickyBar = ({ 
  selectedCount, 
  onClear, 
  onDelete, 
  onArchive,    
  showArchive = false 
}) => {
  if (selectedCount === 0) return null;

  return (
    <div className="fixed bottom-8 left-1/2 -translate-x-1/2 bg-slate-900 border border-slate-800 text-white px-6 py-4 rounded-3xl flex items-center gap-6 z-40 shadow-2xl backdrop-blur-md">
      
      {/* Count */}
      <div className="flex items-center gap-2 border-r border-slate-800 pr-6">
        <span className="bg-white text-slate-900 w-6 h-6 rounded-full flex items-center justify-center text-[10px] font-black">
          {selectedCount}
        </span>
        <span className="text-[10px] font-black uppercase tracking-widest text-slate-400">Selected</span>
      </div>
      
      <div className="flex items-center gap-3">
        {/* ARCHIVE BUTTON */}
        {showArchive && (
          <button 
            onClick={onArchive}
            className="flex items-center gap-2 bg-indigo-600 hover:bg-indigo-500 px-4 py-2 rounded-xl text-[10px] font-black uppercase tracking-wide transition-all active:scale-95"
          >
            <Archive size={14} /> Archive Selected
          </button>
        )}

        {/* DELETE BUTTON */}
        <button 
          onClick={onDelete}
          className="flex items-center gap-2 bg-rose-600 hover:bg-rose-500 px-4 py-2 rounded-xl text-[10px] font-black uppercase tracking-wide transition-all active:scale-95"
        >
          <Trash2 size={14} /> Delete Selected
        </button>

        {/* CLEAR BUTTON */}
        <button onClick={onClear} className="text-slate-500 hover:text-white p-2 transition-colors ml-2">
          <X size={20} />
        </button>
      </div>
    </div>
  );
};

export default DeleteStickyBar;