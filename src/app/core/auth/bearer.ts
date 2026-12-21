import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { catchError, switchMap, throwError } from 'rxjs';
import { Api, PROTECTED } from '../api/http';
import { Session } from './session';

export const bearerInterceptor: HttpInterceptorFn = (request, next) => {
  if (!request.context.get(PROTECTED) || !request.url.startsWith(inject(Api).base + '/')) {
    return next(request);
  }
  const session = inject(Session);
  const epoch = session.epoch();
  return session.access().pipe(
    switchMap(token => token && epoch === session.epoch()
      ? next(request.clone({ setHeaders: { Authorization: 'Bearer ' + token } }))
      : throwError(() => new HttpErrorResponse({ status: 401, statusText: 'Sign-in required' }))),
    catchError(error => {
      if (error instanceof HttpErrorResponse && error.status === 401) session.end(epoch);
      return throwError(() => error);
    }),
  );
};
