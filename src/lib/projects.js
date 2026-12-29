// Project data is auto-discovered at build time from
// public/projects/<slug>/project.json (ordered by display_order).
//
// Both functions return the same project shape the views already consume, so
// Home, Quick Glance, and Project Detail work without any rendering changes.
import * as staticProjects from "@/lib/projectsStatic";

export function fetchPublishedProjects() {
  return staticProjects.fetchPublishedProjects();
}

export function getProject(slug) {
  return staticProjects.getProject(slug);
}