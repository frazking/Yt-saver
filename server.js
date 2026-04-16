import express from "express";
import { spawn } from "child_process";
import { fileURLToPath } from "url";
import { dirname, join } from "path";

const __dirname = dirname(fileURLToPath(import.meta.url));
const app = express();
const PORT = process.env.PORT || 3000;

// Serve built frontend
app.use(express.static(join(__dirname, "public")));

// ── Helper: sanitize YouTube URL ──────────────────────────────────────────────
function sanitizeUrl(raw) {
  return raw.replace(/^[a-z]+(?=https?:\/\/)/i, "").trim();
}

// ── GET /api/youtube/info ─────────────────────────────────────────────────────
app.get("/api/youtube/info", async (req, res) => {
  const raw = req.query.url;
  if (!raw) return res.status(400).json({ error: "url query param required" });
  const url = sanitizeUrl(raw);

  const args = [
    "--dump-json",
    "--no-playlist",
    "--no-warnings",
    "--quiet",
    url,
  ];

  let output = "";
  let errOutput = "";

  const proc = spawn("yt-dlp", args);
  proc.stdout.on("data", (d) => (output += d));
  proc.stderr.on("data", (d) => (errOutput += d));

  proc.on("close", (code) => {
    if (code !== 0) {
      console.error("yt-dlp error:", errOutput);
      return res.status(400).json({ error: "Failed to fetch video info. Check the URL." });
    }
    try {
      const info = JSON.parse(output);
      const tags = info.tags || [];
      const hashtags = tags
        .slice(0, 20)
        .map((t) => (t.startsWith("#") ? t : `#${t.replace(/\s+/g, "")}`));

      const formats = info.formats || [];
      const heights = [
        ...new Set(
          formats
            .filter((f) => f.height && f.vcodec !== "none")
            .map((f) => f.height)
        ),
      ].sort((a, b) => b - a);

      const availableQualities = heights.map((h) => `${h}p`);

      const downloadUrl = `/api/youtube/download?url=${encodeURIComponent(url)}`;

      res.json({
        title: info.title || "Unknown",
        thumbnail: info.thumbnail || "",
        duration: info.duration || null,
        viewCount: info.view_count || null,
        hashtags,
        availableQualities,
        downloadUrl,
      });
    } catch (e) {
      res.status(500).json({ error: "Failed to parse video info" });
    }
  });
});

// ── GET /api/youtube/download ─────────────────────────────────────────────────
app.get("/api/youtube/download", (req, res) => {
  const raw = req.query.url;
  const quality = req.query.quality || "720p";
  if (!raw) return res.status(400).json({ error: "url required" });
  const url = sanitizeUrl(raw);

  const height = parseInt(quality.replace("p", ""), 10) || 720;

  const ytdlpArgs = [
    "--no-playlist",
    "--no-warnings",
    "-f",
    `bestvideo[height<=${height}][ext=mp4]+bestaudio[ext=m4a]/bestvideo[height<=${height}]+bestaudio/best[height<=${height}]/best`,
    "-o",
    "-",
    url,
  ];

  const ffmpegArgs = [
    "-i", "pipe:0",
    "-c:v", "copy",
    "-c:a", "aac",
    "-movflags", "frag_keyframe+empty_moov+default_base_moof",
    "-f", "mp4",
    "pipe:1",
  ];

  const safeTitle = `video-${quality}`;
  res.setHeader("Content-Disposition", `attachment; filename="${safeTitle}.mp4"`);
  res.setHeader("Content-Type", "video/mp4");

  const ytdlp = spawn("yt-dlp", ytdlpArgs);
  const ffmpeg = spawn("ffmpeg", ffmpegArgs, { stdio: ["pipe", "pipe", "pipe"] });

  ytdlp.stdout.pipe(ffmpeg.stdin);
  ffmpeg.stdout.pipe(res);

  const cleanup = () => {
    try { ytdlp.kill("SIGTERM"); } catch {}
    try { ffmpeg.kill("SIGTERM"); } catch {}
  };

  req.on("close", cleanup);
  req.on("aborted", cleanup);

  ytdlp.on("error", (err) => { console.error("yt-dlp error:", err); cleanup(); });
  ffmpeg.on("error", (err) => { console.error("ffmpeg error:", err); cleanup(); });

  ffmpeg.on("close", (code) => {
    if (code !== 0) console.error("ffmpeg exited with code:", code);
    res.end();
  });
});

// ── SPA fallback ──────────────────────────────────────────────────────────────
app.get("*", (req, res) => {
  res.sendFile(join(__dirname, "public", "index.html"));
});

app.listen(PORT, () => {
  console.log(`YT Saver running on http://localhost:${PORT}`);
});
