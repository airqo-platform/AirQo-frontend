const mockPost = jest.fn();
const mockGet = jest.fn();

jest.mock('../apiClient', () => ({
  createAuthenticatedClient: () => ({ get: mockGet, post: mockPost }),
  createOpenClient: () => ({}),
}));

jest.mock('../sessionAuthToken', () => ({
  syncClientSessionToken: jest.fn(),
}));

import { ClientService } from '../clientService';

describe('ClientService.declineClientActivation', () => {
  let service: ClientService;

  beforeEach(() => {
    jest.clearAllMocks();
    service = new ClientService();
  });

  it('posts the optional trimmed reason to the relative activation endpoint', async () => {
    const result = {
      success: true,
      message: 'declined',
      declined_client: { _id: 'client-1' },
    };
    mockPost.mockResolvedValue({ data: result });

    await expect(
      service.declineClientActivation('client/1', '  Not approved  ')
    ).resolves.toEqual(result);

    expect(mockPost).toHaveBeenCalledWith(
      '/users/clients/decline-activation/client%2F1',
      { reason: 'Not approved' }
    );
  });

  it('omits a blank reason and rejects reasons longer than 500 characters', async () => {
    mockPost.mockResolvedValue({
      data: {
        success: true,
        message: 'declined',
        declined_client: { _id: 'client-1' },
      },
    });

    await service.declineClientActivation('client-1', '   ');

    expect(mockPost).toHaveBeenCalledWith(
      '/users/clients/decline-activation/client-1',
      {}
    );
    await expect(
      service.declineClientActivation('client-1', 'x'.repeat(501))
    ).rejects.toThrow('500 characters or fewer');
    expect(mockPost).toHaveBeenCalledTimes(1);
  });
});

describe('ClientService client pagination', () => {
  let service: ClientService;

  beforeEach(() => {
    jest.clearAllMocks();
    service = new ClientService();
  });

  it('loads all API pages so client-side table counts and filters are complete', async () => {
    mockGet
      .mockResolvedValueOnce({
        data: {
          success: true,
          message: 'first page',
          clients: [{ _id: 'client-1' }, { _id: 'client-2' }],
          meta: { total: 3, skip: 0, limit: 2, page: 1, pages: 2 },
        },
      })
      .mockResolvedValueOnce({
        data: {
          success: true,
          message: 'second page',
          clients: [{ _id: 'client-3' }],
          meta: { total: 3, skip: 2, limit: 2, page: 2, pages: 2 },
        },
      });

    const result = await service.getClients();

    expect(result.clients.map(client => client._id)).toEqual([
      'client-1',
      'client-2',
      'client-3',
    ]);
    expect(result.meta).toMatchObject({
      total: 3,
      skip: 0,
      limit: 3,
      page: 1,
      pages: 1,
    });
    expect(mockGet.mock.calls.map(([url]) => url)).toEqual([
      '/users/clients',
      '/users/clients?skip=2&limit=2',
    ]);
  });
});
