import React, { useState, useRef } from "react";
import {
  Modal, View, Text, TouchableOpacity,
  StyleSheet, Alert, Platform,
} from "react-native";
import RNFS from "react-native-fs";
import FileViewer from "react-native-file-viewer";

const UpdateModal = ({ visible, forceUpdate = false, apkUrl, onDismiss }) => {
  const [status, setStatus]     = useState("idle"); // idle | downloading | done | error
  const [progress, setProgress] = useState(0);
  const jobIdRef                = useRef(null);

  const startDownload = async () => {
    if (!apkUrl) {
      Alert.alert("Error", "Download URL not available.");
      return;
    }

    setStatus("downloading");
    setProgress(0);

    // Save to cache dir — no storage permission needed on Android 10+
    const destPath = `${RNFS.CachesDirectoryPath}/update.apk`;

    // Delete old file if exists
    const exists = await RNFS.exists(destPath);
    if (exists) await RNFS.unlink(destPath);

    const { jobId, promise } = RNFS.downloadFile({
      fromUrl: apkUrl,
      toFile: destPath,
      progress: ({ contentLength, bytesWritten }) => {
        if (contentLength > 0) {
          setProgress(Math.round((bytesWritten / contentLength) * 100));
        }
      },
      progressDivider: 1,
    });

    jobIdRef.current = jobId;

    try {
      const result = await promise;
      if (result.statusCode === 200) {
        setStatus("done");
        // Open the APK — Android system installer takes over
        await FileViewer.open(destPath, {
          showOpenWithDialog: false,
          mimeType: "application/vnd.android.package-archive",
        });
      } else {
        throw new Error(`HTTP ${result.statusCode}`);
      }
    } catch (err) {
      console.log("Download/install error:", err);
      setStatus("error");
    }
  };

  const cancelDownload = () => {
    if (jobIdRef.current !== null) {
      RNFS.stopDownload(jobIdRef.current);
      jobIdRef.current = null;
    }
    setStatus("idle");
    setProgress(0);
    if (!forceUpdate) onDismiss?.();
  };

  const retry = () => {
    setStatus("idle");
    setProgress(0);
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={() => { if (!forceUpdate && status === "idle") onDismiss?.(); }}
    >
      <View style={styles.backdrop}>
        <View style={styles.card}>

          {/* Icon */}
          <View style={styles.iconWrap}>
            <Text style={styles.iconEmoji}>
              {status === "error" ? "⚠️" : status === "done" ? "✅" : "⬆️"}
            </Text>
          </View>

          {/* Title */}
          <Text style={styles.title}>
            {status === "error"
              ? "Download Failed"
              : status === "done"
              ? "Ready to Install"
              : forceUpdate
              ? "Update Required"
              : "Update Available"}
          </Text>

          {/* Body */}
          <Text style={styles.body}>
            {status === "downloading"
              ? "Downloading update, please wait..."
              : status === "error"
              ? "Something went wrong. Please try again."
              : status === "done"
              ? "The installer will open now. Tap Install when prompted."
              : forceUpdate
              ? "A mandatory update is required to continue using the app."
              : "A new version is available with improvements and fixes."}
          </Text>

          {/* Progress bar — only during download */}
          {status === "downloading" && (
            <View style={styles.progressWrap}>
              <View style={styles.progressTrack}>
                <View style={[styles.progressFill, { width: `${progress}%` }]} />
              </View>
              <Text style={styles.progressText}>{progress}%</Text>
            </View>
          )}

          {/* Action buttons */}
          {status === "idle" && (
            <>
              <TouchableOpacity
                style={styles.primaryBtn}
                onPress={startDownload}
                activeOpacity={0.85}
              >
                <Text style={styles.primaryBtnText}>Download & Install</Text>
              </TouchableOpacity>
              {!forceUpdate && (
                <TouchableOpacity style={styles.laterBtn} onPress={onDismiss}>
                  <Text style={styles.laterBtnText}>Maybe Later</Text>
                </TouchableOpacity>
              )}
            </>
          )}

          {status === "downloading" && (
            <TouchableOpacity style={styles.cancelBtn} onPress={cancelDownload}>
              <Text style={styles.cancelBtnText}>Cancel</Text>
            </TouchableOpacity>
          )}

          {status === "error" && (
            <TouchableOpacity style={styles.primaryBtn} onPress={retry}>
              <Text style={styles.primaryBtnText}>Try Again</Text>
            </TouchableOpacity>
          )}

          {/* done state — installer already launched, nothing to tap */}
          {status === "done" && (
            <Text style={styles.hintText}>
              Follow the installer prompts to complete the update.
            </Text>
          )}
        </View>
      </View>
    </Modal>
  );
};

export default UpdateModal;

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.6)",
    justifyContent: "center",
    alignItems: "center",
    padding: 24,
  },
  card: {
    width: "100%",
    maxWidth: 340,
    backgroundColor: "#fff",
    borderRadius: 20,
    padding: 28,
    alignItems: "center",
    elevation: 12,
    shadowColor: "#000",
    shadowOpacity: 0.2,
    shadowRadius: 20,
    shadowOffset: { width: 0, height: 8 },
  },
  iconWrap: {
    width: 68, height: 68, borderRadius: 34,
    backgroundColor: "#EEF4FF",
    alignItems: "center", justifyContent: "center",
    marginBottom: 16,
  },
  iconEmoji: { fontSize: 30 },
  title: {
    fontSize: 20, fontWeight: "700", color: "#111",
    marginBottom: 10, textAlign: "center",
  },
  body: {
    fontSize: 14, color: "#555",
    textAlign: "center", lineHeight: 21,
    marginBottom: 22,
  },

  // Progress bar
  progressWrap: { width: "100%", marginBottom: 20, alignItems: "center" },
  progressTrack: {
    width: "100%", height: 8, borderRadius: 4,
    backgroundColor: "#E8ECEF", overflow: "hidden",
  },
  progressFill: {
    height: "100%", borderRadius: 4,
    backgroundColor: "#1A56DB",
  },
  progressText: {
    marginTop: 6, fontSize: 13, color: "#888",
  },

  primaryBtn: {
    width: "100%", backgroundColor: "#1A56DB",
    paddingVertical: 14, borderRadius: 12,
    alignItems: "center", marginBottom: 10,
  },
  primaryBtnText: { color: "#fff", fontSize: 15, fontWeight: "600" },

  cancelBtn: {
    width: "100%", borderWidth: 1, borderColor: "#ddd",
    paddingVertical: 13, borderRadius: 12, alignItems: "center",
  },
  cancelBtnText: { color: "#666", fontSize: 15 },

  laterBtn: { paddingVertical: 10 },
  laterBtnText: { color: "#888", fontSize: 14 },

  hintText: { fontSize: 13, color: "#888", textAlign: "center", marginTop: 4 },
});