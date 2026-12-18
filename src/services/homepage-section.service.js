import { withTransaction } from "../config/database.js";
import { homepageSectionRepository } from "../repositories/homepage-section.repository.js";
import { redisService } from "./redis.service.js";
import logger from "../utils/logger.js";

const PUBLIC_CACHE_KEY = "cache:homepage:active-sections";
const PUBLIC_CACHE_TTL_SECONDS = 300;

export const createHomepageSectionService = ({
  sections = homepageSectionRepository,
  transaction = withTransaction,
  cache = redisService,
  log = logger,
} = {}) => {
  const invalidatePublicCache = async () => {
    try {
      await cache.del(PUBLIC_CACHE_KEY);
    } catch (error) {
      log.warn("[homepage-cache] invalidate failed", error?.message || error);
    }
  };

  return {
    async getPublicHomepage() {
      try {
        const cached = await cache.get(PUBLIC_CACHE_KEY);
        if (cached && typeof cached === "object") return cached;
      } catch (error) {
        log.warn("[homepage-cache] read failed", error?.message || error);
      }

      const data = { sections: await sections.list({ activeOnly: true }) };
      try {
        await cache.set(PUBLIC_CACHE_KEY, data, PUBLIC_CACHE_TTL_SECONDS);
      } catch (error) {
        log.warn("[homepage-cache] write failed", error?.message || error);
      }
      return data;
    },

    async getAdminSections() {
      return sections.list({ activeOnly: false });
    },

    async replaceSections(sectionList) {
      const result = await transaction((client) => sections.replaceAll(sectionList, client));
      await invalidatePublicCache();
      return result;
    },
  };
};

const defaultHomepageSectionService = createHomepageSectionService();
export const getPublicHomepage = (...args) => defaultHomepageSectionService.getPublicHomepage(...args);
export const getAdminSections = (...args) => defaultHomepageSectionService.getAdminSections(...args);
export const replaceSections = (...args) => defaultHomepageSectionService.replaceSections(...args);
