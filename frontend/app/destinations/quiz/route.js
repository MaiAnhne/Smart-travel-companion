const backend = process.env.BACKEND_ORIGIN || "http://127.0.0.1:8000";

export async function POST(request) {
  try {
    const response = await fetch(backend + "/destinations/quiz", {
      method: "POST",
      headers: {"Content-Type": "application/json"},
      body: await request.text(),
      cache: "no-store",
      signal: AbortSignal.timeout(88000),
    });
    return new Response(response.body, {status: response.status, headers: {"Content-Type":"application/json"}});
  } catch {
    return Response.json({source: "catalog"});
  }
}
