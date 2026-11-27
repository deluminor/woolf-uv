import { Router } from "express";
import {
  createAnnouncement,
  deleteAnnouncement,
  getAnnouncement,
  listAnnouncements,
  updateAnnouncement,
} from "../controllers/announcements.controller.ts";
import { authenticate } from "../middleware/authenticate.ts";
import { uploadAnnouncementPhoto } from "../middleware/upload.ts";
import {
  requireMultipartUpdate,
  validateBodyFor,
  validateParams,
  validateQuery,
} from "../middleware/validate.ts";
import {
  announcementIdSchema,
  createAnnouncementFormSchema,
  createAnnouncementSchema,
  listAnnouncementsQuerySchema,
  updateAnnouncementFormSchema,
  updateAnnouncementSchema,
} from "../validators/announcements.validator.ts";

export const announcementsRouter = Router();

announcementsRouter.get("/", validateQuery(listAnnouncementsQuerySchema), listAnnouncements);
announcementsRouter.get("/:id", validateParams(announcementIdSchema), getAnnouncement);
announcementsRouter.post(
  "/",
  authenticate,
  uploadAnnouncementPhoto,
  validateBodyFor({ json: createAnnouncementSchema, multipart: createAnnouncementFormSchema }),
  createAnnouncement,
);
announcementsRouter.patch(
  "/:id",
  authenticate,
  validateParams(announcementIdSchema),
  uploadAnnouncementPhoto,
  validateBodyFor({ json: updateAnnouncementSchema, multipart: updateAnnouncementFormSchema }),
  requireMultipartUpdate,
  updateAnnouncement,
);
announcementsRouter.delete(
  "/:id",
  authenticate,
  validateParams(announcementIdSchema),
  deleteAnnouncement,
);
