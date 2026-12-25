import { readDashboardFile } from "../../../../dashboard-template.js";

export async function GET(_request, { params }) {
  const { photo } = await params;
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*\.webp$/.test(photo)) {
    return new Response(null, { status: 404 });
  }

  try {
    const bytes = await readDashboardFile(`assets/photos/${photo}`, null);
    return new Response(bytes, {
      headers: { "Content-Type": "image/webp", "Cache-Control": "no-cache" },
    });
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
    return new Response(null, { status: 404 });
  }
}
