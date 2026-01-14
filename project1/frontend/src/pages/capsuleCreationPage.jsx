import React, { useState } from "react";
import axios from "axios";
import { useNavigate } from "react-router-dom";
import { GitPullRequest, Mail, Plus, X } from "lucide-react";
import { useEffect } from "react";
const api_url = import.meta.env.VITE_API_URL || "http://localhost:3000/api";

const CapsuleCreationPage = () => {
  const [isGitConnected, setIsGitConnected] = useState(false);
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();
  const [emailInput, setEmailInput] = useState("");
  const [formData, setFormData] = useState({
    title: "",
    message: "",
    triggerType: "DATE_TIME",
    dateTime: "",
    city: "",
    country: "",
    emails: [],
    githubPrs: "",
  });
  const [selectedFiles, setSelectedFiles] = useState([]);
  useEffect(() => {
    const checkStatus = async () => {
      try {
        const res = await axios.get(`${api_url}/auth/gitstatus`, {
          withCredentials: true,
        });
        setIsGitConnected(res.data.isGithubConnected);
      } catch (err) {
        console.error("Status fetch karne mein error:", err.message);
      } finally {
        setIsLoading(false);
      }
    };
    checkStatus();
  }, []);

  const addEmail = (e) => {
    e.preventDefault();

    if (!emailInput.includes("@")) {
      alert("Please Enter email");
      return;
    }
    const isDuplicate = formData.emails.find((email) => email === emailInput);
    if (!isDuplicate) {
      setFormData({ ...formData, emails: [...formData.emails, emailInput] });
      setEmailInput("");
    }
  };
  const removeEmail = (emailToRemove) => {
    setFormData({
      ...formData,
      emails: formData.emails.filter((email) => email !== emailToRemove),
    });
  };

  const handleFileChange = (e) => {
    setSelectedFiles([...e.target.files]);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    // FormData create karna zaroori hai multipart/form-data ke liye
    const data = new FormData();
    data.append("title", formData.title);
    data.append("textMessage", formData.message);
    data.append("triggerType", formData.triggerType);
    formData.emails.forEach((email) => data.append("emails", email));

    if (formData.triggerType === "DATE_TIME")
      data.append("deliveryTime", formData.dateTime);
    if (formData.triggerType === "LOCATION") {
      data.append("city", formData.city);
      data.append("country", formData.country);
    }
    if (formData.triggerType === "GITHUB_PR") {
      if(formData.githubPrs<0){
        alert("Invalid prs");
        return;
      }
      data.append("githubPrs", formData.githubPrs);
    }

    // Saari files ko append karna
    selectedFiles.forEach((file) => {
      data.append("files", file);
    });

    try {
      let endpoint = `${api_url}/capsules/date`;
      if (formData.triggerType === "LOCATION")
        endpoint = `${api_url}/capsules/location`;
      if (formData.triggerType === "CUSTOM")
        endpoint = `${api_url}/capsules/custom`;
      if (formData.triggerType === "GITHUB_PR")
        endpoint = `${api_url}/capsules/github`;

      await axios.post(endpoint, data, {
        withCredentials: true,
        headers: { "Content-Type": "multipart/form-data" },
      });

      alert("Capsule Created Successfully!");
      navigate("/undelivered");
    } catch (error) {
      console.error("Error creating capsule:", error.message);
      alert(error.response.data.message);
    } finally {
      setLoading(false);
    }
  };

  const minDateTime = new Date().toISOString().slice(0, 16);

  return (
    <div className="min-h-screen bg-gray-50 py-10 px-4">
      <div className="max-w-2xl mx-auto bg-white rounded-2xl shadow-lg p-8 border border-gray-100">
        <h2 className="text-3xl font-bold text-indigo-700 mb-6">
          Create New Time Capsule
        </h2>

        <form onSubmit={handleSubmit} className="space-y-6">
          {/* Title */}
          <div>
            <label className="block text-sm font-semibold text-gray-700">
              Capsule Title
            </label>
            <input
              type="text"
              required
              value={formData.title}
              className="mt-1 w-full px-4 py-3 rounded-lg border border-gray-300 focus:ring-2 focus:ring-indigo-500 outline-none text-black"
              onChange={(e) =>
                setFormData({ ...formData, title: e.target.value })
              }
            />
          </div>

          {/* Text Message */}
          <div>
            <label className="block text-sm font-semibold text-gray-700">
              Secret Message
            </label>
            <textarea
              rows="4"
              value={formData.message}
              className="mt-1 w-full px-4 py-3 rounded-lg border border-gray-300 focus:ring-2 focus:ring-indigo-500 outline-none text-black"
              onChange={(e) =>
                setFormData({ ...formData, message: e.target.value })
              }
            />
          </div>

          {/* Email Badges */}
          <div className=" p-4 rounded-xl border border-gray-300">
            <label className="block text-sm font-semibold text-gray-700 mb-2">
              Recipient Emails
            </label>
            <div className="flex gap-2 mb-3">
              <div className="relative flex-1">
                <Mail className="absolute left-3 top-3 w-5 h-5 text-gray-400" />
                <input
                  type="email"
                  placeholder="capsule@example.com"
                  className="w-full pl-10 pr-4 py-2.5 rounded-lg border border-indigo-200 outline-none focus:ring-2 focus:ring-indigo-500"
                  value={emailInput}
                  onChange={(e) => setEmailInput(e.target.value)}
                />
              </div>
              <button
                type="button"
                onClick={addEmail}
                className="bg-indigo-600 text-white px-4 py-2 rounded-lg hover:bg-indigo-700 transition flex items-center gap-1"
              >
                <Plus className="w-5 h-5" /> Add
              </button>
            </div>

            <div className="flex flex-wrap gap-2">
              {formData.emails.map((email, index) => (
                <div
                  key={index}
                  className="bg-white border border-indigo-200 text-indigo-700 px-3 py-1.5 rounded-full text-xs font-semibold flex items-center gap-2 shadow-sm"
                >
                  {email}
                  <button
                    type="button"
                    onClick={() => removeEmail(email)}
                    className="hover:text-red-500 transition-colors"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          </div>

          {/* File Upload */}
          <div>
            <label className="block text-sm font-semibold text-gray-700">
              Upload Photos/Files
            </label>
            <input
              type="file"
              multiple
              className="mt-1 w-full text-sm text-gray-500 file:mr-4 file:py-2 file:px-4 file:rounded-full file:border-0 file:text-sm file:font-semibold file:bg-indigo-50 file:text-indigo-700 hover:file:bg-indigo-100"
              onChange={handleFileChange}
            />
          </div>

          {/* Trigger Type Dropdown */}
          <div>
            <label className="block text-sm font-semibold text-gray-700">
              Choose Trigger Type
            </label>
            <select
              className="mt-1 w-full px-4 py-3 rounded-lg border border-gray-300 bg-white text-black"
              value={formData.triggerType}
              onChange={(e) =>
                setFormData({ ...formData, triggerType: e.target.value })
              }
            >
              {isGitConnected && (
                <option value="GITHUB_PR">GitHub PR Milestone</option>
              )}
              <option value="DATE_TIME">Date & Time</option>
              <option value="LOCATION">Location Based</option>
              <option value="CUSTOM">Custom</option>
            </select>
          </div>

          {/* Conditional Inputs */}
          {formData.triggerType === "DATE_TIME" && (
            <div className="animate-fade-in">
              <label className="block text-sm font-semibold text-gray-700">
                Unlock Date & Time
              </label>
              <input
                type="datetime-local"
                required
                min={minDateTime}
                className="mt-1 w-full px-4 py-3 rounded-lg border border-indigo-300 text-black"
                onChange={(e) =>
                  setFormData({ ...formData, dateTime: e.target.value })
                }
              />
            </div>
          )}

          {formData.triggerType === "LOCATION" && (
            <div className="grid grid-cols-2 gap-4 animate-fade-in">
              <div>
                <label className="block text-sm font-semibold text-gray-700">
                  City
                </label>
                <input
                  type="text"
                  required
                  className="mt-1 w-full px-4 py-3 rounded-lg border border-indigo-300 text-black"
                  onChange={(e) =>
                    setFormData({ ...formData, city: e.target.value })
                  }
                />
              </div>
              <div>
                <label className="block text-sm font-semibold text-gray-700">
                  Country
                </label>
                <input
                  type="text"
                  required
                  className="mt-1 w-full px-4 py-3 rounded-lg border border-indigo-300 text-black"
                  onChange={(e) =>
                    setFormData({ ...formData, country: e.target.value })
                  }
                />
              </div>
            </div>
          )}
          {formData.triggerType === "GITHUB_PR" && (
            <div className="p-5 bg-slate-50  border border-slate-100 rounded-xl animate-fade-in">
              <div className="flex items-center gap-3 mb-4">
                <div>
                  <h4 className="text-sm font-bold text-slate-800">
                    GitHub Achievement Trigger
                  </h4>
                </div>
              </div>

              <label className="block text-xs font-bold text-slate-600 uppercase mb-1">
                Target PR Count
              </label>
              <input
                type="number"
                required
                placeholder="e.g. 100"
                min="1"
                value={formData.githubPrs}
                className="w-full px-4 py-3 rounded-lg border border-slate-300 focus:ring-2 focus:ring-slate-800 outline-none text-black"
                onChange={(e) =>
                  setFormData({ ...formData, githubPrs: e.target.value })
                }
              />
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className={`w-full font-bold py-3 px-4 rounded-xl transition duration-300 shadow-lg ${
              loading
                ? "bg-gray-400 cursor-not-allowed" // Loading state styling
                : "bg-indigo-600 hover:bg-indigo-700 text-white"
            }`}
          >
            {loading ? (
              <span className="flex items-center justify-center gap-2">
                Processing...
              </span>
            ) : (
              "Create Capsule"
            )}
          </button>
        </form>
      </div>
    </div>
  );
};

export default CapsuleCreationPage;
