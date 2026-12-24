/**
 * API Configuration Constants
 */

export const API_BASE_URL = import.meta.env.VITE_SERVER_URL || 'http://localhost:3000/api';

export const SOCKET_BASE_URL = new URL(API_BASE_URL, window.location.origin).origin;
