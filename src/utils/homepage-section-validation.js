import { HOMEPAGE_SECTION_REGISTRY } from "../constants/homepage-section-registry.js";

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const matchesType = (value, type) => {
  if (type === "object") return value !== null && typeof value === "object" && !Array.isArray(value);
  if (type === "array") return Array.isArray(value);
  if (type === "integer") return Number.isInteger(value);
  if (type === "number") return typeof value === "number" && Number.isFinite(value);
  if (type === "boolean") return typeof value === "boolean";
  if (type === "string") return typeof value === "string";
  return true;
};

const validateAgainstSchema = (value, schema, path, errors) => {
  if (value === null && schema.nullable) return;
  if (!matchesType(value, schema.type)) {
    errors.push({ field: path, message: `Expected ${schema.type}` });
    return;
  }

  if (schema.enum && !schema.enum.includes(value)) {
    errors.push({ field: path, message: `Must be one of: ${schema.enum.join(", ")}` });
  }
  if (schema.type === "string") {
    if (schema.minLength !== undefined && value.length < schema.minLength) errors.push({ field: path, message: `Must contain at least ${schema.minLength} characters` });
    if (schema.maxLength !== undefined && value.length > schema.maxLength) errors.push({ field: path, message: `Must contain at most ${schema.maxLength} characters` });
    if (schema.pattern && !new RegExp(schema.pattern).test(value)) errors.push({ field: path, message: "Has an invalid format" });
  }
  if (schema.type === "number" || schema.type === "integer") {
    if (schema.minimum !== undefined && value < schema.minimum) errors.push({ field: path, message: `Must be at least ${schema.minimum}` });
    if (schema.maximum !== undefined && value > schema.maximum) errors.push({ field: path, message: `Must be at most ${schema.maximum}` });
  }
  if (schema.type === "array") {
    if (schema.minItems !== undefined && value.length < schema.minItems) errors.push({ field: path, message: `Must contain at least ${schema.minItems} items` });
    if (schema.maxItems !== undefined && value.length > schema.maxItems) errors.push({ field: path, message: `Must contain at most ${schema.maxItems} items` });
    if (schema.items) value.forEach((item, index) => validateAgainstSchema(item, schema.items, `${path}[${index}]`, errors));
  }
  if (schema.type === "object") {
    for (const key of schema.required || []) {
      if (value[key] === undefined) errors.push({ field: `${path}.${key}`, message: "Is required" });
    }
    for (const [key, childSchema] of Object.entries(schema.properties || {})) {
      if (value[key] !== undefined) validateAgainstSchema(value[key], childSchema, `${path}.${key}`, errors);
    }
  }
};

const isSafeLink = (value) => (
  value === null || value === undefined ||
  (typeof value === "string" && (
    value.startsWith("/") && !value.startsWith("//") ||
    /^https:\/\//i.test(value)
  ))
);

const collectUnsafeLinks = (value, path, errors) => {
  if (Array.isArray(value)) {
    value.forEach((item, index) => collectUnsafeLinks(item, `${path}[${index}]`, errors));
    return;
  }
  if (!value || typeof value !== "object") return;
  for (const [key, child] of Object.entries(value)) {
    const childPath = `${path}.${key}`;
    if ((key === "href" || key === "src") && typeof child === "string" && !isSafeLink(child)) {
      errors.push({ field: childPath, message: "Must be a relative path or HTTPS URL" });
    } else {
      collectUnsafeLinks(child, childPath, errors);
    }
  }
};

export const validateHomepageSections = (input = {}) => {
  const errors = [];
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    return { ok: false, value: null, errors: [{ field: "body", message: "Must be an object" }] };
  }
  if (!Array.isArray(input.sections)) {
    return { ok: false, value: null, errors: [{ field: "sections", message: "Must be an array" }] };
  }

  const ids = new Set();
  const positions = new Set();
  const sections = input.sections.map((section, index) => {
    const path = `sections[${index}]`;
    if (!section || typeof section !== "object" || Array.isArray(section)) {
      errors.push({ field: path, message: "Must be an object" });
      return section;
    }

    if (section.id !== undefined) {
      if (typeof section.id !== "string" || !UUID_PATTERN.test(section.id)) errors.push({ field: `${path}.id`, message: "Must be a UUID" });
      else if (ids.has(section.id.toLowerCase())) errors.push({ field: `${path}.id`, message: "Must be unique" });
      else ids.add(section.id.toLowerCase());
    }
    if (typeof section.type !== "string" || !HOMEPAGE_SECTION_REGISTRY[section.type]) {
      errors.push({ field: `${path}.type`, message: `Must be one of: ${Object.keys(HOMEPAGE_SECTION_REGISTRY).join(", ")}` });
    }
    if (typeof section.name !== "string" || !section.name.trim() || section.name.length > 150) {
      errors.push({ field: `${path}.name`, message: "Must be a non-empty string up to 150 characters" });
    }
    if (!Number.isInteger(section.position) || section.position < 0) {
      errors.push({ field: `${path}.position`, message: "Must be a non-negative integer" });
    } else if (positions.has(section.position)) {
      errors.push({ field: `${path}.position`, message: "Must be unique" });
    } else {
      positions.add(section.position);
    }
    if (typeof section.is_active !== "boolean") errors.push({ field: `${path}.is_active`, message: "Must be a boolean" });
    if (!section.settings || typeof section.settings !== "object" || Array.isArray(section.settings)) {
      errors.push({ field: `${path}.settings`, message: "Must be an object" });
    }
    if (!section.content || typeof section.content !== "object" || Array.isArray(section.content)) {
      errors.push({ field: `${path}.content`, message: "Must be an object" });
    }

    const typeSchema = HOMEPAGE_SECTION_REGISTRY[section.type]?.schema;
    if (typeSchema && section.settings && typeof section.settings === "object" && !Array.isArray(section.settings)) {
      validateAgainstSchema(section.settings, typeSchema.settings, `${path}.settings`, errors);
    }
    if (typeSchema && section.content && typeof section.content === "object" && !Array.isArray(section.content)) {
      validateAgainstSchema(section.content, typeSchema.content, `${path}.content`, errors);
      collectUnsafeLinks(section.content, `${path}.content`, errors);
    }
    return {
      ...section,
      name: typeof section.name === "string" ? section.name.trim() : section.name,
    };
  });

  return { ok: errors.length === 0, value: { sections }, errors };
};
