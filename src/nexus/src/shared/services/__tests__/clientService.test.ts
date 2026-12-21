const mockPost = jest.fn();

jest.mock('../apiClient', () => ({
  createAuthenticatedClient: () => ({ post: mockPost }),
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
