// Keep bookmarked URLs working while all views share the home page.
export function homePath(path, params = new URLSearchParams(), hash = "") {
  const query = new URLSearchParams(params);
  const kind = {
    "/calendar": query.get("view") === "trips" ? "trips" : "calendar",
    "/my-trips": "trips",
    "/itinerary": "plan",
    "/login": "login",
  }[path];
  if (path === "/explore") return "/#regions";
  if (!kind) return "/";
  query.delete("view");
  query.set("panel", kind);
  return "/?" + query + hash;
}

export function afterLogin(value) {
  const origin = "http://local.invalid";
  try {
    if (!value?.startsWith("/")) return "/";
    const url = new URL(value, origin);
    if (url.origin !== origin) return "/";
    if (url.pathname === "/") return url.pathname + url.search + url.hash;
    if (url.pathname !== "/login") return homePath(url.pathname, url.searchParams, url.hash);
  } catch {}
  return "/";
}
