import { uploadPost, uploadPut } from "@features/uploads-documents/server";

export const maxDuration = 300; // long Equi-Stat PDFs are read in pieces; 60 s timed out on real uploads (Dec 16)
export const POST = uploadPost;
export const PUT = uploadPut;
