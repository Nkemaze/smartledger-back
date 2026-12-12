import multer from "multer";
import { getBusinessId } from "../../middleware/auth.middleware.js";
import { asyncHandler } from "../../utils/async-handler.js";
import { HttpError } from "../../utils/http-error.js";
import * as archiveService from "./archive.service.js";

export const receiveUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 8 * 1024 * 1024, files: 1 },
}).single("file");

export const listDocuments = asyncHandler(async (req, res) => {
  const data = await archiveService.listDocuments(getBusinessId(req));
  return res.json({ success: true, data });
});

export const uploadDocument = asyncHandler(async (req, res) => {
  const data = await archiveService.createDocument(getBusinessId(req), req.file, req.validated.body);
  return res.status(201).json({ success: true, data });
});

export const downloadDocument = asyncHandler(async (req, res, next) => {
  const file = await archiveService.getDocumentFile(getBusinessId(req), req.params.id);
  return res.download(file.path, file.fileName, { dotfiles: "deny" }, (error) => {
    if (error && !res.headersSent) {
      next(error.code === "ENOENT"
        ? new HttpError(404, "FILE_NOT_FOUND", "Archived file is missing from local storage.")
        : error);
    }
  });
});

export const deleteDocument = asyncHandler(async (req, res) => {
  await archiveService.deleteDocument(getBusinessId(req), req.params.id);
  return res.status(204).end();
});

export function uploadErrorMiddleware(error, _req, _res, next) {
  if (error instanceof multer.MulterError && error.code === "LIMIT_FILE_SIZE") {
    return next(new HttpError(413, "FILE_TOO_LARGE", "Document uploads are limited to 8 MB."));
  }
  return next(error);
}
