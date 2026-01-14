import { BrowserRouter as Router, Routes, Route, Link } from "react-router-dom";
import Login from "./pages/loginPage";
import DashboardPage from "./pages/dashboardPage";
import CapsuleCreationPage from "./pages/capsuleCreationPage";
import LocationTracker from "./pages/locationTrackerPage";
import DeliveredPage from "./pages/deliveredPage";
import UndeliveredPage from "./pages/undeliveredPage";
import SignupPage from "./pages/signupPage";
import Navbar from "./components/navbar";

function App() {
  return (
    <>
      <Router>
        <LocationTracker />
        <Navbar />
        <Routes>
          <Route path="/" element={<Login />} />
          <Route path="/register" element={<SignupPage />} />
          <Route path="/dashboard" element={<DashboardPage />} />
          <Route path="/create-capsule" element={<CapsuleCreationPage />} />
          <Route path="/delivered" element={<DeliveredPage />} />
          <Route path="/undelivered" element={<UndeliveredPage />} />
        </Routes>
      </Router>
    </>
  );
}

export default App;
