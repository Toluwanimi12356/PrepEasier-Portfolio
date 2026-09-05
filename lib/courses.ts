export const SUPPORTED_COURSES: { id: string; label: string }[] = [
  { id: "DLD211", label: "Developmental Leadership Dynamics I" },
  { id: "TMC411", label: "Total Man Concept VII" },
  { id: "TMC511", label: "Total Man Concept IX" },
];

export function formatCourseOfStudy(courseOfStudy: string | null | undefined) {
  if (courseOfStudy === "Industrial Mathematics (Computer Science option)") {
    return "Computer Science";
  }
  return courseOfStudy ?? "-";
}
