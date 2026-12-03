import { useState, useEffect } from 'react';
import * as categoryDataSource from '../data/categoryDataSource';
import type { Category } from '../models/category';

export function useCategories(refreshKey?: number) {
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);

  useEffect(() => {
    setLoading(true);
    categoryDataSource
      .getCategories()
      .then(setCategories)
      .catch(setError)
      .finally(() => setLoading(false));
  }, [refreshKey]);

  return { categories, loading, error };
}

export function useEnabledCategories(refreshKey?: number) {
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);

  useEffect(() => {
    setLoading(true);
    categoryDataSource
      .getEnabledCategories()
      .then(setCategories)
      .catch(setError)
      .finally(() => setLoading(false));
  }, [refreshKey]);

  return { categories, loading, error };
}
