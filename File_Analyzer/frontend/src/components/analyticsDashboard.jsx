import React, { useEffect, useState } from "react";
import {
  PieChart,
  Pie,
  Cell,
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  Legend,
  CartesianGrid,
  LabelList,
} from "recharts";
import axios from "axios";

const COLORS = ["#6366f1", "#0ea5e9", "#f59e0b", "#f43f5e", "#10b981"];

const AnalyticsDashboard = ({ sessionId }) => {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchAnalytics = async () => {
      try {
        const res = await axios.get(
          `http://localhost:3000/api/scan/analytics/${sessionId}`,
        );

        // Backend data formatting: MB mein convert kar rahe hain display ke liye
        const formattedBarData = res.data.data.barChart.map((item) => ({
          ...item,
          // Bytes ko MB mein convert kar rahe hain (savedBytes backend se aa raha hai)
          savedMB: parseFloat(
            (Number(item.savedBytes) / (1024 * 1024)).toFixed(2),
          ),
        }));

        setData({
          ...res.data.data,
          barChart: formattedBarData,
        });
      } catch (err) {
        console.error("Analytics fetch failed", err);
      } finally {
        setLoading(false);
      }
    };
    fetchAnalytics();
  }, [sessionId]);

  if (loading)
    return (
      <div className="h-64 flex items-center justify-center text-slate-500">
        Loading charts...
      </div>
    );
  const formatSize = (bytes) => {
    const mb = Number(bytes) / (1024 * 1024);
    return mb > 1024 ? (mb / 1024).toFixed(2) + " GB" : mb.toFixed(2) + " MB";
  };
  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-10">
      {/* 1. Pie Chart: File Type Distribution */}
      <div className="bg-slate-900/40 border border-slate-800 p-6 rounded-3xl shadow-xl">
        <h3 className="text-slate-400 font-bold mb-6 text-xs uppercase tracking-widest text-center">
          File Type Distribution
        </h3>
        <div className="h-64">
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie
                data={data.pieChart}
                innerRadius={60}
                outerRadius={85}
                paddingAngle={8}
                dataKey="value"
                nameKey="label"
              >
                {data.pieChart.map((entry, index) => (
                  <Cell
                    key={`cell-${index}`}
                    fill={COLORS[index % COLORS.length]}
                    stroke="none"
                  />
                ))}
              </Pie>
              <Tooltip
                contentStyle={{
                  backgroundColor: "#0f172a",
                  border: "1px solid #1e293b",
                  borderRadius: "12px",
                  color: "#fff",
                }}
                itemStyle={{ color: "#fff" }}
              />
              {/* Legend add karne se labels dikhenge */}
              <Legend verticalAlign="bottom" height={36} iconType="circle" />
            </PieChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/*Bar chart*/}

      <div className="bg-slate-900/40 border border-slate-800 p-6 rounded-3xl shadow-xl">
        <h3 className="text-slate-500 text-[10px] font-bold mb-6 uppercase tracking-[0.2em] text-center">
          Potential Savings by Category (Duplicates)
        </h3>
        <div className="h-72">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={data.barChart}
              margin={{ top: 20, right: 30, left: 10, bottom: 20 }}
            >
              <defs>
                <linearGradient id="barGradient" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#6366f1" stopOpacity={1} />
                  <stop offset="100%" stopColor="#4338ca" stopOpacity={0.8} />
                </linearGradient>
              </defs>

              <CartesianGrid
                strokeDasharray="3 3"
                vertical={false}
                stroke="#1e293b"
              />

              <XAxis
                dataKey="fileType"
                stroke="#64748b"
                fontSize={11}
                tickLine={false}
                axisLine={false}
                tickFormatter={(str) => str.toUpperCase()}
                dy={15}
              />

              <YAxis
                stroke="#64748b"
                fontSize={10}
                tickLine={false}
                axisLine={false}
                tickFormatter={(value) => `${value.toFixed(1)} MB`}
              />

              <Tooltip
                cursor={{ fill: "#1e293b", opacity: 0.4 }}
                content={({ active, payload }) => {
                  if (active && payload && payload.length) {
                    const item = payload[0].payload;
                    return (
                      <div className="bg-slate-900 border border-slate-700 p-4 rounded-2xl shadow-2xl">
                        <p className="text-indigo-400 font-black text-[10px] uppercase mb-2 tracking-widest">
                          {item.fileType}
                        </p>
                        <div className="space-y-1">
                          <p className="text-white text-sm font-bold">
                            Saved: {formatSize(item.potentialSavingBytes)}
                          </p>
                          <p className="text-slate-400 text-[10px]">
                            Duplicate Groups: {item.duplicateGroupsCount}
                          </p>
                        </div>
                      </div>
                    );
                  }
                  return null;
                }}
              />

              <Bar
                dataKey={(entry) =>
                  Number(entry.potentialSavingBytes) / (1024 * 1024)
                } // MB Calculation
                name="savedMB"
                fill="url(#barGradient)"
                radius={[8, 8, 2, 2]}
                barSize={45}
                minPointSize={10} // ISSE CHOTE BARS BHI DIKHENGE
              >
                <LabelList
                  dataKey={(entry) => {
                    const mb =
                      Number(entry.potentialSavingBytes) / (1024 * 1024);
                    return mb > 0.01 ? `${mb.toFixed(2)} MB` : "< 0.01 MB";
                  }}
                  position="top"
                  fill="#ffffff" // Bar ke upar white text
                  fontSize={9}
                  fontWeight="600"
                  offset={12}
                />
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
};

export default AnalyticsDashboard;
