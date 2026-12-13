import { act, renderHook, waitFor } from '@testing-library/react';
import { message } from 'antd';
import { useTagCatalog } from './useTagCatalog';
import * as tagDataSource from '../data/tagDataSource';
import type { Tag } from '../models/tag';

vi.mock('../data/tagDataSource');

const oporto: Tag = { _id: 't1', name: 'Oporto', color: 'blue', isEnabled: true };
const roma: Tag = { _id: 't2', name: 'Roma', color: 'blue', isEnabled: true };

describe('useTagCatalog', () => {
  beforeEach(() => {
    vi.mocked(tagDataSource.getTags).mockResolvedValue([oporto]);
  });

  it('añade a la lista el tag creado', async () => {
    vi.mocked(tagDataSource.createTag).mockResolvedValue(roma);
    const { result } = renderHook(() => useTagCatalog());
    await waitFor(() => expect(result.current.tags).toEqual([oporto]));

    const created = await act(() => result.current.addTag('Roma'));

    expect(created).toEqual(roma);
    expect(tagDataSource.createTag).toHaveBeenCalledWith({ name: 'Roma' });
    expect(result.current.tags).toEqual([oporto, roma]);
  });

  it('si falla muestra el motivo y devuelve null', async () => {
    const error = vi.spyOn(message, 'error').mockReturnValue(undefined as never);
    vi.mocked(tagDataSource.createTag).mockRejectedValue(new Error('Sin red'));
    const { result } = renderHook(() => useTagCatalog());
    await waitFor(() => expect(result.current.tags).toEqual([oporto]));

    expect(await act(() => result.current.addTag('Roma'))).toBeNull();
    expect(error).toHaveBeenCalledWith('Sin red');
    expect(result.current.tags).toEqual([oporto]);
  });
});
