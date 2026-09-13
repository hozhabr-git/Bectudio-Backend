export type Role = 'admin' | 'user';
export interface User {
  id: string;
  email: string;
  name: string;
  role: Role;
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
  expiresIn: number;
  user: User;
}
