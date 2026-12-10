import { apiClient, setAccessToken } from './api-client';
import type { ApiSuccess, AuthPayload, Role, User } from './api-types';

export type LoginInput = { email: string; password: string };

export type RegisterInput = {
  name: string;
  email: string;
  phone: string;
  password: string;
  role: Exclude<Role, 'ADMIN'>;
};

// Each function keeps the in-memory access token in sync, so callers only deal with the user.

export async function logIn(input: LoginInput): Promise<User> {
  const response = await apiClient.post<ApiSuccess<AuthPayload>>('/auth/login', input);
  setAccessToken(response.data.data.accessToken);
  return response.data.data.user;
}

export async function registerAccount(input: RegisterInput): Promise<User> {
  const response = await apiClient.post<ApiSuccess<AuthPayload>>('/auth/register', input);
  setAccessToken(response.data.data.accessToken);
  return response.data.data.user;
}

export async function logOut(): Promise<void> {
  try {
    await apiClient.post('/auth/logout');
  } finally {
    // Even if the request fails (offline), forget the token locally.
    setAccessToken(null);
  }
}

export async function getMe(): Promise<User> {
  const response = await apiClient.get<ApiSuccess<{ user: User }>>('/auth/me');
  return response.data.data.user;
}
