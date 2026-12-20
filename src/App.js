import React, { useEffect, useRef } from "react";
import { BrowserRouter as Router, Routes, Route, useLocation } from "react-router-dom";
import Dashboard from "./components/Dashboard";
import Song from "./components/Song";
import SideNavBar from "./components/SideNavBar";
import EventEditor from "./components/EventEditor";
import EventHistory from "./components/EventHistory";
import Login from "./components/Login";
import Register from "./components/Register";
import PrivateRoute from "./components/PrivateRoute";
import Projection from "./components/Projection";
import BibleProjection from "./components/BibleProjection";
import MediaProjection from "./components/MediaProjection";
import ProjectorWindow from "./components/ProjectorWindow";
import "./App.css";

const AppLayout = () => {
  return (
    <div className="app-layout">
      <SideNavBar />
      <div className="main-content">
        <Routes>
          <Route path="/" element={<Dashboard />} />
          <Route path="/add" element={<Song />} />
          <Route path="/song/:id" element={<Song />} />
          <Route path="/event/new" element={<EventEditor />} />
          <Route path="/event/:id" element={<EventEditor />} />
          <Route path="/history" element={<EventHistory />} />
          <Route path="/projection" element={<Projection />} />
          <Route path="/bible" element={<BibleProjection />} />
          <Route path="/media" element={<MediaProjection />} />
        </Routes>
      </div>
      <footer className="app-footer">
        <p>Band Manager v6.4.0</p>
      </footer>
    </div>
  );
};

const RouteProjectionCleaner = () => {
  const location = useLocation();
  const prevPathnameRef = useRef(location.pathname);

  useEffect(() => {
    if (prevPathnameRef.current !== location.pathname) {
      if (
        location.pathname !== "/projector" &&
        prevPathnameRef.current !== "/projector"
      ) {
        const bc = new BroadcastChannel("projection_sync");
        bc.postMessage({ type: "CLEAR_LYRICS" });
        bc.postMessage({ type: "CLOSE_PROJECTOR" });
        bc.close();
      }
      prevPathnameRef.current = location.pathname;
    }
  }, [location.pathname]);

  return null;
};

const App = () => {
  return (
    <Router>
      <RouteProjectionCleaner />
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route path="/register" element={<Register />} />
        <Route path="/projector" element={<ProjectorWindow />} />
        <Route path="/*" element={<PrivateRoute><AppLayout /></PrivateRoute>} />
      </Routes>
    </Router>
  );
};

export default App;
