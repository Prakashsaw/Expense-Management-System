import { useState, useEffect, useCallback } from "react";
import { useApiWithMessage } from "./useApi";

/**
 * Shared hook to load default & custom categories along with a metadata map.
 */
export const useCategories = ({ autoFetch = true } = {}) => {
  const [defaultCategories, setDefaultCategories] = useState([]);
  const [customCategories, setCustomCategories] = useState([]);
  const [allCategories, setAllCategories] = useState([]);
  const [categoryMap, setCategoryMap] = useState({});
  const [loading, setLoading] = useState(false);

  const { request } = useApiWithMessage();

  const fetchCategories = useCallback(async () => {
    setLoading(true);
    const result = await request(
      {
        url: "/api/v1/categories/all",
        method: "GET",
        requiresAuth: true,
      },
      {
        showSuccess: false,
        showError: false,
      }
    );
    setLoading(false);

    if (result.data?.categories) {
      const {
        default: defaultCats = [],
        custom: customCats = [],
        all: allCats = [],
      } = result.data.categories;

      const catMap = {};

      defaultCats.forEach((cat) => {
        catMap[cat.name] = {
          name: cat.name,
          type: cat.type,
          isDefault: true,
          icon: "FolderOutlined",
          color: "#2563eb",
        };
      });

      customCats.forEach((cat) => {
        catMap[cat.name] = {
          name: cat.name,
          type: cat.type,
          isDefault: false,
          icon: cat.icon || "FolderOutlined",
          color: cat.color || "#2563eb",
          categoryId: cat.categoryId,
        };
      });

      setDefaultCategories(defaultCats);
      setCustomCategories(customCats);
      setCategoryMap(catMap);
      setAllCategories(
        Array.isArray(allCats) && allCats.length > 0
          ? allCats
          : [...defaultCats, ...customCats]
      );
    }

    return result;
  }, [request]);

  useEffect(() => {
    if (autoFetch) {
      fetchCategories();
    }
  }, [autoFetch, fetchCategories]);

  return {
    defaultCategories,
    customCategories,
    allCategories,
    categoryMap,
    loading,
    refetch: fetchCategories,
  };
};
