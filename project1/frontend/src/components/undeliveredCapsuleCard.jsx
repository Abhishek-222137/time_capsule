import React from "react";
import {
  Clock,
  MapPin,
  Globe,
  Calendar,
  Timer,
  Github,
  GitPullRequest,
} from "lucide-react";

const UndeliveredCard = ({ capsule }) => {
  return (
    <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-5 hover:border-indigo-300 transition-colors">
      <div className="flex justify-between items-start mb-4">
        <h3 className="text-lg font-bold text-slate-800 break-all max-w-[150px]">
          {capsule.title}
        </h3>
        <span className="flex items-center gap-1 px-2 py-1 bg-slate-100 text-slate-600 text-[10px] font-bold rounded-md uppercase tracking-wider">
          {capsule.triggerType === "LOCATION" && <MapPin className="w-3 h-3" />}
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

      <div className="space-y-3">
        {/* 1. GITHUB PR TRIGGER */}
        {capsule.triggerType === "GITHUB_PR" && (
          <div className="bg-slate-700 border border-slate-800 rounded-lg p-3">
            <div className="flex items-center gap-2 text-slate-400 text-xs font-semibold mb-1">
              <GitPullRequest className="w-4 h-4 text-indigo-400" /> Milestone
              Target
            </div>
            <p className="text-white text-sm font-medium">
              {capsule.Github.githubPrs} Pull Requests
            </p>
          </div>
        )}
        {capsule.webhookData?.webhookUrl && (
          <div className="pt-2 border p-2 rounded border-slate-100">
            <p className="text-[10px] text-slate-400 font-bold uppercase mb-1">
              Webhook URL
            </p>
            <code className="text-[10px] block bg-slate-50 p-1 rounded  text-indigo-600 break-all">
              {capsule.webhookData.webhookUrl}
            </code>
          </div>
        )}
        {capsule.deliveryTime && (
          <div className="bg-amber-50 border border-amber-100 rounded-lg p-3">
            <div className="flex items-center gap-2 text-amber-700 text-xs font-semibold mb-1">
              <Timer className="w-4 h-4" /> Unlocks On
            </div>
            <p className="text-slate-700 text-sm font-medium">
              {new Date(capsule.deliveryTime).toLocaleString()}
            </p>
          </div>
        )}
        {/* Location Info (if exists) */}
        {capsule.location && (
          <div className="flex items-center gap-2 text-sm text-slate-500 bg-slate-50 p-2 rounded-lg border border-slate-100">
            <MapPin className="w-3.5 h-3.5 text-rose-500" />
            <span className="text-[11px] font-medium">
              Unlocked when in: {capsule.location.city},{" "}
              {capsule.location.country}
            </span>
          </div>
        )}
      </div>

      <div className="mt-4 pt-4 border-t border-slate-50 flex items-center justify-between text-[11px] text-slate-400">
        <span>Created: {new Date(capsule.createdAt).toLocaleDateString()}</span>
        <span className="flex items-center gap-1">
          <Clock className="w-3 h-3 text-indigo-400" />
          <span className="font-bold text-indigo-500">PENDING</span>
        </span>
      </div>
    </div>
  );
};

export default UndeliveredCard;
