import { inject, pageview } from "/vendor/vercel-analytics.mjs";
import { injectSpeedInsights } from "/vendor/vercel-speed-insights.mjs";

if (!["localhost", "127.0.0.1"].includes(location.hostname)) {
  inject({ mode: "production", disableAutoTrack: true });

  const trackPageview = () => {
    const route = location.hash.replace(/^#/, "").split("?")[0] || "/";
    pageview({ route, path: route });
  };

  trackPageview();
  window.addEventListener("hashchange", trackPageview);

  // Inject Speed Insights
  injectSpeedInsights();
}
