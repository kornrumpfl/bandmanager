import React, { useEffect, useState, useRef, useCallback } from "react";
import "./ProjectorWindow.css";

const ProjectorWindow = () => {
  const [currentBlock, setCurrentBlock] = useState(null);
  const [fontSize, setFontSize] = useState("5vh");
  const [activePhraseIndex, setActivePhraseIndex] = useState(null);
  const [highlightPhrase, setHighlightPhrase] = useState(true);
  const [isBlackout, setIsBlackout] = useState(false);

  // Media state (image or video)
  const [currentMedia, setCurrentMedia] = useState(null);

  // Alert state
  const [currentAlert, setCurrentAlert] = useState(null);

  const videoRef = useRef(null);
  const alertTimeoutRef = useRef(null);
  const mediaBlobUrlRef = useRef(null);

  const playAlertChime = useCallback(() => {
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      if (ctx.state === "suspended") {
        ctx.resume();
      }
      const playTone = (freq, start, duration) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(freq, ctx.currentTime + start);
        gain.gain.setValueAtTime(0, ctx.currentTime + start);
        gain.gain.linearRampToValueAtTime(0.28, ctx.currentTime + start + 0.03);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + start + duration);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(ctx.currentTime + start);
        osc.stop(ctx.currentTime + start + duration);
      };
      // Pleasant two-tone chime (D5 -> A5)
      playTone(587.33, 0, 0.4);
      playTone(880.0, 0.22, 0.65);
    } catch (err) {
      console.warn("Chime failed:", err);
    }
  }, []);

  useEffect(() => {
    // Listen for projection updates
    const bc = new BroadcastChannel("projection_sync");

    // Announce ready to any controlling windows
    bc.postMessage({ type: "PROJECTOR_READY" });

    bc.onmessage = (event) => {
      const { type, payload } = event.data || {};

      if (type === "UPDATE_LYRICS") {
        setCurrentBlock(payload.block);
        if (payload.fontSize) setFontSize(payload.fontSize);
        if (payload.activePhraseIndex !== undefined) {
          setActivePhraseIndex(payload.activePhraseIndex);
        }
        if (payload.highlightPhrase !== undefined) {
          setHighlightPhrase(Boolean(payload.highlightPhrase));
        }
      } else if (type === "UPDATE_PHRASE") {
        if (payload.activePhraseIndex !== undefined) {
          setActivePhraseIndex(payload.activePhraseIndex);
        }
        if (payload.highlightPhrase !== undefined) {
          setHighlightPhrase(Boolean(payload.highlightPhrase));
        }
      } else if (type === "CLEAR_LYRICS") {
        setCurrentBlock(null);
        setActivePhraseIndex(null);
      } else if (type === "UPDATE_CONFIG") {
        if (payload.fontSize) setFontSize(payload.fontSize);
        if (payload.highlightPhrase !== undefined) {
          setHighlightPhrase(Boolean(payload.highlightPhrase));
        }
        if (payload.activePhraseIndex !== undefined) {
          setActivePhraseIndex(payload.activePhraseIndex);
        }
        if (payload.colors) {
          setCurrentBlock((prev) =>
            prev
              ? {
                ...prev,
                colors: { ...(prev.colors || {}), ...payload.colors },
              }
              : prev
          );
        }
      } else if (type === "SET_BLACKOUT") {
        setIsBlackout(Boolean(payload.blackout));
      } else if (type === "CLOSE_PROJECTOR") {
        setCurrentBlock(null);
        setActivePhraseIndex(null);
        setCurrentMedia(null);
        setCurrentAlert(null);
        setIsBlackout(false);
        if (alertTimeoutRef.current) {
          clearTimeout(alertTimeoutRef.current);
          alertTimeoutRef.current = null;
        }
        if (mediaBlobUrlRef.current) {
          try {
            URL.revokeObjectURL(mediaBlobUrlRef.current);
          } catch (e) { }
          mediaBlobUrlRef.current = null;
        }
        if (document.fullscreenElement && document.exitFullscreen) {
          document.exitFullscreen().catch(() => { });
        }
        window.close();
      } else if (type === "SET_MEDIA") {
        // Revoke previous blob URL if managed locally
        if (mediaBlobUrlRef.current) {
          try {
            URL.revokeObjectURL(mediaBlobUrlRef.current);
          } catch (e) {
            // Ignore
          }
          mediaBlobUrlRef.current = null;
        }

        let mediaUrl = payload?.url || "";
        if (payload?.blob) {
          try {
            mediaUrl = URL.createObjectURL(payload.blob);
            mediaBlobUrlRef.current = mediaUrl;
          } catch (e) {
            console.warn("Could not create object URL from blob:", e);
          }
        }

        setCurrentMedia(
          payload
            ? {
              ...payload,
              url: mediaUrl,
            }
            : null
        );
      } else if (type === "CLEAR_MEDIA") {
        if (mediaBlobUrlRef.current) {
          try {
            URL.revokeObjectURL(mediaBlobUrlRef.current);
          } catch (e) { }
          mediaBlobUrlRef.current = null;
        }
        setCurrentMedia(null);
      } else if (type === "MEDIA_CONTROL") {
        if (!videoRef.current) return;
        const action = payload?.action;
        if (action === "play") {
          videoRef.current.play().catch((err) => console.warn("Video play error:", err));
        } else if (action === "pause") {
          videoRef.current.pause();
        } else if (action === "restart") {
          videoRef.current.currentTime = 0;
          videoRef.current.play().catch((err) => console.warn("Video restart error:", err));
        } else if (action === "set_volume") {
          if (payload.volume !== undefined) {
            videoRef.current.volume = Math.max(0, Math.min(1, payload.volume));
            videoRef.current.muted = false;
          }
        } else if (action === "toggle_mute") {
          videoRef.current.muted = !videoRef.current.muted;
        }
      } else if (type === "SET_ALERT") {
        if (alertTimeoutRef.current) {
          clearTimeout(alertTimeoutRef.current);
          alertTimeoutRef.current = null;
        }

        if (payload && payload.active !== false && payload.message) {
          setCurrentAlert(payload);
          if (payload.playSound) {
            playAlertChime();
          }
          if (payload.autoDismissSeconds && payload.autoDismissSeconds > 0) {
            alertTimeoutRef.current = setTimeout(() => {
              setCurrentAlert(null);
            }, payload.autoDismissSeconds * 1000);
          }
        } else {
          setCurrentAlert(null);
        }
      } else if (type === "CLEAR_ALERT") {
        if (alertTimeoutRef.current) {
          clearTimeout(alertTimeoutRef.current);
          alertTimeoutRef.current = null;
        }
        setCurrentAlert(null);
      } else if (type === "CLEAR_ALL") {
        setCurrentBlock(null);
        setActivePhraseIndex(null);
        setCurrentMedia(null);
        setCurrentAlert(null);
      }
    };

    // Attempt to request fullscreen when loaded
    const requestFullScreen = async () => {
      try {
        if (document.documentElement.requestFullscreen) {
          await document.documentElement.requestFullscreen();
        }
      } catch (err) {
        console.warn("Could not request fullscreen:", err);
      }
    };

    document.body.addEventListener("click", requestFullScreen, { once: true });

    return () => {
      bc.close();
      document.body.removeEventListener("click", requestFullScreen);
      if (alertTimeoutRef.current) {
        clearTimeout(alertTimeoutRef.current);
      }
      if (mediaBlobUrlRef.current) {
        try {
          URL.revokeObjectURL(mediaBlobUrlRef.current);
        } catch (e) { }
      }
    };
  }, [playAlertChime]);

  const hasThreeTranslations = Boolean(
    currentBlock &&
    currentBlock.pt?.length &&
    currentBlock.de?.length &&
    currentBlock.third?.length
  );

  return (
    <div className={`projector-container ${isBlackout ? "projector-blackout" : ""}`}>
      {/* Media Layer (Image or Video) */}
      {!isBlackout && currentMedia && (
        <div className="projector-media-layer">
          {currentMedia.mediaType === "image" ? (
            <img
              src={currentMedia.url}
              alt={currentMedia.name || "Projected Media"}
              className={`projector-media-element fit-${currentMedia.fit || "contain"}`}
            />
          ) : currentMedia.mediaType === "video" ? (
            <video
              ref={videoRef}
              src={currentMedia.url}
              autoPlay
              loop={currentMedia.loop !== false}
              muted={currentMedia.muted ?? true}
              playsInline
              className={`projector-media-element fit-${currentMedia.fit || "contain"}`}
            />
          ) : null}
        </div>
      )}

      {/* Lyrics / Bible Text Layer */}
      {currentBlock && !isBlackout && (
        <div
          className={`lyrics-block ${hasThreeTranslations ? "three-translations" : ""} ${currentMedia ? "with-media-bg" : ""
            }`}
          style={{ fontSize: fontSize }}
        >
          {currentBlock.pt &&
            currentBlock.pt.map((line, i) => {
              const isHighlighted = highlightPhrase && activePhraseIndex === i;
              const isDimmed = highlightPhrase && activePhraseIndex !== null && activePhraseIndex !== i;
              const isRef = currentBlock.isBible && line.startsWith("— ");
              return (
                <div
                  key={`pt-${i}`}
                  className={`lyric-line pt-line ${isRef ? "bible-ref-line" : ""} ${isHighlighted ? "phrase-active" : ""
                    } ${isDimmed ? "phrase-dimmed" : ""}`}
                  style={currentBlock.colors?.pt ? { color: currentBlock.colors.pt } : undefined}
                >
                  {line}
                </div>
              );
            })}
          {currentBlock.de &&
            currentBlock.de.map((line, i) => {
              const isHighlighted = highlightPhrase && activePhraseIndex === i;
              const isDimmed = highlightPhrase && activePhraseIndex !== null && activePhraseIndex !== i;
              const isRef = currentBlock.isBible && line.startsWith("— ");
              return (
                <div
                  key={`de-${i}`}
                  className={`lyric-line de-line ${isRef ? "bible-ref-line" : ""} ${isHighlighted ? "phrase-active" : ""
                    } ${isDimmed ? "phrase-dimmed" : ""}`}
                  style={currentBlock.colors?.de ? { color: currentBlock.colors.de } : undefined}
                >
                  {line}
                </div>
              );
            })}
          {currentBlock.third &&
            currentBlock.third.map((line, i) => {
              const isHighlighted = highlightPhrase && activePhraseIndex === i;
              const isDimmed = highlightPhrase && activePhraseIndex !== null && activePhraseIndex !== i;
              const isRef = currentBlock.isBible && line.startsWith("— ");
              return (
                <div
                  key={`third-${i}`}
                  className={`lyric-line third-line ${isRef ? "bible-ref-line" : ""} ${isHighlighted ? "phrase-active" : ""
                    } ${isDimmed ? "phrase-dimmed" : ""}`}
                  style={currentBlock.colors?.third ? { color: currentBlock.colors.third } : undefined}
                >
                  {line}
                </div>
              );
            })}
        </div>
      )}

      {/* Alert Overlay Layer */}
      {!isBlackout && currentAlert && currentAlert.active !== false && currentAlert.message && (
        <>
          {currentAlert.position === "fullscreen" ? (
            <div
              className={`projector-alert-fullscreen alert-severity-${currentAlert.severity || "warning"
                } ${currentAlert.blink ? "alert-pulse" : ""}`}
            >
              <div className="alert-fullscreen-card">
                {currentAlert.icon && (
                  <div className="alert-fullscreen-icon-wrap">
                    <i className={`pi ${currentAlert.icon} alert-fullscreen-icon`}></i>
                  </div>
                )}
                {currentAlert.title && (
                  <div className="alert-fullscreen-title">{currentAlert.title}</div>
                )}
                <div className="alert-fullscreen-message">{currentAlert.message}</div>
              </div>
            </div>
          ) : (
            <div
              className={`projector-alert-banner alert-pos-${currentAlert.position || "bottom"
                } alert-severity-${currentAlert.severity || "warning"} ${currentAlert.blink ? "alert-pulse" : ""
                }`}
            >
              <div className="alert-banner-inner">
                {currentAlert.icon && (
                  <div className="alert-banner-icon-badge">
                    <i className={`pi ${currentAlert.icon} alert-banner-icon`}></i>
                  </div>
                )}
                {currentAlert.title && (
                  <span className="alert-banner-badge">{currentAlert.title}</span>
                )}
                <div
                  className={`alert-banner-text-track ${currentAlert.marquee ? "marquee-enabled" : ""
                    }`}
                >
                  <span className="alert-banner-text">{currentAlert.message}</span>
                </div>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
};

export default ProjectorWindow;
