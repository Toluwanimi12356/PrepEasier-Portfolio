import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  where,
  type Timestamp,
} from "firebase/firestore";
import { deleteObject, getDownloadURL, ref, uploadBytesResumable } from "firebase/storage";

import { db, storage } from "@/lib/firebase";

export interface CourseNote {
  id: string;
  courseId: string;
  lectureNumber: number;
  title: string;
  description?: string;
  fileName: string;
  fileUrl: string;
  storagePath?: string;
  fileSize?: number;
  mimeType: "application/pdf";
  downloadEnabled: boolean;
  isActive: boolean;
  uploadedAt?: Timestamp;
  updatedAt?: Timestamp;
}

export type NewCourseNoteInput = {
  courseId: string;
  lectureNumber: number;
  title: string;
  description?: string;
  downloadEnabled?: boolean;
  isActive?: boolean;
};

const notesCollection = collection(db, "courseNotes");

function toCourseNote(id: string, data: Record<string, unknown>): CourseNote {
  return {
    id,
    courseId: String(data.courseId ?? ""),
    lectureNumber: Number(data.lectureNumber ?? 0),
    title: String(data.title ?? "Untitled lecture"),
    description: typeof data.description === "string" ? data.description : undefined,
    fileName: String(data.fileName ?? "course-note.pdf"),
    fileUrl: String(data.fileUrl ?? ""),
    storagePath: typeof data.storagePath === "string" ? data.storagePath : undefined,
    fileSize: typeof data.fileSize === "number" ? data.fileSize : undefined,
    mimeType: "application/pdf",
    downloadEnabled: data.downloadEnabled !== false,
    isActive: data.isActive === true,
    uploadedAt: data.uploadedAt as Timestamp | undefined,
    updatedAt: data.updatedAt as Timestamp | undefined,
  };
}

function sortByLectureNumber(notes: CourseNote[]) {
  return [...notes].sort((a, b) => {
    const lectureDiff = a.lectureNumber - b.lectureNumber;
    if (lectureDiff !== 0) {
      return lectureDiff;
    }
    return a.title.localeCompare(b.title);
  });
}

export async function getCourseNotes(courseId: string): Promise<CourseNote[]> {
  const indexedQuery = query(
    notesCollection,
    where("courseId", "==", courseId),
    where("isActive", "==", true),
    orderBy("lectureNumber", "asc")
  );

  try {
    const snapshot = await getDocs(indexedQuery);
    return snapshot.docs.map((docSnap) => toCourseNote(docSnap.id, docSnap.data()));
  } catch (error) {
    const fallbackQuery = query(
      notesCollection,
      where("courseId", "==", courseId),
      where("isActive", "==", true)
    );
    const snapshot = await getDocs(fallbackQuery);
    if (process.env.NODE_ENV !== "production") {
      console.warn("Course notes ordered query failed; using client-side sort.", error);
    }
    return sortByLectureNumber(snapshot.docs.map((docSnap) => toCourseNote(docSnap.id, docSnap.data())));
  }
}

export async function getAdminCourseNotes(courseId: string): Promise<CourseNote[]> {
  const adminQuery = query(
    notesCollection,
    where("courseId", "==", courseId),
    orderBy("lectureNumber", "asc")
  );

  try {
    const snapshot = await getDocs(adminQuery);
    return snapshot.docs.map((docSnap) => toCourseNote(docSnap.id, docSnap.data()));
  } catch (error) {
    const fallbackQuery = query(notesCollection, where("courseId", "==", courseId));
    const snapshot = await getDocs(fallbackQuery);
    if (process.env.NODE_ENV !== "production") {
      console.warn("Admin course notes ordered query failed; using client-side sort.", error);
    }
    return sortByLectureNumber(snapshot.docs.map((docSnap) => toCourseNote(docSnap.id, docSnap.data())));
  }
}

export async function getCourseNoteById(noteId: string): Promise<CourseNote | null> {
  const noteSnap = await getDoc(doc(db, "courseNotes", noteId));
  if (!noteSnap.exists()) {
    return null;
  }
  return toCourseNote(noteSnap.id, noteSnap.data());
}

export function formatFileSize(bytes?: number) {
  if (!bytes || bytes <= 0) {
    return null;
  }
  const units = ["B", "KB", "MB", "GB"];
  const index = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  const value = bytes / 1024 ** index;
  return `${value >= 10 || index === 0 ? value.toFixed(0) : value.toFixed(1)} ${units[index]}`;
}

export function downloadCourseNote(note: Pick<CourseNote, "fileUrl" | "fileName">) {
  const opened = window.open(note.fileUrl, "_blank", "noopener,noreferrer");
  if (opened) {
    return;
  }

  const link = document.createElement("a");
  link.href = note.fileUrl;
  link.download = note.fileName || "course-note.pdf";
  link.target = "_blank";
  link.rel = "noopener noreferrer";
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

function safeFileName(fileName: string) {
  return fileName
    .replace(/\.pdf$/i, "")
    .trim()
    .replace(/[^a-zA-Z0-9]+/g, "-")
    .replace(/(^-|-$)+/g, "")
    .toLowerCase();
}

export async function uploadCourseNote(
  data: NewCourseNoteInput,
  file: File,
  onProgress?: (progress: number) => void
) {
  if (file.type !== "application/pdf") {
    throw new Error("Only PDF files are allowed.");
  }

  const fileSlug = safeFileName(file.name) || `lecture-${data.lectureNumber}`;
  const storagePath = `course-notes/${data.courseId}/lecture-${data.lectureNumber}-${fileSlug}.pdf`;
  const storageRef = ref(storage, storagePath);
  const uploadTask = uploadBytesResumable(storageRef, file, { contentType: "application/pdf" });

  await new Promise<void>((resolve, reject) => {
    uploadTask.on(
      "state_changed",
      (snapshot) => {
        const progress = Math.round((snapshot.bytesTransferred / snapshot.totalBytes) * 100);
        onProgress?.(progress);
      },
      reject,
      () => resolve()
    );
  });

  const fileUrl = await getDownloadURL(storageRef);
  const docRef = doc(notesCollection);
  await setDoc(docRef, {
    id: docRef.id,
    courseId: data.courseId,
    lectureNumber: data.lectureNumber,
    title: data.title,
    description: data.description?.trim() || "",
    fileName: file.name,
    fileUrl,
    storagePath,
    fileSize: file.size,
    mimeType: "application/pdf",
    downloadEnabled: data.downloadEnabled ?? true,
    isActive: data.isActive ?? true,
    uploadedAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  return docRef.id;
}

export async function deleteCourseNote(note: Pick<CourseNote, "id" | "storagePath">) {
  await deleteDoc(doc(db, "courseNotes", note.id));

  if (!note.storagePath) {
    return;
  }

  try {
    await deleteObject(ref(storage, note.storagePath));
  } catch (error) {
    if (process.env.NODE_ENV !== "production") {
      console.warn("Course note metadata deleted, but storage cleanup failed.", error);
    }
  }
}
