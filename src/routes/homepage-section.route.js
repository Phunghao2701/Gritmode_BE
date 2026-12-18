import { Router } from "express";
import { homepageSectionController } from "../controllers/homepage-section.controller.js";
import { requireAuth, requireRole } from "../middlewares/auth.middleware.js";
import { validateBody } from "../middlewares/validate.middleware.js";
import { validateHomepageSections } from "../utils/homepage-section-validation.js";

export const publicHomepageRouter = Router();
publicHomepageRouter.get("/", homepageSectionController.getPublicHomepage);

export const adminHomepageRouter = Router();
adminHomepageRouter.use(requireAuth, requireRole("admin"));
adminHomepageRouter.get("/sections", homepageSectionController.getAdminSections);
adminHomepageRouter.get("/section-types", homepageSectionController.getSectionTypes);
adminHomepageRouter.put(
  "/sections",
  validateBody(validateHomepageSections),
  homepageSectionController.replaceSections,
);
