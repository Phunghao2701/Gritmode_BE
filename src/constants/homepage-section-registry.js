const imageSchema = {
  type: "object",
  properties: {
    src: { type: "string", minLength: 1, maxLength: 2048 },
    alt: { type: "string", maxLength: 300 },
    href: { type: "string", nullable: true, maxLength: 2048 },
  },
  required: ["src"],
  additionalProperties: true,
};

const cardSchema = {
  type: "object",
  properties: {
    src: { type: "string", minLength: 1, maxLength: 2048 },
    alt: { type: "string", maxLength: 300 },
    href: { type: "string", nullable: true, maxLength: 2048 },
    title: { type: "string", maxLength: 200 },
    description: { type: "string", maxLength: 2000 },
    cta_label: { type: "string", maxLength: 100 },
  },
  required: ["src"],
  additionalProperties: true,
};

const responsiveSettings = {
  desktop_columns: { type: "number", minimum: 1, maximum: 12 },
  mobile_columns: { type: "number", minimum: 0.5, maximum: 6 },
  gap: { type: "number", minimum: 0, maximum: 128 },
  background: { type: "string", maxLength: 64 },
  show_heading: { type: "boolean" },
};

const objectSchema = (properties, required = []) => ({
  type: "object",
  properties,
  required,
  additionalProperties: true,
});

export const HOMEPAGE_SECTION_REGISTRY = Object.freeze({
  hero_banner: {
    label: "Hero Banner",
    schema: {
      settings: objectSchema({
        ...responsiveSettings,
        text_alignment: { type: "string", enum: ["left", "center", "right"] },
        overlay_opacity: { type: "number", minimum: 0, maximum: 1 },
      }),
      content: objectSchema({
        heading: { type: "string", maxLength: 200 },
        subtitle: { type: "string", maxLength: 300 },
        description: { type: "string", maxLength: 2000 },
        image: imageSchema,
        images: { type: "array", items: imageSchema, maxItems: 30 },
        cta_label: { type: "string", maxLength: 100 },
        href: { type: "string", nullable: true, maxLength: 2048 },
      }),
    },
  },
  portrait_carousel: {
    label: "Portrait Carousel",
    schema: {
      settings: objectSchema({
        aspect_ratio: { type: "string", pattern: "^\\d+(?:\\.\\d+)?:\\d+(?:\\.\\d+)?$", maxLength: 20 },
        ...responsiveSettings,
        show_progress: { type: "boolean" },
        autoplay: { type: "boolean" },
      }),
      content: objectSchema({
        heading: { type: "string", maxLength: 200 },
        images: { type: "array", items: imageSchema, maxItems: 100 },
      }),
    },
  },
  editorial_grid: {
    label: "Editorial Grid",
    schema: {
      settings: objectSchema({ ...responsiveSettings, aspect_ratio: { type: "string", maxLength: 20 } }),
      content: objectSchema({
        heading: { type: "string", maxLength: 200 },
        items: { type: "array", items: cardSchema, maxItems: 100 },
      }),
    },
  },
  image_text: {
    label: "Image & Text",
    schema: {
      settings: objectSchema({
        image_position: { type: "string", enum: ["left", "right", "top", "bottom"] },
        background: { type: "string", maxLength: 64 },
      }),
      content: objectSchema({
        heading: { type: "string", maxLength: 200 },
        description: { type: "string", maxLength: 2000 },
        image: imageSchema,
        href: { type: "string", nullable: true, maxLength: 2048 },
        cta_label: { type: "string", maxLength: 100 },
      }),
    },
  },
  masonry_gallery: {
    label: "Masonry Gallery",
    schema: {
      settings: objectSchema({
        ...responsiveSettings,
        desktop_columns: { type: "integer", minimum: 1, maximum: 12 },
        mobile_columns: { type: "integer", minimum: 1, maximum: 6 },
      }),
      content: objectSchema({
        heading: { type: "string", maxLength: 200 },
        images: { type: "array", items: imageSchema, maxItems: 100 },
      }),
    },
  },
  product_grid: {
    label: "Product Grid",
    schema: {
      settings: objectSchema({
        ...responsiveSettings,
        limit: { type: "integer", minimum: 1, maximum: 100 },
        sort: { type: "string", enum: ["newest", "popular", "price_asc", "price_desc"] },
        category_id: { type: "integer", minimum: 1 },
        collection_id: { type: "integer", minimum: 1 },
      }),
      content: objectSchema({
        heading: { type: "string", maxLength: 200 },
        description: { type: "string", maxLength: 1000 },
      }),
    },
  },
});

export const listHomepageSectionTypes = () => Object.entries(HOMEPAGE_SECTION_REGISTRY).map(([type, entry]) => ({
  type,
  label: entry.label,
  schema: entry.schema,
}));
