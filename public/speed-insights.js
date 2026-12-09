import { injectSpeedInsights } from "/vendor/vercel-speed-insights.mjs";

if (!["localhost", "127.0.0.1"].includes(location.hostname)) {
  const currentRoute = () => location.hash.replace(/^#/, "").split("?")[0] || "/";
  const speedInsights = injectSpeedInsights({ route: currentRoute() });

  window.addEventListener("hashchange", () => {
    speedInsights?.setRoute(currentRoute());
  });
}
