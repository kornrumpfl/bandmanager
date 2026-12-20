import React, { useState, useEffect, useRef, useCallback, useMemo } from "react";
import { Button } from "primereact/button";
import { InputText } from "primereact/inputtext";
import { InputTextarea } from "primereact/inputtextarea";
import { Toast } from "primereact/toast";
import { useTranslation } from "react-i18next";
import {
  getAllMediaFromDB,
  saveMediaToDB,
  saveMediaUrlToDB,
  deleteMediaFromDB,
  clearAllMediaFromDB,
  getAlertHistory,
  saveAlertToHistory,
  clearAlertHistory,
} from "../services/MediaStorageService";
import "./MediaProjection.css";

const MediaProjection = () => {
  const { t } = useTranslation();

  const toastRef = useRef(null);
  const fileInputRef = useRef(null);
  const bcRef = useRef(null);
  const projectionWindowRef = useRef(null);

  // Projection state
  const [projectionActive, setProjectionActive] = useState(false);
  const [isBlackout, setIsBlackout] = useState(false);
  const [activeMedia, setActiveMedia] = useState(null);
  const [activeAlert, setActiveAlert] = useState(null);

  // Active tab: 'media' | 'alerts'
  const [activeTab, setActiveTab] = useState("media");

  // Media Library state
  const [mediaList, setMediaList] = useState([]);
  const [isLoadingMedia, setIsLoadingMedia] = useState(true);
  const [mediaFilter, setMediaFilter] = useState("all"); // 'all' | 'image' | 'video'
  const [searchQuery, setSearchQuery] = useState("");
  const [isDragging, setIsDragging] = useState(false);

  // URL upload modal/input
  const [showUrlDialog, setShowUrlDialog] = useState(false);
  const [urlInput, setUrlInput] = useState("");
  const [urlNameInput, setUrlNameInput] = useState("");
  const [urlTypeInput, setUrlTypeInput] = useState("image");

  // Video playback controls
  const [videoPlaying, setVideoPlaying] = useState(true);
  const [videoMuted, setVideoMuted] = useState(true);
  const [videoVolume, setVideoVolume] = useState(1);

  // Custom alert builder state
  const [alertTitle, setAlertTitle] = useState("");
  const [alertMessage, setAlertMessage] = useState("");
  const [alertSeverity, setAlertSeverity] = useState("warning"); // 'warning' | 'danger' | 'info' | 'success'
  const [alertPosition, setAlertPosition] = useState("bottom"); // 'bottom' | 'top' | 'fullscreen'
  const [alertMarquee, setAlertMarquee] = useState(false);
  const [alertBlink, setAlertBlink] = useState(true);
  const [alertPlaySound, setAlertPlaySound] = useState(true);
  const [alertAutoDismiss, setAlertAutoDismiss] = useState(0); // seconds: 0 (disabled), 10, 15, 30, 60

  // Presets inputs state
  const [presetInputs, setPresetInputs] = useState({});

  // Alert history
  const [recentAlerts, setRecentAlerts] = useState([]);

  // Presets with i18n support
  const presetAlerts = useMemo(() => [
    {
      id: "car_plate",
      name: t("media_proj.presets.car_plate.name", "Vehicle Blocking"),
      icon: "pi-car",
      defaultTitle: t("media_proj.presets.car_plate.title", "PARKING ALERT"),
      severity: "warning",
      position: "bottom",
      template: (val) =>
        t("media_proj.presets.car_plate.template", {
          val: val || "ABC-1234",
          defaultValue: `Vehicle [${val || "ABC-1234"}] is blocking the driveway/exit. Please move it immediately.`,
        }),
      placeholder: t("media_proj.presets.car_plate.placeholder", "Plate (e.g. ABC-1234)"),
      hasInput: true,
      blink: true,
      playSound: true,
    },
    {
      id: "nursery",
      name: t("media_proj.presets.nursery.name", "Nursery Call"),
      icon: "pi-heart",
      defaultTitle: t("media_proj.presets.nursery.title", "NURSERY CALL"),
      severity: "info",
      position: "bottom",
      template: (val) =>
        t("media_proj.presets.nursery.template", {
          val: val || "12",
          defaultValue: `Parents of child #${val || "12"} are requested in the nursery / children's area.`,
        }),
      placeholder: t("media_proj.presets.nursery.placeholder", "Child # or Name"),
      hasInput: true,
      blink: true,
      playSound: true,
    },
    {
      id: "silence_phone",
      name: t("media_proj.presets.silence_phone.name", "Silence Devices"),
      icon: "pi-volume-off",
      defaultTitle: t("media_proj.presets.silence_phone.title", "PLEASE SILENCE PHONES"),
      severity: "warning",
      position: "bottom",
      template: () =>
        t(
          "media_proj.presets.silence_phone.template",
          "Please ensure all mobile phones and electronic devices are turned off or set to silent mode."
        ),
      hasInput: false,
      blink: false,
      playSound: false,
    },
    {
      id: "countdown",
      name: t("media_proj.presets.countdown.name", "Service Starting"),
      icon: "pi-clock",
      defaultTitle: t("media_proj.presets.countdown.title", "SERVICE STARTING"),
      severity: "info",
      position: "fullscreen",
      template: (val) =>
        t("media_proj.presets.countdown.template", {
          val: val || "5",
          defaultValue: `The service will begin in ${val || "5"} minutes. Please take your seats.`,
        }),
      placeholder: t("media_proj.presets.countdown.placeholder", "Minutes (e.g. 5)"),
      hasInput: true,
      blink: false,
      playSound: false,
    },
    {
      id: "welcome",
      name: t("media_proj.presets.welcome.name", "Welcome Guests"),
      icon: "pi-users",
      defaultTitle: t("media_proj.presets.welcome.title", "WELCOME"),
      severity: "success",
      position: "fullscreen",
      template: () =>
        t(
          "media_proj.presets.welcome.template",
          "Welcome to our service! We are blessed to have you with us today."
        ),
      hasInput: false,
      blink: false,
      playSound: false,
    },
    {
      id: "lights_on",
      name: t("media_proj.presets.lights_on.name", "Car Lights / Windows"),
      icon: "pi-sun",
      defaultTitle: t("media_proj.presets.lights_on.title", "PARKING NOTICE"),
      severity: "warning",
      position: "bottom",
      template: (val) =>
        t("media_proj.presets.lights_on.template", {
          val: val || "details",
          defaultValue: `A vehicle [${val || "details"}] has its headlights on or windows open in the parking lot.`,
        }),
      placeholder: t("media_proj.presets.lights_on.placeholder", "Vehicle info (e.g. White Sedan)"),
      hasInput: true,
      blink: false,
      playSound: false,
    },
  ], [t]);

  // Load media items from IndexedDB
  const loadMedia = useCallback(async () => {
    setIsLoadingMedia(true);
    try {
      const items = await getAllMediaFromDB();
      setMediaList(items);
    } catch (err) {
      console.error("Failed to load media:", err);
      toastRef.current?.show({
        severity: "error",
        summary: "Error",
        detail: "Failed to load media library",
      });
    } finally {
      setIsLoadingMedia(false);
    }
  }, []);

  useEffect(() => {
    loadMedia();
    setRecentAlerts(getAlertHistory());

    const bc = new BroadcastChannel("projection_sync");
    bcRef.current = bc;

    bc.onmessage = (event) => {
      const { type } = event.data || {};
      if (type === "PROJECTOR_READY") {
        setProjectionActive(true);
        // Resend current active elements to newly connected projector window
        if (activeMedia) {
          bc.postMessage({
            type: "SET_MEDIA",
            payload: {
              mediaType: activeMedia.type,
              url: activeMedia.objectUrl || activeMedia.url,
              blob: activeMedia.blob || null,
              name: activeMedia.name,
              fit: activeMedia.fit || "contain",
              loop: true,
              muted: videoMuted,
            },
          });
        }
        if (activeAlert) {
          bc.postMessage({
            type: "SET_ALERT",
            payload: activeAlert,
          });
        }
        if (isBlackout) {
          bc.postMessage({
            type: "SET_BLACKOUT",
            payload: { blackout: true },
          });
        }
      }
    };

    return () => {
      bc.close();
    };
  }, [loadMedia, activeMedia, activeAlert, isBlackout, videoMuted]);

  // Automatically close projector window when navigating away from MediaProjection
  useEffect(() => {
    return () => {
      if (projectionWindowRef.current) {
        if (!projectionWindowRef.current.closed) {
          projectionWindowRef.current.close();
        }
        projectionWindowRef.current = null;
      }
    };
  }, []);

  // Projector window management
  const handleStartProjection = async () => {
    setProjectionActive(true);
    try {
      if ("getScreenDetails" in window) {
        const screenDetails = await window.getScreenDetails();
        const externalScreen =
          screenDetails.screens.find((s) => s !== screenDetails.currentScreen) ||
          screenDetails.currentScreen;
        projectionWindowRef.current = window.open(
          "/projector",
          "ProjectionWindow",
          `left=${externalScreen.availLeft},top=${externalScreen.availTop},width=${externalScreen.availWidth},height=${externalScreen.availHeight}`
        );
      } else {
        throw new Error("Window Management API not supported");
      }
    } catch {
      projectionWindowRef.current = window.open(
        "/projector",
        "ProjectionWindow",
        "width=960,height=540"
      );
    }

    toastRef.current?.show({
      severity: "info",
      summary: t("media_proj.projector_active", "Projector Active"),
      detail: "Projection display is now active.",
      life: 2500,
    });
  };

  const handleToggleBlackout = () => {
    setIsBlackout((prev) => {
      const next = !prev;
      bcRef.current?.postMessage({
        type: "SET_BLACKOUT",
        payload: { blackout: next },
      });
      return next;
    });
  };

  // Upload handler for files
  const handleFilesUpload = async (files) => {
    if (!files || files.length === 0) return;

    let successCount = 0;
    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      try {
        await saveMediaToDB(file);
        successCount++;
      } catch (err) {
        console.error("Failed to upload file:", file.name, err);
      }
    }

    if (successCount > 0) {
      toastRef.current?.show({
        severity: "success",
        summary: "Upload Complete",
        detail: `Successfully uploaded ${successCount} media item(s).`,
        life: 3000,
      });
      await loadMedia();
    }
  };

  // Drag and drop handlers
  const handleDragOver = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(true);
  };

  const handleDragLeave = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
  };

  const handleDrop = async (e) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      await handleFilesUpload(e.dataTransfer.files);
    }
  };

  // Add from URL
  const handleAddUrl = async () => {
    if (!urlInput.trim()) return;
    try {
      await saveMediaUrlToDB(
        urlInput.trim(),
        urlNameInput.trim() || undefined,
        urlTypeInput
      );
      toastRef.current?.show({
        severity: "success",
        summary: t("media_proj.save_media", "Save Media"),
        detail: "Media link saved successfully.",
        life: 2500,
      });
      setUrlInput("");
      setUrlNameInput("");
      setShowUrlDialog(false);
      await loadMedia();
    } catch (err) {
      console.error("Error adding URL media:", err);
      toastRef.current?.show({
        severity: "error",
        summary: "Error",
        detail: "Could not save URL media.",
      });
    }
  };

  // Project Media item
  const handleProjectMedia = (item, fitOverride) => {
    const fit = fitOverride || item.fit || "contain";
    const mediaToProject = { ...item, fit };
    setActiveMedia(mediaToProject);
    setVideoPlaying(true);

    bcRef.current?.postMessage({
      type: "SET_MEDIA",
      payload: {
        mediaType: item.type,
        url: item.objectUrl || item.url,
        blob: item.blob || null,
        name: item.name,
        fit: fit,
        loop: true,
        muted: videoMuted,
      },
    });

    toastRef.current?.show({
      severity: "success",
      summary: t("media_proj.project", "Project"),
      detail: `Now displaying "${item.name}" on screen.`,
      life: 2000,
    });
  };

  // Clear Projected Media
  const handleClearMedia = () => {
    setActiveMedia(null);
    bcRef.current?.postMessage({ type: "CLEAR_MEDIA" });
    toastRef.current?.show({
      severity: "info",
      summary: t("media_proj.stop_projecting", "Stop projecting media"),
      detail: "Projection screen media removed.",
      life: 1500,
    });
  };

  // Video Controls
  const handleVideoAction = (action) => {
    if (action === "play") {
      setVideoPlaying(true);
      bcRef.current?.postMessage({ type: "MEDIA_CONTROL", payload: { action: "play" } });
    } else if (action === "pause") {
      setVideoPlaying(false);
      bcRef.current?.postMessage({ type: "MEDIA_CONTROL", payload: { action: "pause" } });
    } else if (action === "restart") {
      setVideoPlaying(true);
      bcRef.current?.postMessage({ type: "MEDIA_CONTROL", payload: { action: "restart" } });
    } else if (action === "toggle_mute") {
      const nextMute = !videoMuted;
      setVideoMuted(nextMute);
      bcRef.current?.postMessage({
        type: "MEDIA_CONTROL",
        payload: { action: "toggle_mute", muted: nextMute },
      });
    }
  };

  const handleVolumeChange = (vol) => {
    setVideoVolume(vol);
    if (videoMuted && vol > 0) {
      setVideoMuted(false);
    }
    bcRef.current?.postMessage({
      type: "MEDIA_CONTROL",
      payload: { action: "set_volume", volume: vol },
    });
  };

  // Change fit mode for active media
  const handleChangeFit = (fit) => {
    if (!activeMedia) return;
    handleProjectMedia(activeMedia, fit);
  };

  // Delete media item
  const handleDeleteMedia = async (e, id) => {
    e.stopPropagation();
    if (window.confirm("Are you sure you want to remove this media item from your library?")) {
      try {
        await deleteMediaFromDB(id);
        if (activeMedia?.id === id) {
          handleClearMedia();
        }
        await loadMedia();
        toastRef.current?.show({
          severity: "info",
          summary: "Item Removed",
          detail: "Media item was removed.",
          life: 2000,
        });
      } catch (err) {
        console.error("Failed to delete media:", err);
      }
    }
  };

  // Clear all media
  const handleClearAllMedia = async () => {
    if (window.confirm("Remove ALL uploaded media items from the local library? This cannot be undone.")) {
      try {
        await clearAllMediaFromDB();
        handleClearMedia();
        await loadMedia();
        toastRef.current?.show({
          severity: "info",
          summary: t("media_proj.clear_library", "Clear Library"),
          detail: "All media items were cleared.",
          life: 2000,
        });
      } catch (err) {
        console.error("Failed to clear media:", err);
      }
    }
  };

  // Project Alert Message
  const handleProjectAlert = (alertData) => {
    const defaultTitle = t("media_proj.presets.car_plate.title", "ALERT");
    const payload = {
      active: true,
      title: alertData.title || alertTitle.trim() || defaultTitle,
      message: alertData.message || alertMessage,
      position: alertData.position || alertPosition,
      severity: alertData.severity || alertSeverity,
      blink: alertData.blink !== undefined ? alertData.blink : alertBlink,
      marquee: alertData.marquee !== undefined ? alertData.marquee : alertMarquee,
      playSound: alertData.playSound !== undefined ? alertData.playSound : alertPlaySound,
      autoDismissSeconds: alertData.autoDismissSeconds !== undefined ? alertData.autoDismissSeconds : alertAutoDismiss,
      icon:
        alertData.icon ||
        (alertData.severity === "danger"
          ? "pi-exclamation-circle"
          : alertData.severity === "info"
          ? "pi-info-circle"
          : alertData.severity === "success"
          ? "pi-check-circle"
          : "pi-exclamation-triangle"),
    };

    if (!payload.message.trim()) {
      toastRef.current?.show({
        severity: "warn",
        summary: "Empty Message",
        detail: t("media_proj.alert_message_placeholder", "Please enter an alert message to project."),
        life: 2500,
      });
      return;
    }

    setActiveAlert(payload);
    const updatedHistory = saveAlertToHistory(payload);
    setRecentAlerts(updatedHistory);

    bcRef.current?.postMessage({
      type: "SET_ALERT",
      payload,
    });

    toastRef.current?.show({
      severity: "success",
      summary: t("media_proj.project_alert_now", "Alert Projected"),
      detail: `Alert "${payload.title}" is now displaying on screen.`,
      life: 2500,
    });
  };

  // Clear Projected Alert
  const handleClearAlert = () => {
    setActiveAlert(null);
    bcRef.current?.postMessage({ type: "CLEAR_ALERT" });
    toastRef.current?.show({
      severity: "info",
      summary: t("media_proj.dismiss_alert", "Dismiss Alert"),
      detail: "Projection alert removed from screen.",
      life: 1500,
    });
  };

  // Trigger Preset Alert
  const handleTriggerPreset = (preset) => {
    const customVal = presetInputs[preset.id] || "";
    const msg = preset.template(customVal);
    handleProjectAlert({
      title: preset.defaultTitle,
      message: msg,
      severity: preset.severity,
      position: preset.position,
      blink: preset.blink,
      playSound: preset.playSound,
      icon: preset.icon,
    });
  };

  // Clear everything on screen
  const handleClearAll = () => {
    setActiveMedia(null);
    setActiveAlert(null);
    bcRef.current?.postMessage({ type: "CLEAR_ALL" });
    toastRef.current?.show({
      severity: "info",
      summary: t("media_proj.clear_all", "Clear All"),
      detail: "All media and alerts cleared from projector.",
      life: 2000,
    });
  };

  // Filtered media items
  const filteredMedia = mediaList.filter((item) => {
    const matchesFilter =
      mediaFilter === "all" ||
      (mediaFilter === "image" && item.type === "image") ||
      (mediaFilter === "video" && item.type === "video");
    const matchesSearch =
      !searchQuery || item.name.toLowerCase().includes(searchQuery.toLowerCase());
    return matchesFilter && matchesSearch;
  });

  return (
    <div className="media-projection-page">
      <Toast ref={toastRef} position="top-right" />

      {/* Top Header & Projector Controls Bar */}
      <div className="media-top-bar">
        <div className="media-page-title">
          <i className="pi pi-images title-icon"></i>
          <div>
            <h1>{t("media_proj.title", "Media & Alerts Projection")}</h1>
            <p className="subtitle">
              {t("media_proj.subtitle", "Project images, video presentations, and on-screen alert notifications")}
            </p>
          </div>
        </div>

        <div className="top-projector-actions">
          <Button
            label={projectionActive ? t("media_proj.projector_active", "Projector Active") : t("media_proj.open_projector", "Open Projector Screen")}
            icon="pi pi-external-link"
            className={projectionActive ? "p-button-outlined p-button-success" : "p-button-primary"}
            onClick={handleStartProjection}
            tooltip="Open the secondary projector window (/projector)"
            tooltipOptions={{ position: "bottom" }}
          />

          <Button
            label={isBlackout ? t("media_proj.unblackout", "Un-Blackout") : t("media_proj.blackout", "Blackout")}
            icon="pi pi-eye-slash"
            className={isBlackout ? "p-button-danger" : "p-button-secondary"}
            onClick={handleToggleBlackout}
            tooltip="Immediately black out the projector screen"
            tooltipOptions={{ position: "bottom" }}
          />

          <Button
            label={t("media_proj.clear_all", "Clear All")}
            icon="pi pi-times-circle"
            className="p-button-danger p-button-outlined"
            onClick={handleClearAll}
            tooltip="Clear both media and alert from projector"
            tooltipOptions={{ position: "bottom" }}
          />
        </div>
      </div>

      {/* Main Workspace Layout */}
      <div className="media-workspace">
        {/* Left Column: Live Projector Monitor & Quick Status */}
        <div className="media-sidebar-panel">
          <div className="live-preview-box">
            <div className="preview-header">
              <div className="preview-indicator">
                <span className={`status-dot ${projectionActive ? "online" : "offline"}`}></span>
                <span className="preview-label">{t("media_proj.live_monitor", "LIVE PROJECTOR MONITOR")}</span>
              </div>
              {isBlackout && <span className="blackout-badge">{t("media_proj.blackout", "BLACKOUT")}</span>}
            </div>

            {/* Screen Monitor Simulation */}
            <div className={`screen-monitor ${isBlackout ? "monitor-blackout" : ""}`}>
              {/* Media Layer */}
              {!isBlackout && activeMedia ? (
                <div className="monitor-media-wrap">
                  {activeMedia.type === "image" ? (
                    <img
                      src={activeMedia.objectUrl || activeMedia.url}
                      alt={activeMedia.name}
                      className={`monitor-media-el fit-${activeMedia.fit || "contain"}`}
                    />
                  ) : (
                    <video
                      src={activeMedia.objectUrl || activeMedia.url}
                      autoPlay
                      loop
                      muted
                      playsInline
                      className={`monitor-media-el fit-${activeMedia.fit || "contain"}`}
                    />
                  )}
                </div>
              ) : null}

              {/* Empty state placeholder */}
              {!isBlackout && !activeMedia && !activeAlert && (
                <div className="monitor-empty">
                  <i className="pi pi-desktop"></i>
                  <span>{t("media_proj.screen_empty", "Projector Screen is Empty")}</span>
                </div>
              )}

              {/* Alert Layer Simulation */}
              {!isBlackout && activeAlert && (
                <div
                  className={`monitor-alert-overlay alert-pos-${activeAlert.position} alert-${activeAlert.severity}`}
                >
                  <i className={`pi ${activeAlert.icon || "pi-bell"}`}></i>
                  <span className="monitor-alert-badge">{activeAlert.title}</span>
                  <span className="monitor-alert-text">{activeAlert.message}</span>
                </div>
              )}
            </div>

            {/* Active Media Controls */}
            {activeMedia && (
              <div className="active-media-control-box">
                <div className="active-media-meta">
                  <span className="media-badge-tag">{activeMedia.type.toUpperCase()}</span>
                  <span className="active-name" title={activeMedia.name}>
                    {activeMedia.name}
                  </span>
                  <Button
                    icon="pi pi-times"
                    className="p-button-text p-button-sm p-button-danger"
                    onClick={handleClearMedia}
                    tooltip={t("media_proj.stop_projecting", "Stop projecting media")}
                  />
                </div>

                <div className="media-fit-row">
                  <span className="control-label">{t("media_proj.aspect_fit", "Aspect Fit:")}</span>
                  <div className="fit-toggle-group">
                    <button
                      className={`fit-btn ${activeMedia.fit === "contain" ? "active" : ""}`}
                      onClick={() => handleChangeFit("contain")}
                    >
                      {t("media_proj.fit_contain", "Contain (Letterbox)")}
                    </button>
                    <button
                      className={`fit-btn ${activeMedia.fit === "cover" ? "active" : ""}`}
                      onClick={() => handleChangeFit("cover")}
                    >
                      {t("media_proj.fit_cover", "Cover (Fill)")}
                    </button>
                  </div>
                </div>

                {activeMedia.type === "video" && (
                  <div className="video-controls-row">
                    <Button
                      icon={videoPlaying ? "pi pi-pause" : "pi pi-play"}
                      label={videoPlaying ? t("media_proj.pause", "Pause") : t("media_proj.play", "Play")}
                      className="p-button-sm p-button-outlined"
                      onClick={() => handleVideoAction(videoPlaying ? "pause" : "play")}
                    />
                    <Button
                      icon="pi pi-refresh"
                      label={t("media_proj.restart", "Restart")}
                      className="p-button-sm p-button-outlined"
                      onClick={() => handleVideoAction("restart")}
                    />
                    <Button
                      icon={videoMuted ? "pi pi-volume-off" : "pi pi-volume-up"}
                      className={`p-button-sm ${videoMuted ? "p-button-secondary" : "p-button-info"}`}
                      onClick={() => handleVideoAction("toggle_mute")}
                      tooltip={videoMuted ? t("media_proj.unmute", "Unmute on screen") : t("media_proj.mute", "Mute audio")}
                    />
                    <input
                      type="range"
                      min="0"
                      max="1"
                      step="0.05"
                      value={videoMuted ? 0 : videoVolume}
                      onChange={(e) => handleVolumeChange(parseFloat(e.target.value))}
                      className="volume-slider"
                      title={`Volume: ${Math.round(videoVolume * 100)}%`}
                    />
                  </div>
                )}
              </div>
            )}

            {/* Active Alert Controls */}
            {activeAlert && (
              <div className="active-alert-control-box">
                <div className="alert-meta-row">
                  <span className={`alert-badge-tag alert-${activeAlert.severity}`}>
                    {activeAlert.title}
                  </span>
                  <span className="active-alert-msg">{activeAlert.message}</span>
                  <Button
                    icon="pi pi-times"
                    label={t("media_proj.dismiss_alert", "Dismiss Alert")}
                    className="p-button-sm p-button-danger p-button-outlined"
                    onClick={handleClearAlert}
                  />
                </div>
              </div>
            )}
          </div>

          {/* Quick Alert Presets Panel */}
          <div className="presets-box">
            <h3 className="section-title">
              <i className="pi pi-bolt"></i> {t("media_proj.quick_presets", "Quick Alert Presets")}
            </h3>
            <p className="presets-desc">
              {t("media_proj.presets_desc", "1-click instant announcements for common auditorium and service alerts:")}
            </p>

            <div className="presets-list">
              {presetAlerts.map((preset) => (
                <div key={preset.id} className="preset-card">
                  <div className="preset-header">
                    <span className="preset-name">
                      <i className={`pi ${preset.icon}`}></i> {preset.name}
                    </span>
                    <Button
                      label={t("media_proj.send", "Send")}
                      icon="pi pi-send"
                      className="p-button-sm p-button-warning preset-send-btn"
                      onClick={() => handleTriggerPreset(preset)}
                    />
                  </div>
                  {preset.hasInput && (
                    <div className="preset-input-wrap">
                      <InputText
                        placeholder={preset.placeholder}
                        value={presetInputs[preset.id] || ""}
                        onChange={(e) =>
                          setPresetInputs({ ...presetInputs, [preset.id]: e.target.value })
                        }
                        className="p-inputtext-sm preset-input"
                      />
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Right Column: Tabs (Media Library & Alerts Builder) */}
        <div className="media-main-panel">
          {/* Main Navigation Tabs */}
          <div className="main-tabs-nav">
            <button
              className={`tab-btn ${activeTab === "media" ? "active" : ""}`}
              onClick={() => setActiveTab("media")}
            >
              <i className="pi pi-images"></i>
              <span>{t("media_proj.tab_media", "Media Library (Images & Videos)")}</span>
              <span className="count-pill">{mediaList.length}</span>
            </button>
            <button
              className={`tab-btn ${activeTab === "alerts" ? "active" : ""}`}
              onClick={() => setActiveTab("alerts")}
            >
              <i className="pi pi-megaphone"></i>
              <span>{t("media_proj.tab_alerts", "Alerts & Messages")}</span>
              {activeAlert && <span className="live-pill">{t("media_proj.live", "LIVE")}</span>}
            </button>
          </div>

          {/* TAB 1: MEDIA LIBRARY */}
          {activeTab === "media" && (
            <div className="tab-content media-tab-content">
              {/* Drag & Drop Upload Banner */}
              <div
                className={`upload-dropzone ${isDragging ? "dragging" : ""}`}
                onDragOver={handleDragOver}
                onDragLeave={handleDragLeave}
                onDrop={handleDrop}
                onClick={() => fileInputRef.current?.click()}
              >
                <input
                  type="file"
                  ref={fileInputRef}
                  style={{ display: "none" }}
                  multiple
                  accept="image/*,video/*"
                  onChange={(e) => handleFilesUpload(e.target.files)}
                />
                <i className="pi pi-cloud-upload drop-icon"></i>
                <div className="drop-text">
                  <strong>{t("media_proj.drop_title", "Click to upload or drag & drop images or videos")}</strong>
                  <p>{t("media_proj.drop_subtitle", "Supports PNG, JPG, GIF, WebP, SVG, MP4, WebM, MOV")}</p>
                </div>
                <div className="drop-actions" onClick={(e) => e.stopPropagation()}>
                  <Button
                    label={t("media_proj.upload_files", "Upload Files")}
                    icon="pi pi-upload"
                    className="p-button-outlined p-button-sm"
                    onClick={() => fileInputRef.current?.click()}
                  />
                  <Button
                    label={t("media_proj.add_url", "Add URL")}
                    icon="pi pi-link"
                    className="p-button-text p-button-sm"
                    onClick={() => setShowUrlDialog(true)}
                  />
                </div>
              </div>

              {/* URL Input Modal Dialog */}
              {showUrlDialog && (
                <div className="url-dialog-overlay">
                  <div className="url-dialog">
                    <h3>{t("media_proj.url_dialog_title", "Add Media from Web URL")}</h3>
                    <div className="url-field">
                      <label>{t("media_proj.url_label", "Media Direct URL (Image or Video):")}</label>
                      <InputText
                        value={urlInput}
                        onChange={(e) => setUrlInput(e.target.value)}
                        placeholder="https://example.com/slide.jpg or video.mp4"
                        className="url-input"
                      />
                    </div>
                    <div className="url-field">
                      <label>{t("media_proj.url_title_label", "Label / Title (Optional):")}</label>
                      <InputText
                        value={urlNameInput}
                        onChange={(e) => setUrlNameInput(e.target.value)}
                        placeholder="e.g. Welcome Background"
                        className="url-input"
                      />
                    </div>
                    <div className="url-field">
                      <label>{t("media_proj.url_type_label", "Type:")}</label>
                      <div className="type-toggle">
                        <button
                          type="button"
                          className={urlTypeInput === "image" ? "active" : ""}
                          onClick={() => setUrlTypeInput("image")}
                        >
                          🖼️ {t("media_proj.image", "Image")}
                        </button>
                        <button
                          type="button"
                          className={urlTypeInput === "video" ? "active" : ""}
                          onClick={() => setUrlTypeInput("video")}
                        >
                          🎬 {t("media_proj.video", "Video")}
                        </button>
                      </div>
                    </div>
                    <div className="dialog-actions">
                      <Button
                        label={t("media_proj.cancel", "Cancel")}
                        className="p-button-text p-button-secondary"
                        onClick={() => setShowUrlDialog(false)}
                      />
                      <Button label={t("media_proj.save_media", "Save Media")} icon="pi pi-check" onClick={handleAddUrl} />
                    </div>
                  </div>
                </div>
              )}

              {/* Filter and Search Bar */}
              <div className="media-toolbar">
                <div className="filter-pills">
                  <button
                    className={`pill-btn ${mediaFilter === "all" ? "active" : ""}`}
                    onClick={() => setMediaFilter("all")}
                  >
                    {t("media_proj.filter_all", "All")} ({mediaList.length})
                  </button>
                  <button
                    className={`pill-btn ${mediaFilter === "image" ? "active" : ""}`}
                    onClick={() => setMediaFilter("image")}
                  >
                    🖼️ {t("media_proj.filter_images", "Images")} ({mediaList.filter((m) => m.type === "image").length})
                  </button>
                  <button
                    className={`pill-btn ${mediaFilter === "video" ? "active" : ""}`}
                    onClick={() => setMediaFilter("video")}
                  >
                    🎬 {t("media_proj.filter_videos", "Videos")} ({mediaList.filter((m) => m.type === "video").length})
                  </button>
                </div>

                <div className="search-wrap">
                  <span className="p-input-icon-left">
                    <InputText
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder={t("media_proj.search_placeholder", "Search media by name...")}
                      className="p-inputtext-sm search-input"
                    />
                  </span>
                  {mediaList.length > 0 && (
                    <Button
                      icon="pi pi-trash"
                      label={t("media_proj.clear_library", "Clear Library")}
                      className="p-button-text p-button-danger p-button-sm"
                      onClick={handleClearAllMedia}
                      tooltip="Delete all stored media from browser"
                    />
                  )}
                </div>
              </div>

              {/* Media Grid */}
              {isLoadingMedia ? (
                <div className="media-loading">
                  <i className="pi pi-spin pi-spinner"></i>
                  <p>{t("media_proj.loading", "Loading media library...")}</p>
                </div>
              ) : filteredMedia.length === 0 ? (
                <div className="empty-media-state">
                  <i className="pi pi-images empty-icon"></i>
                  <h3>{t("media_proj.empty_title", "No media items found")}</h3>
                  <p>
                    {searchQuery
                      ? t("media_proj.empty_search", "No media matches your search query.")
                      : t("media_proj.empty_desc", "Upload images or videos above to start building your projection library.")}
                  </p>
                  <Button
                    label={t("media_proj.upload_first", "Upload Your First Image or Video")}
                    icon="pi pi-upload"
                    className="p-button-sm p-button-outlined"
                    onClick={() => fileInputRef.current?.click()}
                  />
                </div>
              ) : (
                <div className="media-grid">
                  {filteredMedia.map((item) => {
                    const isProjectingThis = activeMedia?.id === item.id;
                    return (
                      <div
                        key={item.id}
                        className={`media-card ${isProjectingThis ? "projecting-now" : ""}`}
                        onClick={() => handleProjectMedia(item)}
                      >
                        <div className="card-thumb-wrap">
                          {item.type === "image" ? (
                            <img
                              src={item.objectUrl || item.url}
                              alt={item.name}
                              className="card-thumb-img"
                              loading="lazy"
                            />
                          ) : (
                            <div className="card-thumb-video-wrap">
                              <video
                                src={item.objectUrl || item.url}
                                muted
                                preload="metadata"
                                className="card-thumb-video"
                              />
                              <div className="video-play-indicator">
                                <i className="pi pi-play"></i>
                              </div>
                            </div>
                          )}

                          <span className={`media-type-pill ${item.type}`}>
                            {item.type === "image" ? t("media_proj.image", "IMAGE").toUpperCase() : t("media_proj.video", "VIDEO").toUpperCase()}
                          </span>

                          {isProjectingThis && (
                            <span className="live-overlay-pill">
                              <span className="pulse-dot"></span> {t("media_proj.live_on_screen", "LIVE ON SCREEN")}
                            </span>
                          )}

                          <button
                            className="delete-card-btn"
                            title="Delete media"
                            onClick={(e) => handleDeleteMedia(e, item.id)}
                          >
                            <i className="pi pi-trash"></i>
                          </button>
                        </div>

                        <div className="card-info">
                          <span className="card-title" title={item.name}>
                            {item.name}
                          </span>
                          <div className="card-footer">
                            <span className="card-size">
                              {item.size
                                ? `${(item.size / (1024 * 1024)).toFixed(1)} MB`
                                : t("media_proj.web_link", "Web link")}
                            </span>
                            <Button
                              label={isProjectingThis ? t("media_proj.active", "Active") : t("media_proj.project", "Project")}
                              icon={isProjectingThis ? "pi pi-check" : "pi pi-desktop"}
                              className={`p-button-sm ${
                                isProjectingThis ? "p-button-success" : "p-button-primary"
                              }`}
                              onClick={(e) => {
                                e.stopPropagation();
                                handleProjectMedia(item);
                              }}
                            />
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* TAB 2: ALERTS & MESSAGES BUILDER */}
          {activeTab === "alerts" && (
            <div className="tab-content alerts-tab-content">
              <div className="alert-builder-card">
                <div className="builder-header">
                  <h3>
                    <i className="pi pi-megaphone"></i> {t("media_proj.compose_alert", "Compose Projection Alert")}
                  </h3>
                  <p>
                    {t("media_proj.compose_desc", "Broadcast an alert banner overlay or a full-screen announcement on the projector screen.")}
                  </p>
                </div>

                <div className="builder-form">
                  <div className="form-row">
                    <div className="form-group flex-1">
                      <label className="field-label">{t("media_proj.alert_title_label", "Alert Title / Badge:")}</label>
                      <InputText
                        value={alertTitle}
                        onChange={(e) => setAlertTitle(e.target.value)}
                        placeholder="e.g. URGENT, PARKING NOTICE, NURSERY"
                        className="w-full"
                      />
                    </div>

                    <div className="form-group flex-1">
                      <label className="field-label">{t("media_proj.severity_label", "Severity / Color Theme:")}</label>
                      <div className="severity-selector">
                        <button
                          type="button"
                          className={`sev-btn sev-warning ${alertSeverity === "warning" ? "selected" : ""}`}
                          onClick={() => setAlertSeverity("warning")}
                        >
                          🟡 {t("media_proj.sev_warning", "Warning (Amber)")}
                        </button>
                        <button
                          type="button"
                          className={`sev-btn sev-danger ${alertSeverity === "danger" ? "selected" : ""}`}
                          onClick={() => setAlertSeverity("danger")}
                        >
                          🔴 {t("media_proj.sev_danger", "Urgent (Red)")}
                        </button>
                        <button
                          type="button"
                          className={`sev-btn sev-info ${alertSeverity === "info" ? "selected" : ""}`}
                          onClick={() => setAlertSeverity("info")}
                        >
                          🔵 {t("media_proj.sev_info", "Info (Blue)")}
                        </button>
                        <button
                          type="button"
                          className={`sev-btn sev-success ${alertSeverity === "success" ? "selected" : ""}`}
                          onClick={() => setAlertSeverity("success")}
                        >
                          🟢 {t("media_proj.sev_success", "Normal (Green)")}
                        </button>
                      </div>
                    </div>
                  </div>

                  <div className="form-group">
                    <label className="field-label">{t("media_proj.alert_message_label", "Alert Message Text:")}</label>
                    <InputTextarea
                      value={alertMessage}
                      onChange={(e) => setAlertMessage(e.target.value)}
                      rows={3}
                      placeholder={t("media_proj.alert_message_placeholder", "Enter the alert text to project on screen (e.g. Please move vehicle ABC-123)...")}
                      className="w-full alert-textarea"
                    />
                  </div>

                  <div className="form-row options-row">
                    <div className="form-group">
                      <label className="field-label">{t("media_proj.position_label", "Screen Position:")}</label>
                      <div className="position-selector">
                        <button
                          type="button"
                          className={`pos-btn ${alertPosition === "bottom" ? "selected" : ""}`}
                          onClick={() => setAlertPosition("bottom")}
                        >
                          ⬇️ {t("media_proj.pos_bottom", "Bottom Banner (Overlay)")}
                        </button>
                        <button
                          type="button"
                          className={`pos-btn ${alertPosition === "top" ? "selected" : ""}`}
                          onClick={() => setAlertPosition("top")}
                        >
                          ⬆️ {t("media_proj.pos_top", "Top Banner (Overlay)")}
                        </button>
                        <button
                          type="button"
                          className={`pos-btn ${alertPosition === "fullscreen" ? "selected" : ""}`}
                          onClick={() => setAlertPosition("fullscreen")}
                        >
                          🖥️ {t("media_proj.pos_fullscreen", "Fullscreen Announcement")}
                        </button>
                      </div>
                    </div>

                    <div className="form-group">
                      <label className="field-label">{t("media_proj.timer_label", "Auto-Dismiss Timer:")}</label>
                      <div className="timer-selector">
                        {[0, 10, 20, 30, 60].map((sec) => (
                          <button
                            key={sec}
                            type="button"
                            className={`timer-btn ${alertAutoDismiss === sec ? "selected" : ""}`}
                            onClick={() => setAlertAutoDismiss(sec)}
                          >
                            {sec === 0 ? t("media_proj.manual_only", "Manual Only") : `${sec}s`}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  <div className="form-checkboxes">
                    <label className="custom-checkbox">
                      <input
                        type="checkbox"
                        checked={alertMarquee}
                        onChange={(e) => setAlertMarquee(e.target.checked)}
                      />
                      <span>{t("media_proj.opt_marquee", "Scrolling Marquee Ticker (Recommended for longer text)")}</span>
                    </label>

                    <label className="custom-checkbox">
                      <input
                        type="checkbox"
                        checked={alertBlink}
                        onChange={(e) => setAlertBlink(e.target.checked)}
                      />
                      <span>{t("media_proj.opt_pulse", "Pulsing Attention Glow")}</span>
                    </label>

                    <label className="custom-checkbox">
                      <input
                        type="checkbox"
                        checked={alertPlaySound}
                        onChange={(e) => setAlertPlaySound(e.target.checked)}
                      />
                      <span>{t("media_proj.opt_sound", "Play Alert Audio Chime on Screen")}</span>
                    </label>
                  </div>

                  {/* Actions */}
                  <div className="builder-actions">
                    <Button
                      label={t("media_proj.project_alert_now", "PROJECT ALERT NOW")}
                      icon="pi pi-send"
                      className="p-button-warning p-button-lg project-alert-btn"
                      onClick={() => handleProjectAlert({})}
                    />

                    {activeAlert && (
                      <Button
                        label={t("media_proj.dismiss_clear_alert", "DISMISS / CLEAR ALERT")}
                        icon="pi pi-times"
                        className="p-button-danger p-button-outlined"
                        onClick={handleClearAlert}
                      />
                    )}
                  </div>
                </div>
              </div>

              {/* Alert History Section */}
              <div className="alert-history-card">
                <div className="history-header">
                  <h3>
                    <i className="pi pi-history"></i> {t("media_proj.recent_alerts", "Recent Alerts")}
                  </h3>
                  {recentAlerts.length > 0 && (
                    <Button
                      label={t("media_proj.clear_history", "Clear History")}
                      icon="pi pi-trash"
                      className="p-button-text p-button-sm p-button-secondary"
                      onClick={() => {
                        clearAlertHistory();
                        setRecentAlerts([]);
                      }}
                    />
                  )}
                </div>

                {recentAlerts.length === 0 ? (
                  <p className="empty-history-text">{t("media_proj.no_recent_alerts", "No recent alerts recorded.")}</p>
                ) : (
                  <div className="history-list">
                    {recentAlerts.map((hist) => (
                      <div key={hist.id} className="history-item">
                        <div className="history-meta">
                          <span className={`hist-badge alert-${hist.severity}`}>
                            {hist.title || "ALERT"}
                          </span>
                          <span className="hist-pos">({hist.position})</span>
                          <span className="hist-text">{hist.message}</span>
                        </div>
                        <Button
                          label={t("media_proj.resend", "Re-Send")}
                          icon="pi pi-replay"
                          className="p-button-sm p-button-outlined"
                          onClick={() => handleProjectAlert(hist)}
                        />
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default MediaProjection;
