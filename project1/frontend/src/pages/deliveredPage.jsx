import React, { useState, useEffect } from "react";
import axios from "axios";
import CryptoJS from "crypto-js";
import { Lock, Loader2 } from "lucide-react";
import DeliveredCapsuleCard from "../components/deliveredCapsuleCards";

const api_url = import.meta.env.VITE_API_URL || "http://localhost:3000/api";

const DeliveredPage = () => {
  const [capsules, setCapsules] = useState([]);
  const [loading, setLoading] = useState(false);
  const [isChecking, setIsChecking] = useState(true); // Initial Loader ke liye
  const [password, setPassword] = useState("");
  const [isAuthorized, setIsAuthorized] = useState(false);

  const loadData = async () => {
    try {
      const res = await axios.post(`${api_url}/capsules/delivered`, {}, { withCredentials: true });
      if (res.data.success) {
        setCapsules(res.data.capsules);
        setIsAuthorized(true);
      }
    } catch (err) {
      setIsAuthorized(false);
    }
  };

  useEffect(() => {
    const checkSession = async () => {
      try {
        const res = await axios.post(`${api_url}/session/check`, {}, { withCredentials: true });
        if (res.data.success) {
          await loadData(); // Agar session hai toh data le aao
        }
      } catch (e) {
        setIsAuthorized(false);
      } finally {
        setIsChecking(false); 
      }
    };
    checkSession();
  }, []); 

  const handleUnlock = async () => {
    if (!password) return;
    setLoading(true);
    try {
      const hash = CryptoJS.SHA256(password).toString();
      const res = await axios.post(`${api_url}/session/generate`, { password: hash }, { withCredentials: true });
      
      if (res.data.success) {
        await loadData(); 
        setPassword("");
      }
    } catch (e) {
      alert("Either logged out or Wrong Password!");
    } finally {
      setLoading(false);
    }
  };

  if (isChecking) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <Loader2 className="w-10 h-10 animate-spin text-indigo-600" />
      </div>
    );
  }

  if (!isAuthorized) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50 p-4">
        <div className="bg-white p-8 rounded-2xl shadow-xl max-w-md w-full border">
          <h2 className="text-2xl font-bold mb-4 text-center">Vault Locked</h2>
          <input
            type="password"
            className="w-full p-3 border rounded-lg mb-4 text-black"
            placeholder="Enter Password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
          <button 
            onClick={handleUnlock}
            className="w-full bg-indigo-600 text-white p-3 rounded-lg font-bold"
          >
            {loading ? "Unlocking..." : "Access Vault"}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50 p-6 md:p-10 text-black">
      <div className="max-w-6xl mx-auto">
        <div className="flex justify-between items-center mb-10">
          <h1 className="text-3xl font-bold">Delivered Capsules</h1>
          <button onClick={() => setIsAuthorized(false)} className="text-red-500 font-bold border p-2 rounded">
            Lock Vault
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {capsules.map((cap) => (
            <DeliveredCapsuleCard key={cap.id} capsule={cap} onAuthError={() => setIsAuthorized(false)} />
          ))}
        </div>
      </div>
    </div>
  );
};

export default DeliveredPage;