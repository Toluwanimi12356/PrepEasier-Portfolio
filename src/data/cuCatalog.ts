type CourseOption = {
  label: string;
  value: string;
};

type CollegeCatalog = {
  collegeCode: string;
  collegeName: string;
  courses: CourseOption[];
};

function slugify(value: string) {
  return value
    .toLowerCase()
    .replace(/&/g, "and")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)+/g, "");
}

function sortCourses(courses: string[]) {
  return [...courses]
    .sort((a, b) => a.localeCompare(b))
    .map((label) => ({
      label,
      value: slugify(label),
    }));
}

export const cuCatalog: CollegeCatalog[] = [
  {
    collegeCode: "COE",
    collegeName: "College of Engineering",
    courses: sortCourses([
      "Chemical Engineering",
      "Civil Engineering",
      "Computer Engineering",
      "Electrical and Electronics Engineering",
      "Information and Communication Engineering",
      "Mechanical Engineering",
      "Petroleum Engineering",
    ]),
  },
  {
    collegeCode: "CLDS",
    collegeName: "College of Leadership and Development Studies",
    courses: sortCourses([
      "Certificate and Diploma Programmes in Leadership",
      "English",
      "French",
      "International Relations",
      "Languages and General Studies",
      "Leadership Studies",
      "Policy and Strategic Studies",
      "Political Science",
      "Political Science and International Relations",
      "Psychology",
    ]),
  },
  {
    collegeCode: "CMSS",
    collegeName: "College of Management and Social Sciences",
    courses: sortCourses([
      "Accounting",
      "Banking and Finance",
      "Business Administration",
      "Demography and Social Statistics",
      "Economics",
      "Entrepreneurship",
      "Industrial Relations and Human Resource Management",
      "Marketing",
      "Mass Communication",
      "Sociology",
    ]),
  },
  {
    collegeCode: "CST",
    collegeName: "College of Science and Technology",
    courses: sortCourses([
      "Analytical / Environmental Chemistry",
      "Applied Biology",
      "Applied Geophysics",
      "Architecture",
      "Biochemistry",
      "Biotechnology",
      "Building Technology",
      "Computer Science",
      "Electronics and IT Applications",
      "Estate Management",
      "Industrial Chemistry",
      "Industrial Mathematics",
      "Industrial Physics",
      "Management Information System",
      "Materials / Polymer Chemistry",
      "Microbiology",
      "Molecular Biology",
      "Renewable Energy",
    ]),
  },
];
