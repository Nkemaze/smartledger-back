import { HttpError } from "./http-error.js";

const DEFAULT_PAGE = 1;
const DEFAULT_LIMIT = 20;
const MAX_LIMIT = 100;

function readPositiveInteger(value, name, fallback, max = Number.MAX_SAFE_INTEGER) {
  if (value === undefined) {
    return fallback;
  }

  if (typeof value !== "string" || !/^\d+$/.test(value)) {
    throw new HttpError(400, "INVALID_PAGINATION", `${name} must be a positive integer.`);
  }

  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed) || parsed < 1 || parsed > max) {
    throw new HttpError(400, "INVALID_PAGINATION", `${name} must be between 1 and ${max}.`);
  }

  return parsed;
}

export function parsePagination(query = {}) {
  const page = readPositiveInteger(query.page, "page", DEFAULT_PAGE);
  const limit = readPositiveInteger(query.limit, "limit", DEFAULT_LIMIT, MAX_LIMIT);

  return {
    page,
    limit,
    skip: (page - 1) * limit,
    take: limit,
  };
}

export function parseListQuery(query = {}, { filterKeys = [], maxSearchLength = 100 } = {}) {
  const search = readOptionalText(query.search, "search", maxSearchLength);
  const filters = {};

  for (const key of filterKeys) {
    const value = readOptionalText(query[key], key, 100);
    if (value !== undefined) {
      filters[key] = value;
    }
  }

  return {
    ...parsePagination(query),
    search,
    filters,
  };
}

function readOptionalText(value, name, maxLength) {
  if (value === undefined) {
    return undefined;
  }

  if (typeof value !== "string") {
    throw new HttpError(400, "INVALID_FILTER", `${name} must be a single text value.`);
  }

  const normalized = value.trim();
  if (normalized.length > maxLength) {
    throw new HttpError(400, "INVALID_FILTER", `${name} must be ${maxLength} characters or fewer.`);
  }

  return normalized || undefined;
}
