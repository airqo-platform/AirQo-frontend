import { createAuthenticatedClient, createOpenClient } from '../apiClient';
import { UserService } from '../userService';
import { syncClientSessionToken } from '../sessionAuthToken';

jest.mock('../apiClient', () => ({
  createAuthenticatedClient: jest.fn(() => ({ post: jest.fn() })),
  createOpenClient: jest.fn(() => ({ post: jest.fn() })),
  createServerClient: jest.fn(() => ({ post: jest.fn() })),
}));

jest.mock('../sessionAuthToken', () => ({
  syncClientSessionToken: jest.fn(),
}));

describe('UserService.createOrganizationRequest', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('submits through the public client without loading a session token', async () => {
    const service = new UserService();
    const openClient = jest.mocked(createOpenClient).mock.results[0]
      .value as unknown as { post: jest.Mock };
    const authenticatedClient = jest.mocked(createAuthenticatedClient).mock
      .results[0].value as unknown as { post: jest.Mock };
    const request = {
      city: 'Kampala',
      project_name: 'Air quality pilot',
      contact_email: 'contact@example.com',
      contact_name: 'Project Contact',
      use_case: 'Monitor neighborhood air quality.',
      organization_type: 'academic' as const,
      country: 'Uganda',
    };
    const response = {
      data: { success: true, message: 'Request received' },
    };
    openClient.post.mockResolvedValue(response);

    await expect(service.createOrganizationRequest(request)).resolves.toEqual(
      response.data
    );

    expect(openClient.post).toHaveBeenCalledWith(
      '/users/org-requests',
      request
    );
    expect(authenticatedClient.post).not.toHaveBeenCalled();
    expect(syncClientSessionToken).not.toHaveBeenCalled();
  });
});
