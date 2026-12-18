import { badRequest, conflict, notFound } from "../errors/app-error.js";
import { collectionRepository } from "../repositories/collection.repository.js";
import { productRepository } from "../repositories/product.repository.js";
import { auditRepository } from "../repositories/audit.repository.js";
import { withTransaction } from "../config/database.js";
import { slugify } from "../utils/validation.js";
import { getProducts } from "./product.service.js";
import { redisService } from "./redis.service.js";
import logger from "../utils/logger.js";
import { mediaAssetRepository } from "../repositories/media-asset.repository.js";
import { mediaAssetService } from "./media-asset.service.js";

export const isCollectionVisible = (collection, now = new Date()) => {
  if (!collection) return false;
  if (collection.is_active === false) return false;
  if (collection.start_at && new Date(collection.start_at) > now) return false;
  if (collection.end_at && new Date(collection.end_at) < now) return false;
  return true;
};

export const getCollectionDisplayStatus = (collection, now = new Date()) => {
  if (!collection) return "inactive";
  if (collection.is_active === false) return "inactive";
  if (collection.start_at && new Date(collection.start_at) > now) return "scheduled";
  if (collection.end_at && new Date(collection.end_at) < now) return "expired";
  return "active";
};

const invalidateCollectionCaches = async () => {
  try {
    await Promise.all([
      redisService.delByPattern("collections:*"),
      redisService.delByPattern("products:*")
    ]);
  } catch (error) {
    // The database transaction is already committed. Cache cleanup must not
    // turn a successful admin mutation into a false 5xx response.
    logger.warn("[collection-cache] invalidate failed", error.message);
  }
};

export const createCollectionService = ({
  collections = collectionRepository,
  products = productRepository,
  audits = auditRepository,
  transaction = withTransaction,
  productListing = getProducts,
  mediaAssets = mediaAssetRepository,
  mediaLifecycle = mediaAssetService,
} = {}) => ({
  async getCollections() {
    const { data } = await redisService.getOrSet("collections:list:visible:v2", async () => {
      const list = await collections.listVisible();
      return list.map((item) => ({
        collection_id: item.collection_id,
        parent_collection_id: item.parent_collection_id,
        name_collection: item.name_collection,
        slug_collection: item.slug_collection,
        description_collection: item.description_collection,
        image_collection: item.image_collection,
        cloudinary_public_id: item.cloudinary_public_id,
        cloudinary_source_public_id: item.cloudinary_source_public_id,
        cloudinary_source_url: item.cloudinary_source_url,
        crop_profile: item.crop_profile,
        image_width: item.image_width,
        image_height: item.image_height,
        image_format: item.image_format,
        position_collection: item.position_collection,
        start_at: item.start_at,
        end_at: item.end_at,
        created_at: item.created_at,
      }));
    }, 3600);
    return data;
  },

  async getAdminCollections(filter = {}) {
    const list = await collections.listAll(filter);
    const mapped = list.map((item) => ({
      ...item,
      display_status: getCollectionDisplayStatus(item),
    }));

    if (filter.status) {
      return mapped.filter((item) => item.display_status === filter.status);
    }
    return mapped;
  },

  async getCollectionById(collectionId, isAdmin = false) {
    const collection = await collections.findById(collectionId);
    if (!collection) throw notFound("COLLECTION_NOT_FOUND", "Không tìm thấy bộ sưu tập");
    if (!isAdmin && !isCollectionVisible(collection)) {
      throw notFound("COLLECTION_NOT_FOUND", "Không tìm thấy bộ sưu tập");
    }

    if (isAdmin) {
      return {
        ...collection,
        display_status: getCollectionDisplayStatus(collection),
      };
    }

    return {
      collection_id: collection.collection_id,
      name_collection: collection.name_collection,
      slug_collection: collection.slug_collection,
      description_collection: collection.description_collection,
      image_collection: collection.image_collection,
      cloudinary_public_id: collection.cloudinary_public_id,
      cloudinary_source_public_id: collection.cloudinary_source_public_id,
      cloudinary_source_url: collection.cloudinary_source_url,
      crop_profile: collection.crop_profile,
      image_width: collection.image_width,
      image_height: collection.image_height,
      image_format: collection.image_format,
      position_collection: collection.position_collection,
      start_at: collection.start_at,
      end_at: collection.end_at,
    };
  },

  async getProductsByCollection(collectionId, query = {}, isAdmin = false) {
    const collection = await collections.findById(collectionId);
    if (!collection) throw notFound("COLLECTION_NOT_FOUND", "Không tìm thấy bộ sưu tập");
    if (!isAdmin && !isCollectionVisible(collection)) {
      throw notFound("COLLECTION_NOT_FOUND", "Không tìm thấy bộ sưu tập");
    }

    return productListing({
      ...query,
      collection_id: collectionId,
    });
  },

  async createCollection(data, userId) {
    const slug = data.slug_collection ? slugify(data.slug_collection) : slugify(data.name_collection);
    const existingSlug = await collections.findBySlug(slug);
    if (existingSlug) {
      throw conflict("COLLECTION_SLUG_EXISTS", "Slug bộ sưu tập đã tồn tại");
    }

    if (data.start_at && data.end_at && new Date(data.start_at) > new Date(data.end_at)) {
      throw badRequest("INVALID_DATE_RANGE", "start_at phải nhỏ hơn hoặc bằng end_at");
    }

    if (data.parent_collection_id) {
      const parent = await collections.findById(data.parent_collection_id);
      if (!parent) throw notFound("PARENT_COLLECTION_NOT_FOUND", "Không tìm thấy nhóm bộ sưu tập");
      if (parent.parent_collection_id) throw badRequest("COLLECTION_DEPTH_EXCEEDED", "Bộ sưu tập chỉ hỗ trợ hai cấp cha và con");
    }

    const created = await transaction(async (client) => {
      let mediaData = data;
      let sourceAsset = null;
      if (data.media_asset_id) {
        const asset = await mediaAssets.findById(data.media_asset_id, client);
        if (!asset || asset.status === "deleted" || asset.asset_type !== "collection") throw badRequest("INVALID_MEDIA_ASSET", "Media asset không hợp lệ cho bộ sưu tập");
        mediaData = { ...data, image_collection: asset.url, cloudinary_public_id: asset.cloudinary_public_id, cloudinary_source_public_id: asset.cloudinary_source_public_id, cloudinary_source_url: asset.cloudinary_source_url, crop_profile: asset.crop_profile, image_width: asset.image_width, image_height: asset.image_height, image_format: asset.image_format };
      }
      if (data.source_media_asset_id) {
        sourceAsset = await mediaAssets.findById(data.source_media_asset_id, client);
        if (!sourceAsset || sourceAsset.status === "deleted" || sourceAsset.asset_type !== "collection") throw badRequest("INVALID_SOURCE_MEDIA_ASSET", "Ảnh gốc không hợp lệ cho bộ sưu tập");
        mediaData = { ...mediaData, cloudinary_source_public_id: sourceAsset.cloudinary_source_public_id, cloudinary_source_url: sourceAsset.cloudinary_source_url };
      }
      const created = await collections.create({
        ...mediaData,
        slug_collection: slug,
      }, client);
      if (data.media_asset_id) {
        const attached = await mediaAssets.attach(data.media_asset_id, "collection", created.collection_id, client);
        if (!attached) throw badRequest("MEDIA_ASSET_ATTACH_FAILED", "Không thể gắn media asset vào bộ sưu tập");
      }
      if (sourceAsset && sourceAsset.media_asset_id !== data.media_asset_id) {
        const attached = await mediaAssets.attach(sourceAsset.media_asset_id, "collection", created.collection_id, client);
        if (!attached) throw badRequest("SOURCE_MEDIA_ASSET_ATTACH_FAILED", "Không thể lưu ảnh gốc của bộ sưu tập");
      }

      if (audits?.record) {
        await audits.record({
          userId,
          action: "create_collection",
          entityName: "collection",
          entityId: created.collection_id,
          newData: created,
        }, client);
      }

      return created;
    });
    await invalidateCollectionCaches();
    return created;
  },

  async updateCollection(collectionId, data, userId) {
    const existing = await collections.findById(collectionId);
    if (!existing) throw notFound("COLLECTION_NOT_FOUND", "Không tìm thấy bộ sưu tập");
    if (Number(data.parent_collection_id) === Number(collectionId)) {
      throw badRequest("INVALID_PARENT_COLLECTION", "Bộ sưu tập không thể là cha của chính nó");
    }

    let slug = undefined;
    if (data.slug_collection) {
      slug = slugify(data.slug_collection);
      const existingSlug = await collections.findBySlug(slug);
      if (existingSlug && Number(existingSlug.collection_id) !== Number(collectionId)) {
        throw conflict("COLLECTION_SLUG_EXISTS", "Slug bộ sưu tập đã tồn tại");
      }
    }

    const startAt = data.start_at !== undefined ? data.start_at : existing.start_at;
    const endAt = data.end_at !== undefined ? data.end_at : existing.end_at;
    if (startAt && endAt && new Date(startAt) > new Date(endAt)) {
      throw badRequest("INVALID_DATE_RANGE", "start_at phải nhỏ hơn hoặc bằng end_at");
    }

    const updated = await transaction(async (client) => {
      let mediaData = data;
      let sourceAsset = null;
      if (data.media_asset_id) {
        const asset = await mediaAssets.findById(data.media_asset_id, client);
        if (!asset || asset.status === "deleted" || asset.asset_type !== "collection") throw badRequest("INVALID_MEDIA_ASSET", "Media asset không hợp lệ cho bộ sưu tập");
        mediaData = { ...data, image_collection: asset.url, cloudinary_public_id: asset.cloudinary_public_id, cloudinary_source_public_id: existing.cloudinary_source_public_id || asset.cloudinary_source_public_id, cloudinary_source_url: existing.cloudinary_source_url || asset.cloudinary_source_url, crop_profile: asset.crop_profile, image_width: asset.image_width, image_height: asset.image_height, image_format: asset.image_format };
      }
      if (data.source_media_asset_id) {
        sourceAsset = await mediaAssets.findById(data.source_media_asset_id, client);
        if (!sourceAsset || sourceAsset.status === "deleted" || sourceAsset.asset_type !== "collection") throw badRequest("INVALID_SOURCE_MEDIA_ASSET", "Ảnh gốc không hợp lệ cho bộ sưu tập");
        mediaData = { ...mediaData, cloudinary_source_public_id: sourceAsset.cloudinary_source_public_id, cloudinary_source_url: sourceAsset.cloudinary_source_url };
      }
      const payload = {
        ...mediaData,
        ...(slug ? { slug_collection: slug } : {}),
      };
      const updated = await collections.update(collectionId, payload, client);
      if (data.media_asset_id) {
        const attached = await mediaAssets.attach(data.media_asset_id, "collection", collectionId, client);
        if (!attached) throw badRequest("MEDIA_ASSET_ATTACH_FAILED", "Không thể gắn media asset vào bộ sưu tập");
      }
      if (sourceAsset && sourceAsset.media_asset_id !== data.media_asset_id) {
        const attached = await mediaAssets.attach(sourceAsset.media_asset_id, "collection", collectionId, client);
        if (!attached) throw badRequest("SOURCE_MEDIA_ASSET_ATTACH_FAILED", "Không thể lưu ảnh gốc của bộ sưu tập");
      }

      if (audits?.record) {
        await audits.record({
          userId,
          action: "update_collection",
          entityName: "collection",
          entityId: collectionId,
          oldData: existing,
          newData: updated,
        }, client);
      }

      return updated;
    });
    if (data.media_asset_id && existing.cloudinary_public_id) await mediaLifecycle.cleanupAfterCommit(existing.cloudinary_public_id);
    await invalidateCollectionCaches();
    return updated;
  },

  async deleteCollection(collectionId, userId) {
    const existing = await collections.findById(collectionId);
    if (!existing) throw notFound("COLLECTION_NOT_FOUND", "Không tìm thấy bộ sưu tập");

    await transaction(async (client) => {
      // 1. Detach child collections
      await client.query(`UPDATE collection SET parent_collection_id = NULL WHERE parent_collection_id = $1`, [collectionId]);
      // 2. Remove product relations
      await client.query(`DELETE FROM product_collection WHERE collection_id = $1`, [collectionId]);
      // 3. Delete collection
      await collections.delete(collectionId, client);
      if (audits?.record) {
        await audits.record({
          userId,
          action: "delete_collection",
          entityName: "collection",
          entityId: collectionId,
          oldData: existing,
          newData: null,
        }, client);
      }

    });
    if (existing.cloudinary_public_id) await mediaLifecycle.cleanupAfterCommit(existing.cloudinary_public_id);
    await invalidateCollectionCaches();
  },

  async updateCollectionStatus(collectionId, isActive, userId) {
    const existing = await collections.findById(collectionId);
    if (!existing) throw notFound("COLLECTION_NOT_FOUND", "Không tìm thấy bộ sưu tập");

    const updated = await transaction(async (client) => {
      const updated = await collections.updateStatus(collectionId, isActive, client);
      if (audits?.record) {
        await audits.record({
          userId,
          action: isActive ? "enable_collection" : "disable_collection",
          entityName: "collection",
          entityId: collectionId,
          oldData: existing,
          newData: updated,
        }, client);
      }
      return updated;
    });
    await invalidateCollectionCaches();
    return updated;
  },

  async addProductToCollection(collectionId, payload, userId) {
    const collection = await collections.findById(collectionId);
    if (!collection) throw notFound("COLLECTION_NOT_FOUND", "Không tìm thấy bộ sưu tập");

    if (payload.products && Array.isArray(payload.products)) {
      for (const item of payload.products) {
        const prod = await products.findById(item.product_id);
        if (!prod) throw notFound("PRODUCT_NOT_FOUND", `Không tìm thấy sản phẩm ${item.product_id}`);
      }

      const result = await transaction(async (client) => {
        let currentMax = await collections.getMaxPosition(collectionId, client);
        for (const item of payload.products) {
          const pos = item.position_product_collection !== undefined && item.position_product_collection !== 0
            ? item.position_product_collection
            : ++currentMax;
          await collections.addProduct(collectionId, item.product_id, pos, client);
        }

        if (audits?.record) {
          await audits.record({
            userId,
            action: "add_product_to_collection",
            entityName: "product_collection",
            entityId: `${collectionId}`,
            newData: payload,
          }, client);
        }

        return collections.findCollectionProducts(collectionId, client);
      });
      await invalidateCollectionCaches();
      return result;
    }

    // Single addition
    const prod = await products.findById(payload.product_id);
    if (!prod) throw notFound("PRODUCT_NOT_FOUND", "Không tìm thấy sản phẩm");

    const existingRel = await collections.findProductCollectionRelation(collectionId, payload.product_id);
    if (existingRel) {
      throw conflict("PRODUCT_COLLECTION_EXISTS", "Sản phẩm đã thuộc bộ sưu tập này");
    }

    const result = await transaction(async (client) => {
      let pos = payload.position_product_collection;
      if (pos === undefined || pos === 0) {
        const maxPos = await collections.getMaxPosition(collectionId, client);
        pos = maxPos + 1;
      }

      const added = await collections.addProduct(collectionId, payload.product_id, pos, client);

      if (audits?.record) {
        await audits.record({
          userId,
          action: "add_product_to_collection",
          entityName: "product_collection",
          entityId: `${collectionId}_${payload.product_id}`,
          newData: added,
        }, client);
      }

      return collections.findCollectionProducts(collectionId, client);
    });
    await invalidateCollectionCaches();
    return result;
  },

  async removeProductFromCollection(collectionId, productId, userId) {
    const collection = await collections.findById(collectionId);
    if (!collection) throw notFound("COLLECTION_NOT_FOUND", "Không tìm thấy bộ sưu tập");

    const prod = await products.findById(productId);
    if (!prod) throw notFound("PRODUCT_NOT_FOUND", "Không tìm thấy sản phẩm");

    const existingRel = await collections.findProductCollectionRelation(collectionId, productId);
    if (!existingRel) {
      throw notFound("PRODUCT_COLLECTION_NOT_FOUND", "Sản phẩm không thuộc bộ sưu tập này");
    }

    const result = await transaction(async (client) => {
      await collections.removeProduct(collectionId, productId, client);
      if (audits?.record) {
        await audits.record({
          userId,
          action: "remove_product_from_collection",
          entityName: "product_collection",
          entityId: `${collectionId}_${productId}`,
        }, client);
      }
    });
    await invalidateCollectionCaches();
    return result;
  },

  async reorderCollectionProducts(collectionId, payload, userId) {
    const collection = await collections.findById(collectionId);
    if (!collection) throw notFound("COLLECTION_NOT_FOUND", "Không tìm thấy bộ sưu tập");

    for (const item of payload.products) {
      const relation = await collections.findProductCollectionRelation(collectionId, item.product_id);
      if (!relation) {
        throw notFound("PRODUCT_COLLECTION_NOT_FOUND", `Sản phẩm ${item.product_id} không thuộc bộ sưu tập này`);
      }
    }

    const result = await transaction(async (client) => {
      await collections.updateProductPositions(collectionId, payload.products, client);
      if (audits?.record) {
        await audits.record({
          userId,
          action: "reorder_collection_products",
          entityName: "product_collection",
          entityId: `${collectionId}`,
          newData: payload,
        }, client);
      }
      return collections.findCollectionProducts(collectionId, client);
    });
    await invalidateCollectionCaches();
    return result;
  },
});

const defaultCollectionService = createCollectionService();

export const {
  getCollections,
  getAdminCollections,
  getCollectionById,
  getProductsByCollection,
  createCollection,
  updateCollection,
  deleteCollection,
  updateCollectionStatus,
  addProductToCollection,
  removeProductFromCollection,
  reorderCollectionProducts,
} = defaultCollectionService;
