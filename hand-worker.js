let handLandmarker = null;
let lastTs = -1;

self.onmessage = async (ev) => {
  const msg = ev.data;
  if (!msg) return;

  if (msg.type === "init") {
    try {
      const { FilesetResolver, HandLandmarker } = await import(
        "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.3"
      );
      const vision = await FilesetResolver.forVisionTasks(msg.wasmUrl);
      const baseOpts = {
        runningMode: "VIDEO",
        numHands: 2,
        minHandDetectionConfidence: 0.55,
        minHandPresenceConfidence: 0.55,
        minTrackingConfidence: 0.55,
      };
      let delegate = "CPU";
      try {
        handLandmarker = await HandLandmarker.createFromOptions(vision, {
          ...baseOpts,
          baseOptions: { modelAssetPath: msg.modelUrl, delegate: "CPU" },
        });
      } catch (_) {
        delegate = "GPU";
        handLandmarker = await HandLandmarker.createFromOptions(vision, {
          ...baseOpts,
          baseOptions: { modelAssetPath: msg.modelUrl, delegate: "GPU" },
        });
      }
      if (typeof OffscreenCanvas !== "undefined") {
        try {
          const oc = new OffscreenCanvas(64, 64);
          oc.getContext("2d");
          lastTs = 0;
          handLandmarker.detectForVideo(oc, 0);
        } catch (_) {}
      }
      self.postMessage({ type: "ready", delegate });
    } catch (err) {
      self.postMessage({
        type: "error",
        message: String((err && err.message) || err),
      });
    }
    return;
  }

  if (msg.type === "frame") {
    const bmp = msg.bitmap;
    try {
      if (!handLandmarker || !bmp) {
        self.postMessage({ type: "result", landmarks: [], ts: msg.ts });
        return;
      }
      const safeTs = msg.ts > lastTs ? msg.ts : lastTs + 1;
      lastTs = safeTs;
      const res = handLandmarker.detectForVideo(bmp, safeTs);
      self.postMessage({
        type: "result",
        landmarks: res && res.landmarks ? res.landmarks : [],
        ts: msg.ts,
      });
    } catch (_) {
      self.postMessage({ type: "result", landmarks: [], ts: msg.ts });
    } finally {
      if (bmp && typeof bmp.close === "function") {
        bmp.close();
      }
    }
  }
};
