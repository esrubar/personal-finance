import axios from '../api/axios';
import type {
  ConvertCategoryInput,
  ConvertCategoryResult,
  Tag,
  TagInput,
  TagSummary,
} from '../models/tag';

const API_URL = '/api/tags';

export const getTags = async (): Promise<Tag[]> => {
  const { data } = await axios.get<Tag[]>(API_URL);
  return data;
};

export const getTagSummary = async (id: string): Promise<TagSummary> => {
  const { data } = await axios.get<TagSummary>(`${API_URL}/${id}/summary`);
  return data;
};

export const convertCategoryToTag = async (
  input: ConvertCategoryInput
): Promise<ConvertCategoryResult> => {
  const { data } = await axios.post<ConvertCategoryResult>(`${API_URL}/from-category`, input);
  return data;
};

export const createTag = async (tag: TagInput): Promise<Tag> => {
  const { data } = await axios.post<Tag>(API_URL, tag);
  return data;
};

export const updateTag = async (id: string, tag: Partial<TagInput>): Promise<Tag> => {
  const { data } = await axios.put<Tag>(`${API_URL}/${id}`, tag);
  return data;
};

export const deleteTag = async (id: string): Promise<void> => {
  await axios.delete(`${API_URL}/${id}`);
};
