export type Role = 'admin' | 'user';
export type GlobalRole = 'registered_user' | 'platform_owner' | 'supervisor' | 'internal_specialist';
export interface User {
  id: string;
  email: string;
  name: string;
  role: Role;
  globalRole: GlobalRole;
  superAdmin: boolean;
  createdAt: string;
}
export interface Pagination {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPreviousPage: boolean;
}
export interface ResponseMeta {
  requestId: string;
  timestamp: string;
  pagination: Pagination | null;
}
export interface ApiSuccess<T> {
  success: true;
  data: T;
  error: null;
  meta: ResponseMeta;
}
export interface ApiFailure {
  success: false;
  data: null;
  error: { code: string; message: string; details?: unknown };
  meta: ResponseMeta;
}
export type ApiResponse<T> = ApiSuccess<T> | ApiFailure;
export interface LoginResult {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
  refreshExpiresIn: number;
  user: User;
}
