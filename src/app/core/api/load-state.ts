import { Observable, catchError, map, of, startWith } from 'rxjs';
import { ShopError, shopError } from './http';

export type LoadState<T> =
  | { status: 'loading' }
  | { status: 'ready'; data: T }
  | { status: 'error'; error: ShopError };

export function loadState<T>(source: Observable<T>): Observable<LoadState<T>> {
  return source.pipe(
    map(data => ({ status: 'ready', data }) as const),
    catchError(error => of({ status: 'error', error: shopError(error) } as const)),
    startWith({ status: 'loading' } as const),
  );
}
