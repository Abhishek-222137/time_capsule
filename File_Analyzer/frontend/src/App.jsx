import { BrowserRouter as Router, Routes, Route } from "react-router-dom";
import { SocketProvider } from "../context/SocketProvider";
import Navbar from "./components/navbar";
import SessionHistory from "./pages/sessionHistory";
import AnalysisOverview from "./pages/analysisOverview";
import ExactDuplicatesDetail from "./pages/exactDuplicates";
import NearDuplicatesDetail from "./pages/nearDuplicates";
import NamingAnomaliesDetail from "./pages/namingAnomalies";
import InefficiencyDetail from "./pages/inefficiencyDetail";
import { useGlobalSync } from "../hooks/treeSync";

function App() {
  // useGlobalSync();
  return (
    <SocketProvider>
      <Router>
        <Navbar />
        <Routes>
          <Route path="/" element={<SessionHistory />} />
          <Route path="/analysis/:sessionId" element={<AnalysisOverview/>} />
          <Route path="/analysis/:sessionId/duplicates" element={<ExactDuplicatesDetail/>}/>
          <Route path="/analysis/:sessionId/near-duplicates" element={<NearDuplicatesDetail/>}/>
          <Route path="/analysis/:sessionId/anomalies" element={<NamingAnomaliesDetail/>}/>
          <Route path="/analysis/:sessionId/inefficiencies" element={<InefficiencyDetail/>}/>
        </Routes>
      </Router>
    </SocketProvider>
  );
}

export default App;
