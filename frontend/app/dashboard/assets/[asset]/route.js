import { readFile } from "node:fs/promises";
import path from "node:path";
import { readDashboardFile } from "../../../dashboard-template.js";

const assetTypes = new Map([
  ["leaflet.js", "text/javascript; charset=utf-8"],
  ["leaflet.css", "text/css; charset=utf-8"],
  ["leaflet-LICENSE.txt", "text/plain; charset=utf-8"],
  ["styles.css", "text/css; charset=utf-8"],

]);

const pdfModules = new Set(["itinerary-pdf.js", "schedule-data.js"]);

export async function GET(_request, { params }) {
  const { asset } = await params;
  if (asset === "ha-long.webm") {
    const video = await readDashboardFile("assets/ha-long.webm", null);
    const headers = {
      "Content-Type": "video/webm", "Accept-Ranges": "bytes",
      "Cache-Control": "public, max-age=86400",
    };
    const range = /^bytes=(\d+)-(\d*)$/.exec(_request.headers.get("range") || "");
    if (!range) return new Response(video, { headers });
    const start = Number(range[1]);
    const end = Math.min(Number(range[2] || video.length - 1), video.length - 1);
    if (start > end) return new Response(null, {status:416, headers:{"Content-Range":`bytes */${video.length}`}});
    return new Response(video.subarray(start,end+1), {
      status:206, headers:{...headers,"Content-Range":`bytes ${start}-${end}/${video.length}`},
    });
  }
  if (pdfModules.has(asset)) {
    return new Response(await readFile(path.join(process.cwd(), "app", "itinerary", asset), "utf8"), {
      headers: { "Content-Type": "text/javascript; charset=utf-8", "Cache-Control": "no-cache" },
    });
  }
  const contentType = assetTypes.get(asset);
  if (!contentType) return new Response(null, { status: 404 });

  return new Response(await readDashboardFile(`assets/${asset}`), {
    headers: { "Content-Type": contentType, "Cache-Control": "no-cache" },
  });
}
