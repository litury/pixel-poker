export interface Portrait {
  account: string;
  label: string;
  photo?: string;
  name: string;
}

export const PORTRAIT_CHANGED = "pixel-table-identity";
let current: Portrait | undefined;

export function readSdkPortrait() {
  return current;
}

export function publishPortrait(_account?: string, _label = "", _name = "", _url?: string) {
  current = _account ? {
    account: _account,
    label: _label,
    name: _name,
    photo: _url?.startsWith("https://") ? _url : undefined
  } : undefined;
  window.dispatchEvent(new Event(PORTRAIT_CHANGED));
}
