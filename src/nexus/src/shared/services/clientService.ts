/* eslint-disable @typescript-eslint/no-explicit-any */
import {
  ApiClient,
  createAuthenticatedClient,
  createOpenClient,
} from './apiClient';
import { syncClientSessionToken } from './sessionAuthToken';
import type {
  GetClientsResponse,
  CreateClientRequest,
  CreateClientResponse,
  UpdateClientRequest,
  UpdateClientResponse,
  ActivateClientRequest,
  ActivateClientResponse,
  DeclineClientActivationResponse,
  RequestClientActivationResponse,
  GenerateTokenRequest,
  GenerateTokenResponse,
  DeleteClientResponse,
  RefreshClientSecretResponse,
  GetClientByIdResponse,
  UpdateTokenSecurityRequest,
  UpdateTokenSecurityResponse,
  ApiErrorResponse,
} from '../types/api';

export class ClientService {
  private authenticatedClient: ApiClient;
  private openClient: ApiClient;

  constructor() {
    this.authenticatedClient = createAuthenticatedClient();
    this.openClient = createOpenClient();
  }

  private async ensureAuthenticated() {
    await syncClientSessionToken(this.authenticatedClient);
  }

  private async getAllClientPages(
    url: string,
    signal?: AbortSignal
  ): Promise<GetClientsResponse> {
    await this.ensureAuthenticated();
    const response = await this.authenticatedClient.get<
      GetClientsResponse | ApiErrorResponse
    >(url, signal ? { signal } : undefined);
    const data = response.data;

    if ('success' in data && !data.success) {
      throw new Error(data.message || 'Failed to get clients');
    }

    const firstPage = data as GetClientsResponse;
    const clients = [...firstPage.clients];
    const pageSize = firstPage.meta.limit;
    let nextSkip = firstPage.meta.skip + pageSize;

    while (pageSize > 0 && nextSkip < firstPage.meta.total) {
      const separator = url.includes('?') ? '&' : '?';
      const pageResponse = await this.authenticatedClient.get<
        GetClientsResponse | ApiErrorResponse
      >(
        `${url}${separator}skip=${nextSkip}&limit=${pageSize}`,
        signal ? { signal } : undefined
      );
      const pageData = pageResponse.data;

      if ('success' in pageData && !pageData.success) {
        throw new Error(pageData.message || 'Failed to get clients');
      }

      const page = pageData as GetClientsResponse;
      if (page.clients.length === 0 || page.meta.skip !== nextSkip) break;

      clients.push(...page.clients);
      const followingSkip = page.meta.skip + page.meta.limit;
      if (followingSkip <= nextSkip) break;
      nextSkip = followingSkip;
    }

    return {
      ...firstPage,
      clients,
      meta: {
        ...firstPage.meta,
        skip: 0,
        limit: clients.length,
        page: 1,
        pages: 1,
      },
    };
  }

  // The admin table uses client-side filtering and pagination, so load every
  // page advertised by the API instead of presenting only the default page.
  async getClients(): Promise<GetClientsResponse> {
    return this.getAllClientPages('/users/clients');
  }

  // Get clients for a specific user
  async getClientsByUserId(
    userId: string,
    options: { signal?: AbortSignal } = {}
  ): Promise<GetClientsResponse> {
    return this.getAllClientPages(
      `/users/clients?user_id=${encodeURIComponent(userId)}`,
      options.signal
    );
  }

  // Create a new client
  async createClient(
    clientData: CreateClientRequest
  ): Promise<CreateClientResponse> {
    await this.ensureAuthenticated();
    const response = await this.authenticatedClient.post<
      CreateClientResponse | ApiErrorResponse
    >('/users/clients', clientData);
    const data = response.data;

    if ('success' in data && !data.success) {
      throw new Error(data.message || 'Failed to create client');
    }

    return data as CreateClientResponse;
  }

  // Update an existing client
  async updateClient(
    clientId: string,
    clientData: UpdateClientRequest
  ): Promise<UpdateClientResponse> {
    await this.ensureAuthenticated();
    const response = await this.authenticatedClient.put<
      UpdateClientResponse | ApiErrorResponse
    >(`/users/clients/${clientId}`, clientData);
    const data = response.data;

    if ('success' in data && !data.success) {
      throw new Error(data.message || 'Failed to update client');
    }

    return data as UpdateClientResponse;
  }

  async updateTokenSecurity(
    token: string,
    payload: UpdateTokenSecurityRequest
  ): Promise<UpdateTokenSecurityResponse> {
    await this.ensureAuthenticated();
    const controller = new AbortController();
    const timeoutId = setTimeout(() => {
      controller.abort();
    }, 30000);
    const authorization = this.authenticatedClient.getAuthToken();

    try {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
      };

      if (authorization) {
        headers.Authorization = authorization;
      }

      const response = await fetch('/api/users/tokens/security', {
        method: 'PATCH',
        cache: 'no-store',
        credentials: 'same-origin',
        headers,
        body: JSON.stringify({
          token,
          ...payload,
        }),
        signal: controller.signal,
      });

      const data = (await response.json()) as
        | UpdateTokenSecurityResponse
        | ApiErrorResponse;

      if (!response.ok) {
        throw new Error(data.message || 'Failed to update token security');
      }

      if ('success' in data && !data.success) {
        throw new Error(data.message || 'Failed to update token security');
      }

      return data as UpdateTokenSecurityResponse;
    } finally {
      clearTimeout(timeoutId);
    }
  }

  async reinstateToken(token: string): Promise<UpdateTokenSecurityResponse> {
    return this.updateTokenSecurity(token, {
      request_pattern: {
        auto_suspended: false,
      },
    });
  }

  // Activate or deactivate a client
  async activateClient(
    clientId: string,
    activationData: ActivateClientRequest
  ): Promise<ActivateClientResponse> {
    await this.ensureAuthenticated();
    const response = await this.authenticatedClient.post<
      ActivateClientResponse | ApiErrorResponse
    >(`/users/clients/activate/${clientId}`, activationData);
    const data = response.data;

    if ('success' in data && !data.success) {
      throw new Error(data.message || 'Failed to activate client');
    }

    return data as ActivateClientResponse;
  }

  async declineClientActivation(
    clientId: string,
    reason?: string
  ): Promise<DeclineClientActivationResponse> {
    const normalizedReason = reason?.trim();
    if (normalizedReason && normalizedReason.length > 500) {
      throw new Error('Decline reason must be 500 characters or fewer');
    }

    await this.ensureAuthenticated();
    const response = await this.authenticatedClient.post<
      DeclineClientActivationResponse | ApiErrorResponse
    >(`/users/clients/decline-activation/${encodeURIComponent(clientId)}`, {
      ...(normalizedReason ? { reason: normalizedReason } : {}),
    });
    const data = response.data;

    if ('success' in data && !data.success) {
      throw new Error(data.message || 'Failed to decline client activation');
    }

    return data as DeclineClientActivationResponse;
  }

  // Request client activation
  async requestClientActivation(
    clientId: string
  ): Promise<RequestClientActivationResponse> {
    await this.ensureAuthenticated();
    const response = await this.authenticatedClient.get<
      RequestClientActivationResponse | ApiErrorResponse
    >(`/users/clients/activate-request/${clientId}`);
    const data = response.data;

    if ('success' in data && !data.success) {
      throw new Error(data.message || 'Failed to request client activation');
    }

    return data as RequestClientActivationResponse;
  }

  // Generate token for a client
  async generateToken(
    tokenData: GenerateTokenRequest
  ): Promise<GenerateTokenResponse> {
    await this.ensureAuthenticated();
    const response = await this.authenticatedClient.post<
      GenerateTokenResponse | ApiErrorResponse
    >('/users/tokens', tokenData);
    const data = response.data;

    if ('success' in data && !data.success) {
      throw new Error(data.message || 'Failed to generate token');
    }

    return data as GenerateTokenResponse;
  }

  // Get client by ID
  async getClientById(clientId: string): Promise<GetClientByIdResponse> {
    await this.ensureAuthenticated();
    const response = await this.authenticatedClient.get<
      GetClientByIdResponse | ApiErrorResponse
    >(`/users/clients/${clientId}`);
    const data = response.data;

    if ('success' in data && !data.success) {
      throw new Error(data.message || 'Failed to get client details');
    }

    return data as GetClientByIdResponse;
  }

  // Delete a client
  async deleteClient(clientId: string): Promise<DeleteClientResponse> {
    await this.ensureAuthenticated();
    const response = await this.authenticatedClient.delete<
      DeleteClientResponse | ApiErrorResponse
    >(`/users/clients/${clientId}`);
    const data = response.data;

    if ('success' in data && !data.success) {
      throw new Error(data.message || 'Failed to delete client');
    }

    return data as DeleteClientResponse;
  }

  // Refresh client secret
  async refreshClientSecret(
    clientId: string
  ): Promise<RefreshClientSecretResponse> {
    await this.ensureAuthenticated();
    const response = await this.authenticatedClient.patch<
      RefreshClientSecretResponse | ApiErrorResponse
    >(`/users/clients/${clientId}/secret`);
    const data = response.data;

    if ('success' in data && !data.success) {
      throw new Error(data.message || 'Failed to refresh client secret');
    }

    return data as RefreshClientSecretResponse;
  }
}

// Export singleton instance
export const clientService = new ClientService();
