const backend = process.env.BACKEND_ORIGIN || "http://127.0.0.1:8000";

async function proxy(request) {
  try {
    const response = await fetch(`${backend}/itineraries${new URL(request.url).search}`, {
      method: request.method,
      headers: {
        Authorization: request.headers.get("authorization") || "",
        "Content-Type": "application/json",
      },
      body: request.method === "GET" ? undefined : await request.text(),
      cache: "no-store",
      signal: AbortSignal.timeout(165000),
    });
    return new Response(response.body, {
      status: response.status,
      headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
    });
  } catch {
    return Response.json({ detail: "Không thể kết nối dịch vụ lập lịch trình." }, { status: 502 });
  }
}

export { proxy as GET, proxy as PATCH, proxy as POST };
