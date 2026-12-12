import { randomUUID } from "node:crypto";
import { mkdir, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { prisma } from "../../config/prisma.js";
import { HttpError } from "../../utils/http-error.js";

export const uploadsDirectory = path.resolve(process.cwd(), "uploads-local");
const MAX_FILE_SIZE = 8 * 1024 * 1024;
const allowedExtensions = new Set([".pdf", ".jpg", ".jpeg", ".png", ".webp", ".csv"]);
const allowedMimeTypes = new Set(["application/pdf", "image/jpeg", "image/png", "image/webp", "text/csv", "text/plain", "application/vnd.ms-excel"]);

export function validateDocumentUpload(file) {
  if (!file) throw new HttpError(400, "FILE_REQUIRED", "Attach a document file using the `file` field.");
  if (file.size > MAX_FILE_SIZE) throw new HttpError(413, "FILE_TOO_LARGE", "Document uploads are limited to 8 MB.");
  const extension = path.extname(file.originalname).toLowerCase();
  if (!allowedExtensions.has(extension) || !allowedMimeTypes.has(file.mimetype)) {
    throw new HttpError(415, "UNSUPPORTED_FILE_TYPE", "Allowed file types: PDF, JPG, PNG, WEBP, and CSV.");
  }

  const bytes = file.buffer;
  const signatureMatches = extension === ".pdf"
    ? bytes.subarray(0, 5).toString() === "%PDF-"
    : [".jpg", ".jpeg"].includes(extension)
      ? bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff
      : extension === ".png"
        ? bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
        : extension === ".webp"
          ? bytes.subarray(0, 4).toString() === "RIFF" && bytes.subarray(8, 12).toString() === "WEBP"
          : bytes.length > 0 && !bytes.includes(0);
  if (!signatureMatches) throw new HttpError(415, "INVALID_FILE_CONTENT", "File content does not match the declared file type.");
}

function safeDocument(document) {
  const { fileUrl, ...metadata } = document;
  return { ...metadata, downloadUrl: `/api/archive/${document.id}/download` };
}

function safeOriginalName(name) {
  return path.basename(name.replaceAll("\\", "/")).replace(/[\u0000-\u001f\u007f]/g, "_").slice(0, 255);
}

export async function listDocuments(businessId) {
  const documents = await prisma.document.findMany({
    where: { businessId },
    include: { transaction: { select: { id: true, amount: true, occurredAt: true } } },
    orderBy: { createdAt: "desc" },
  });
  return documents.map(safeDocument);
}

async function getDocumentRecord(businessId, documentId) {
  const document = await prisma.document.findFirst({ where: { id: documentId, businessId } });
  if (!document) throw new HttpError(404, "DOCUMENT_NOT_FOUND", "Document was not found.");
  return document;
}

export async function createDocument(businessId, file, input) {
  validateDocumentUpload(file);
  if (input.transactionId) {
    const transaction = await prisma.transaction.findFirst({ where: { id: input.transactionId, businessId }, select: { id: true } });
    if (!transaction) throw new HttpError(400, "INVALID_TRANSACTION", "Transaction does not belong to this business.");
  }

  await mkdir(uploadsDirectory, { recursive: true });
  const extension = path.extname(file.originalname).toLowerCase();
  const storedName = `${randomUUID()}${extension}`;
  const absolutePath = path.join(uploadsDirectory, storedName);
  await writeFile(absolutePath, file.buffer, { flag: "wx", mode: 0o600 });
  try {
    const document = await prisma.document.create({
      data: {
        businessId,
        transactionId: input.transactionId ?? null,
        type: input.type,
        fileUrl: storedName,
        fileName: safeOriginalName(file.originalname),
        fileSize: file.size,
      },
    });
    return safeDocument(document);
  } catch (error) {
    await unlink(absolutePath).catch(() => {});
    throw error;
  }
}

export async function getDocumentFile(businessId, documentId) {
  const document = await getDocumentRecord(businessId, documentId);
  const storedName = path.basename(document.fileUrl);
  return {
    path: path.join(uploadsDirectory, storedName),
    fileName: document.fileName ?? storedName,
    type: document.type,
  };
}

export async function deleteDocument(businessId, documentId) {
  const document = await getDocumentRecord(businessId, documentId);
  await prisma.document.delete({ where: { id: documentId } });
  const storedName = path.basename(document.fileUrl);
  await unlink(path.join(uploadsDirectory, storedName)).catch((error) => {
    if (error.code !== "ENOENT") console.error("Could not remove archived file", error.message);
  });
}
