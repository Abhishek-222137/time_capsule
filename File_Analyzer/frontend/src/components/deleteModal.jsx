import React from 'react';
import { AlertTriangle, Trash2, RefreshCw, X, Archive, FolderArchive } from 'lucide-react';

const DeleteConfirmationModal = ({ isOpen, onClose, onConfirm, isDeleting, count, mode = "delete" }) => {
  if (!isOpen) return null;

  const isArchive = mode === "archive";

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm animate-in fade-in duration-200">
      <div className="bg-slate-900 border border-slate-800 rounded-3xl p-8 max-w-sm w-full shadow-2xl">
        <div className="flex justify-between items-start mb-6">
          {/* Dynamic Icon based on mode */}
          <div className={`${isArchive ? 'bg-amber-500/20 text-amber-500' : 'bg-rose-500/20 text-rose-500'} w-12 h-12 rounded-2xl flex items-center justify-center`}>
            {isArchive ? <Archive size={24} /> : <AlertTriangle size={24} />}
          </div>
          <button onClick={onClose} className="text-slate-500 hover:text-white transition-colors">
            <X size={24} />
          </button>
        </div>

        {/* Dynamic Title and Description */}
        <h3 className="text-xl font-bold text-white mb-2">
          {isArchive ? "Confirm Archival" : "Confirm Deletion"}
        </h3>
        <p className="text-slate-400 text-sm mb-8">
          {isArchive 
            ? `You are about to archive `
            : `You are about to remove `
          }
          <span className="text-white font-bold">{count}</span> file(s). 
          {isArchive 
            ? " They will be moved to the compressed vault." 
            : " This action cannot be easily undone."}
        </p>
        
        <div className="flex flex-col gap-3">
          {/* Primary Action Button */}
          {isArchive ? (
            // ARCHIVE MODE BUTTONS
            <button 
              disabled={isDeleting} 
              onClick={() => onConfirm('vault')} // Method can be 'vault'
              className="w-full bg-amber-600 hover:bg-amber-500 text-white py-3 rounded-2xl font-bold transition-all flex items-center justify-center gap-2 disabled:opacity-50"
            >
              {isDeleting ? <RefreshCw className="animate-spin" size={18} /> : <FolderArchive size={18} />} 
              Move to Vault
            </button>
          ) : (
            // DELETE MODE BUTTONS (Preserving your exact logic)
            <>
              <button 
                disabled={isDeleting} 
                onClick={() => onConfirm('trash')} 
                className="w-full bg-slate-800 hover:bg-slate-700 text-white py-3 rounded-2xl font-bold transition-all flex items-center justify-center gap-2"
              >
                {isDeleting ? <RefreshCw className="animate-spin" size={18} /> : <Trash2 size={18} />} 
                Move to Trash
              </button>
              
              <button 
                disabled={isDeleting} 
                onClick={() => onConfirm('permanent')} 
                className="w-full bg-rose-600 hover:bg-rose-500 text-white py-3 rounded-2xl font-bold transition-all disabled:opacity-50"
              >
                Permanent Delete
              </button>
            </>
          )}

          <button 
            onClick={onClose} 
            className="w-full text-slate-500 py-2 text-sm hover:text-slate-300 transition-colors"
          >
            Cancel
          </button>
        </div>
      </div>
    </div>
  );
};

export default DeleteConfirmationModal;