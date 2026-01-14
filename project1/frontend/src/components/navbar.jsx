import React from "react";
import { Link, useNavigate } from "react-router-dom";
import axios from "axios";
import { LogOut } from "lucide-react";

const api_url = import.meta.env.VITE_API_URL || "http://localhost:3000/api";

const Navbar = () => {
  const navigate = useNavigate();

  const handleLogout = async () => {
    if (window.confirm("Are you really want to logout?")) {
      try {
        await axios.post(`${api_url}/auth/logout`, {}, { withCredentials: true });
        
        alert("Logout Successfully!");
        navigate("/");
      } catch (error) {
        console.error("Logout Error:", error.response.data.message);
        alert(`Please login ,${error.response.data.message}`);
        navigate("/")
      }
    }
  };

  return (
    <nav className="bg-red-400 text-white shadow-md">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex justify-between items-center h-20">
          
          <Link to="/dashboard" className="flex-shrink-0">
            <div className="text-3xl font-bold cursor-pointer hover:opacity-90 transition-opacity">
              Digital Time Capsule
            </div>
          </Link>

          <div className="flex items-center">
            <button
              onClick={handleLogout}
              className="flex items-center gap-2 bg-white/20 hover:bg-white/30 px-4 py-2 rounded-lg font-semibold transition-all duration-200 text-sm md:text-base border border-white/30"
            >
              <LogOut className="w-5 h-5" />
              <span>Logout</span>
            </button>
          </div>

        </div>
      </div>
    </nav>
  );
};

export default Navbar;