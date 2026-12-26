import {apiUrl} from "@/lib/platform";

export class ApiError extends Error {
  constructor(readonly status: number) {
    super(String(status));
  }
}

export async function postAsync(_path: string, _body: object, _signal?: AbortSignal) {
  const timeout = AbortSignal.timeout(20000);
  return fetch(apiUrl(_path), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    signal: _signal ? AbortSignal.any([_signal, timeout]) : timeout,
    body: JSON.stringify(_body)
  });
}

export async function postJsonAsync<Data>(_path: string, _body: object, _signal?: AbortSignal): Promise<Data> {
  const response = await postAsync(_path,_body,_signal);
  if (!response.ok) throw new ApiError(response.status);
  return response.json();
}
