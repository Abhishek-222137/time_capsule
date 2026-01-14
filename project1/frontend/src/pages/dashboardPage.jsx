import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import axios from "axios";
import { PlusCircle, CheckCircle2, Hourglass, ArrowRight, Github, RefreshCw } from "lucide-react";
const GITHUB_CLIENT_ID = import.meta.env.VITE_GITHUB_CLIENT_ID;
const api_url = import.meta.env.VITE_API_URL || "http://localhost:3000/api";


const DashboardPage = () => {
  const navigate = useNavigate();
  
  const [isGitConnected, setIsGitConnected] = useState(false);
  const [isLoading, setIsLoading] = useState(true);

  const GITHUB_AUTH_URL = `https://github.com/login/oauth/authorize?client_id=${GITHUB_CLIENT_ID}&scope=repo,read:user`;

  useEffect(() => {
    const checkStatus = async () => {
      try {
        const res = await axios.get(`${api_url}/auth/gitstatus`, { withCredentials: true });
        setIsGitConnected(res.data.isGithubConnected);
      } catch (err) {
        console.error("Status fetch karne mein error:", err.message);
      } finally {
        setIsLoading(false);
      }
    };
    checkStatus();
  }, []);

  const handleGithubAction = async () => {
    if (isGitConnected) {
      if (window.confirm("Do you really want to disconnect?")) {
        try {
          await axios.post(`${api_url}/auth/github/disconnect`, {}, { withCredentials: true });
          setIsGitConnected(false);
          alert("GitHub Disconnected Successfully!");
        } catch (err) {
          alert("Disconnect fail ho gaya!");
        }
      }
    } else {
      window.location.href = GITHUB_AUTH_URL;
    }
  };

  const cards = [
    {
      title: "Create Capsules",
      description: "Do create your new Capsule",
      icon: <PlusCircle className="w-10 h-10 text-indigo-600" />,
      path: "/create-capsule",
      color: "border-indigo-500 hover:bg-indigo-50",
    },
    {
      title: "GitHub Achievements",
      description: isGitConnected 
        ? "Explore your coding milestones & capsules" 
        : "Connect GitHub to unlock special coding capsules",
      icon: <Github className={`w-10 h-10 ${isGitConnected ? "text-slate-900" : "text-gray-300"}`} />,
      onClick: handleGithubAction,
      color: isGitConnected ? "border-slate-900 hover:bg-slate-50" : "border-gray-200 hover:bg-gray-50",
      isSpecial: true,
    },
    {
      title: "Delivered Capsules",
      description: "To see your Delivered Capsule",
      icon: <CheckCircle2 className="w-10 h-10 text-green-600" />,
      path: "/delivered",
      color: "border-green-500 hover:bg-green-50",
    },
    {
      title: "Undelivered Capsules",
      description: "Capsules to be delivered in the future",
      icon: <Hourglass className="w-10 h-10 text-amber-600" />,
      path: "/undelivered",
      color: "border-amber-500 hover:bg-amber-50",
    },
  ];

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <RefreshCw className="w-10 h-10 animate-spin text-indigo-600" />
        <span className="ml-3 font-semibold text-slate-600">Loading Dashboard...</span>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50 p-8 font-sans text-black">
      <div className="max-w-6xl mx-auto">

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
          {cards.map((card, index) => (
            <div
              key={index}
              onClick={card.onClick ? card.onClick : () => navigate(card.path)}
              className={` relative cursor-pointer bg-white p-8 rounded-2xl border-t-4 shadow-sm transition-all duration-300 hover:shadow-xl transform hover:-translate-y-2 ${card.color}`}
            >
              <div className="mb-6 transform transition-transform group-hover:scale-110 duration-300">
                {card.icon}
              </div>
              
              <h3 className="text-xl font-bold text-slate-800 mb-2">{card.title}</h3>
              
              <p className="text-slate-500 text-sm leading-relaxed mb-6">
                {card.description}
              </p>

              <div className={`text-sm font-bold inline-flex items-center transition-colors ${card.isSpecial && isGitConnected ? 'text-red-500 hover:text-red-600' : 'text-indigo-600 hover:text-indigo-700'}`}>
                {card.isSpecial ? (isGitConnected ? "Disconnect Account" : "Connect Now") : "Open Page"}
                <ArrowRight className="ml-2 w-4 h-4 transition-transform group-hover:translate-x-2" />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

export default DashboardPage;