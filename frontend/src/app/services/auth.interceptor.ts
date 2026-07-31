import { HttpInterceptorFn } from '@angular/common/http';

// Runs on every outgoing HTTP request. If we have a token, attach it as a
// Bearer header so the backend's requireAuth middleware accepts the request.
export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const token = localStorage.getItem('token');
  if (token) {
    req = req.clone({
      setHeaders: { Authorization: `Bearer ${token}` },
    });
  }
  return next(req);
};
