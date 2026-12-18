import { ok } from "../utils/api-response.js";
import * as homepageSectionService from "../services/homepage-section.service.js";
import { listHomepageSectionTypes } from "../constants/homepage-section-registry.js";

export const createHomepageSectionController = ({ service = homepageSectionService } = {}) => ({
  getPublicHomepage: async (_req, res, next) => {
    try {
      const data = await service.getPublicHomepage();
      res.setHeader("Cache-Control", "public, max-age=30, stale-while-revalidate=120");
      return ok(res, data, { code: "HOMEPAGE_RETRIEVED" });
    } catch (error) {
      next(error);
    }
  },

  getAdminSections: async (_req, res, next) => {
    try {
      const sections = await service.getAdminSections();
      return ok(res, { sections }, { code: "HOMEPAGE_SECTIONS_RETRIEVED" });
    } catch (error) {
      next(error);
    }
  },

  getSectionTypes: async (_req, res, next) => {
    try {
      return ok(res, { types: listHomepageSectionTypes() }, { code: "HOMEPAGE_SECTION_TYPES_RETRIEVED" });
    } catch (error) {
      next(error);
    }
  },

  replaceSections: async (req, res, next) => {
    try {
      const sections = req.validatedBody?.sections ?? req.body?.sections;
      const saved = await service.replaceSections(sections);
      return ok(res, { sections: saved }, { code: "HOMEPAGE_SECTIONS_UPDATED" });
    } catch (error) {
      next(error);
    }
  },
});

const defaultHomepageSectionController = createHomepageSectionController();
export const homepageSectionController = defaultHomepageSectionController;
