const backend = process.env.BACKEND_ORIGIN || "http://127.0.0.1:8000";
const dockerDev = process.env.SMART_TRAVEL_DOCKER_DEV === "1";

export default {
  poweredByHeader: false,
  devIndicators: false,
  ...(dockerDev && {
    // Leave generated agent files out of the development container.
    agentRules: false,
    experimental: { agentUpgrade: false },
    allowedDevOrigins: ["127.0.0.1"],
  }),
  async rewrites() {
    return ["/auth/:path*", "/trips/:path*", "/destinations/:path*"].map((source) => ({
      source, destination: `${backend}${source}`,
    }));
  },
};
