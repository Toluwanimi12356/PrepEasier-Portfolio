import type { MetadataRoute } from "next";

const BASE_URL = "https://www.prepeasier.com";

export default function sitemap(): MetadataRoute.Sitemap {
  const routes = [
    "/",
    "/dashboard",
    "/courses",
    "/attempts",
    "/help",
    "/settings",
    "/profile",
    "/onboarding",
    "/login",
    "/signup",
  ];

  return routes.map((route) => ({
    url: `${BASE_URL}${route}`,
    lastModified: new Date(),
    changeFrequency: route === "/" ? "daily" : "weekly",
    priority: route === "/" ? 1 : 0.7,
  }));
}
