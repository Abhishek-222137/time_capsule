import React from "react";
import axios from "axios";
import {
  Globe,
  MapPin,
  Calendar,
  Timer,
  FileText,
  Download,
  Image as ImageIcon,
  Github,
  GitPullRequest
} from "lucide-react";

const api_url = import.meta.env.VITE_API_URL || "http://localhost:3000/api";

const DeliveredCapsuleCard = ({ capsule, onAuthError }) => {
  const handleDownload = async (downloadUrl, fileName) => {
    try {
      const response = await axios.get(`${api_url}${downloadUrl}`, {
        withCredentials: true,
        responseType: "blob",
      });

      const blob = new Blob([response.data], {
        type: response.headers["content-type"],
      });
      const url = window.URL.createObjectURL(blob);

      const link = document.createElement("a");
      link.href = url;
      link.setAttribute("download", fileName);
      document.body.appendChild(link);
      link.click();

      link.parentNode.removeChild(link);
      window.URL.revokeObjectURL(url);
    } catch (error) {
      console.error("Download Error:", error);
      if (error.response?.status === 401) {
        onAuthError();
      } else {
        alert("Something went wrong in downloading capsule!");
      }
    }
  };

  return (
    <div className="bg-white rounded-xl shadow-md border border-slate-200 overflow-hidden hover:border-indigo-400 transition-all duration-300">

      <div className="p-6">
        <div className="flex justify-between items-start mb-4">
          <h3 className="text-xl font-bold text-slate-800 capitalize leading-tight">
            {capsule.title}
          </h3>
          <span className="flex items-center gap-1 px-2 py-1 bg-indigo-50 text-blue-600 text-[10px] font-bold rounded-md uppercase">
            {capsule.triggerType === "LOCATION" && (
              <MapPin className="w-3 h-3" />
            )}
            {capsule.triggerType === "DATE_TIME" && (
              <Calendar className="w-3 h-3" />
            )}
            {capsule.triggerType === "CUSTOM" && <Globe className="w-3 h-3" />}
            {capsule.triggerType === "GITHUB_PR" && (
              <Github className="w-3 h-3" />
            )}
            {capsule.triggerType}
          </span>
        </div>

        {/* GitHub Success Content */}
        {capsule.triggerType === "GITHUB_PR" && (
          <div className="mb-4 p-3 bg-indigo-50 border border-indigo-100 rounded-lg flex items-center gap-3">
            <div className="bg-slate-700 p-2 rounded-md">
              <GitPullRequest className="w-4 h-4 text-white" />
            </div>
            <div>
              <p className="text-[11px] font-bold text-indigo-800 uppercase">
                Trigger Goal Met
              </p>
              <p className="text-sm text-indigo-600 font-medium">
                {capsule.Github.githubPrs} Pull Requests completed
              </p>
            </div>
          </div>
        )}

        <div className="space-y-4 mb-6">
          {capsule.decryptedContent?.map((item, idx) => (
            <div
              key={idx}
              className="bg-slate-50 rounded-lg p-3 border border-slate-100"
            >
              {item.type === "text" ? (
                <p className="text-slate-700 text-sm italic">"{item.text}"</p>
              ) : (
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2 overflow-hidden">
                    {item.mimeType?.startsWith("image/") ? (
                      <ImageIcon className="w-5 h-5 text-indigo-500" />
                    ) : (
                      <FileText className="w-5 h-5 text-slate-400" />
                    )}
                    <span className="text-xs text-slate-600 truncate font-medium">
                      {item.fileName}
                    </span>
                  </div>

                  <button
                    onClick={() =>
                      handleDownload(item.downloadUrl, item.fileName)
                    }
                    className="flex items-center gap-1 text-[10px] font-bold text-indigo-600 hover:text-indigo-800 bg-white px-2 py-1 rounded border shadow-sm transition-colors"
                  >
                    <Download className="w-3 h-3" /> DOWNLOAD
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>

        <div className="pt-4 border-t border-slate-100 space-y-2">
          {capsule.triggerType === "GITHUB_PR" && (
            <div className="flex items-center gap-2 text-[11px] text-slate-500 bg-slate-50 p-1.5 rounded">
              <Clock className="w-3.5 h-3.5 text-slate-400" />
              <span>Successfully delivered via GitHub Sync</span>
            </div>
          )}
          {capsule.deliveryTime && (
            <div className="flex items-center gap-2 text-[11px] text-amber-700 bg-amber-50 p-1.5 rounded">
              <Timer className="w-3.5 h-3.5" />
              <span>
                Unlocked: {new Date(capsule.deliveryTime).toLocaleString()}
              </span>
            </div>
          )}

          {capsule.location && (
            <div className="flex items-center gap-2 text-[11px] text-slate-500">
              <MapPin className="w-3.5 h-3.5 text-rose-400" />
              <span>
                {capsule.location.city}, {capsule.location.country}
              </span>
            </div>
          )}
          {capsule.webhookData?.webhookUrl && (
            <div className="pt-2 border-t border-slate-100">
              <p className="text-[10px] text-slate-400 font-bold uppercase mb-1">
                Webhook URL
              </p>
              <code className="text-[10px] block bg-slate-50 p-1 rounded  text-indigo-600 break-all">
                {capsule.webhookData.webhookUrl}
              </code>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

// Dummy Clock icon for the footer if lucide doesn't provide it directly in your current imports
const Clock = ({ className }) => <Timer className={className} />;

export default DeliveredCapsuleCard;
